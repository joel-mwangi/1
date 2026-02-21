from rest_framework import viewsets, status, filters, parsers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import JSONParser
from django.utils import timezone
from django.db.models import Q
from django.db import models
from django.db import transaction
from django.contrib.auth import get_user_model
import logging

from .models import Property, PropertyAgent, PropertyTour, AgentRecommendation, PropertyInspection, AgentCommission
from .serializers import (
    PropertySerializer,
    PropertyAgentSerializer,
    PropertyAgentCreateSerializer,
    PropertyAgentUpdateSerializer,
    PropertyTourSerializer,
    PropertyTourCreateSerializer,
    PropertyTourScheduleSerializer,
    PropertyTourCompleteSerializer,
    AgentRecommendationSerializer,
    AgentRecommendationCreateSerializer,
    PropertyInspectionSerializer,
    PropertyInspectionCreateSerializer,
    PropertyInspectionUpdateSerializer,
    PropertyInspectionCompleteSerializer,
    PropertyInspectionReviewSerializer
)
from .permissions import IsLandlordOrAgent, IsPropertyOwner
from .notifications import NotificationService
from .services import (
    log_agent_assignment_action,
    log_tour_action,
    log_application_action,
    log_maintenance_action,
    log_inspection_action,
    log_property_data_access
)

User = get_user_model()
logger = logging.getLogger(__name__)


class PropertyAgentViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing PropertyAgent assignments.
    
    Landlords can:
    - Create assignments (assign agents to their properties)
    - View their assignments
    - Update permissions and commission rates
    - Remove agents (deactivate assignments)
    
    Agents can:
    - View assignments where they are the agent
    - Accept or decline assignments
    """
    queryset = PropertyAgent.objects.all()
    permission_classes = [IsLandlordOrAgent]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['agent__email', 'agent__first_name', 'agent__last_name', 'property__name']
    ordering_fields = ['assigned_at', 'status']
    ordering = ['-assigned_at']
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'create':
            return PropertyAgentCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return PropertyAgentUpdateSerializer
        return PropertyAgentSerializer
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Landlords see assignments they created
        - Agents see assignments where they are the agent
        - Admins see all assignments
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return PropertyAgent.objects.none()
        
        if user.role == 'admin':
            return PropertyAgent.objects.all()
        elif user.role == 'landlord':
            queryset = PropertyAgent.objects.filter(landlord=user)
        elif user.role == 'agent':
            queryset = PropertyAgent.objects.filter(agent=user)
        else:
            return PropertyAgent.objects.none()
        
        # Apply status filter if provided
        status_filter = self.request.query_params.get('status', None)
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        
        # Apply property filter if provided
        property_id = self.request.query_params.get('property', None)
        if property_id:
            queryset = queryset.filter(property_id=property_id)
        
        return queryset
    
    def perform_create(self, serializer):
        """Create assignment with landlord set to current user"""
        assignment = serializer.save(landlord=self.request.user, status='pending')
        
        # Log the agent assignment action
        log_agent_assignment_action(
            user=self.request.user,
            action='agent_assigned',
            property_obj=assignment.property,
            agent=assignment.agent,
            details={
                'assignment_id': str(assignment.id),
                'commission_rate': str(assignment.commission_rate) if assignment.commission_rate else None,
                'permissions': {
                    'can_manage_tours': assignment.can_manage_tours,
                    'can_review_applications': assignment.can_review_applications,
                    'can_approve_applications': assignment.can_approve_applications,
                    'can_coordinate_maintenance': assignment.can_coordinate_maintenance,
                    'can_conduct_inspections': assignment.can_conduct_inspections,
                }
            },
            request=self.request
        )
        
        # Send notification to agent
        try:
            NotificationService.notify_agent_assignment(assignment)
        except Exception as e:
            # Log error but don't fail the assignment creation
            logger.error(f"Failed to send assignment notification: {e}", exc_info=True)
    
    def update(self, request, *args, **kwargs):
        """
        Update assignment permissions and commission rate.
        Only landlords can update assignments.
        """
        instance = self.get_object()
        
        # Check if user is the landlord
        if request.user.role != 'admin' and instance.landlord != request.user:
            return Response(
                {'error': 'Only the property owner can update agent permissions'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Don't allow updating if assignment is not active or pending
        if instance.status not in ['active', 'pending']:
            return Response(
                {'error': 'Cannot update inactive assignments'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().update(request, *args, **kwargs)
    
    def perform_update(self, serializer):
        """Update assignment and send notification if permissions changed"""
        # Get the original instance to compare permissions
        original_instance = self.get_object()
        original_permissions = {
            'can_manage_tours': original_instance.can_manage_tours,
            'can_review_applications': original_instance.can_review_applications,
            'can_approve_applications': original_instance.can_approve_applications,
            'can_coordinate_maintenance': original_instance.can_coordinate_maintenance,
            'can_conduct_inspections': original_instance.can_conduct_inspections,
        }
        
        # Save the updated instance
        updated_instance = serializer.save()
        
        # Check if permissions changed
        new_permissions = {
            'can_manage_tours': updated_instance.can_manage_tours,
            'can_review_applications': updated_instance.can_review_applications,
            'can_approve_applications': updated_instance.can_approve_applications,
            'can_coordinate_maintenance': updated_instance.can_coordinate_maintenance,
            'can_conduct_inspections': updated_instance.can_conduct_inspections,
        }
        
        # Log the permissions update
        log_agent_assignment_action(
            user=self.request.user,
            action='permissions_updated',
            property_obj=updated_instance.property,
            agent=updated_instance.agent,
            details={
                'assignment_id': str(updated_instance.id),
                'original_permissions': original_permissions,
                'new_permissions': new_permissions,
                'commission_rate': str(updated_instance.commission_rate) if updated_instance.commission_rate else None,
            },
            request=self.request
        )
        
        if original_permissions != new_permissions:
            # Send notification to agent about permission changes
            try:
                NotificationService.notify_permissions_updated(updated_instance)
            except Exception as e:
                # Log error but don't fail the update
                logger.error(f"Failed to send permission update notification: {e}", exc_info=True)
    
    def destroy(self, request, *args, **kwargs):
        """
        Remove agent assignment (soft delete by setting status to 'removed').
        Only landlords can remove assignments.
        """
        instance = self.get_object()
        
        # Check if user is the landlord
        if request.user.role != 'admin' and instance.landlord != request.user:
            return Response(
                {'error': 'Only the property owner can remove agent assignments'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Don't allow removing if already removed or declined
        if instance.status in ['removed', 'declined']:
            return Response(
                {'error': 'Assignment is already inactive'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Soft delete: set status to removed and record timestamp
        instance.status = 'removed'
        instance.deactivated_at = timezone.now()
        instance.save()
        
        # Log the agent removal action
        log_agent_assignment_action(
            user=request.user,
            action='agent_removed',
            property_obj=instance.property,
            agent=instance.agent,
            details={
                'assignment_id': str(instance.id),
                'deactivated_at': instance.deactivated_at.isoformat(),
            },
            request=request
        )
        
        # Send notification to agent
        try:
            NotificationService.notify_assignment_removed(instance)
        except Exception as e:
            # Log error but don't fail the removal
            logger.error(f"Failed to send removal notification: {e}", exc_info=True)
        
        return Response(
            {'message': 'Agent assignment removed successfully'},
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def accept(self, request, pk=None):
        """
        Agent accepts the assignment.
        Only the assigned agent can accept.
        """
        now = timezone.now()

        try:
            with transaction.atomic():
                assignment = PropertyAgent.objects.select_for_update().get(pk=pk)

                # Check if user is the agent
                if request.user != assignment.agent:
                    return Response(
                        {'error': 'Only the assigned agent can accept this assignment'},
                        status=status.HTTP_403_FORBIDDEN
                    )

                # Check if assignment is pending
                if assignment.status != 'pending':
                    return Response(
                        {'error': f'Cannot accept assignment with status: {assignment.status}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # If another agent already accepted this property first, block acceptance.
                existing_active = PropertyAgent.objects.select_for_update().filter(
                    property=assignment.property,
                    status='active'
                ).exclude(pk=assignment.pk).exists()
                if existing_active:
                    assignment.status = 'removed'
                    assignment.deactivated_at = now
                    assignment.save(update_fields=['status', 'deactivated_at'])
                    return Response(
                        {'error': 'This property has already been accepted by another agent.'},
                        status=status.HTTP_409_CONFLICT
                    )

                # First acceptance wins: activate this assignment.
                assignment.status = 'active'
                assignment.accepted_at = now
                assignment.save(update_fields=['status', 'accepted_at'])

                # Nullify all other pending invites for the same property.
                PropertyAgent.objects.filter(
                    property=assignment.property,
                    status='pending'
                ).exclude(pk=assignment.pk).update(
                    status='removed',
                    deactivated_at=now
                )
        except PropertyAgent.DoesNotExist:
            return Response(
                {'error': 'Assignment not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Log the agent acceptance action
        log_agent_assignment_action(
            user=request.user,
            action='agent_accepted',
            property_obj=assignment.property,
            agent=assignment.agent,
            details={
                'assignment_id': str(assignment.id),
                'accepted_at': assignment.accepted_at.isoformat(),
            },
            request=request
        )
        
        # Send notification to landlord
        try:
            NotificationService.notify_assignment_accepted(assignment)
        except Exception as e:
            # Log error but don't fail the acceptance
            logger.error(f"Failed to send acceptance notification: {e}", exc_info=True)
        
        serializer = self.get_serializer(assignment)
        return Response(
            {
                'message': 'Assignment accepted successfully',
                'assignment': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def decline(self, request, pk=None):
        """
        Agent declines the assignment.
        Only the assigned agent can decline.
        """
        assignment = self.get_object()
        
        # Check if user is the agent
        if request.user != assignment.agent:
            return Response(
                {'error': 'Only the assigned agent can decline this assignment'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if assignment is pending
        if assignment.status != 'pending':
            return Response(
                {'error': f'Cannot decline assignment with status: {assignment.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Decline the assignment
        assignment.status = 'declined'
        assignment.deactivated_at = timezone.now()
        assignment.save()
        
        # Log the agent decline action
        log_agent_assignment_action(
            user=request.user,
            action='agent_declined',
            property_obj=assignment.property,
            agent=assignment.agent,
            details={
                'assignment_id': str(assignment.id),
                'deactivated_at': assignment.deactivated_at.isoformat(),
            },
            request=request
        )
        
        # Send notification to landlord
        try:
            NotificationService.notify_assignment_declined(assignment)
        except Exception as e:
            # Log error but don't fail the decline
            logger.error(f"Failed to send decline notification: {e}", exc_info=True)
        
        serializer = self.get_serializer(assignment)
        return Response(
            {
                'message': 'Assignment declined',
                'assignment': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=False, methods=['get'], permission_classes=[IsPropertyOwner])
    def available_agents(self, request):
        """
        Get list of available agents for assignment.
        Only landlords can access this endpoint.
        """
        # Get all users with agent role
        agents = User.objects.filter(role='agent')
        
        # Optionally filter by search query
        search = request.query_params.get('search', None)
        if search:
            agents = agents.filter(
                Q(email__icontains=search) |
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search)
            )
        
        # Return agent data
        from .serializers import AgentUserSerializer
        serializer = AgentUserSerializer(agents, many=True)
        return Response(serializer.data)


class PropertyViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing Properties.
    
    Landlords can:
    - Create properties
    - View their properties
    - Update their properties
    - Delete their properties
    
    Agents can:
    - View properties they are assigned to
    """
    queryset = Property.objects.all()
    serializer_class = PropertySerializer
    permission_classes = [IsLandlordOrAgent]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'property_number', 'address', 'city']
    ordering_fields = ['created_at', 'name']
    ordering = ['-created_at']
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, JSONParser]
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Landlords see their properties
        - Agents see properties they are assigned to
        - Admins see all properties
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return Property.objects.none()
        
        if user.role == 'admin':
            return Property.objects.all()
        elif user.role == 'landlord':
            return Property.objects.filter(landlord=user)
        elif user.role == 'agent':
            # Agents see properties they are assigned to (active assignments)
            assigned_property_ids = PropertyAgent.objects.filter(
                agent=user,
                status='active'
            ).values_list('property_id', flat=True)
            return Property.objects.filter(id__in=assigned_property_ids)
        else:
            return Property.objects.none()
    
    def perform_create(self, serializer):
        """Create property with landlord set to current user"""
        if self.request.user.role not in ['landlord', 'admin']:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Only landlords can create properties")
        
        serializer.save(landlord=self.request.user)
    
    def update(self, request, *args, **kwargs):
        """Only property owner can update"""
        instance = self.get_object()
        
        if request.user.role != 'admin' and instance.landlord != request.user:
            return Response(
                {'error': 'Only the property owner can update this property'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        return super().update(request, *args, **kwargs)
    
    def destroy(self, request, *args, **kwargs):
        """Only property owner can delete"""
        instance = self.get_object()
        
        if request.user.role != 'admin' and instance.landlord != request.user:
            return Response(
                {'error': 'Only the property owner can delete this property'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=['get'])
    def units(self, request, pk=None):
        """Get all units (listings) in this property"""
        property_obj = self.get_object()
        
        # Import here to avoid circular import
        from listings.models import Listing
        from listings.serializers import ListingSerializer
        
        units = Listing.objects.filter(property=property_obj)
        serializer = ListingSerializer(units, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['get'])
    def stats(self, request, pk=None):
        """Get property statistics"""
        property_obj = self.get_object()
        
        # Import here to avoid circular import
        from listings.models import Listing, Booking
        
        units = Listing.objects.filter(property=property_obj)
        total_units = units.count()
        available_units = units.filter(status='available').count()
        booked_units = units.filter(status='booked').count()
        
        # Get agent assignment info
        try:
            agent_assignment = PropertyAgent.objects.get(
                property=property_obj,
                status='active'
            )
            agent_info = {
                'has_agent': True,
                'agent_name': agent_assignment.agent.get_full_name(),
                'agent_email': agent_assignment.agent.email
            }
        except PropertyAgent.DoesNotExist:
            agent_info = {'has_agent': False}
        
        return Response({
            'total_units': total_units,
            'available_units': available_units,
            'booked_units': booked_units,
            'occupancy_rate': (booked_units / total_units * 100) if total_units > 0 else 0,
            'agent': agent_info
        })



class PropertyTourViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing PropertyTour requests.
    
    Students can:
    - Create tour requests
    - View their tour requests
    - Cancel their tour requests
    
    Agents can:
    - View tour requests for their assigned properties
    - Accept and schedule tours
    - Propose alternative times
    - Complete tours with notes
    
    Landlords can:
    - View tour requests for their properties
    - Handle tours if no agent is assigned
    """
    queryset = PropertyTour.objects.all()
    permission_classes = [IsAuthenticated]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['property__name', 'student__email', 'student__first_name', 'student__last_name']
    ordering_fields = ['created_at', 'scheduled_date', 'status']
    ordering = ['-created_at']
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'create':
            return PropertyTourCreateSerializer
        elif self.action == 'schedule':
            return PropertyTourScheduleSerializer
        elif self.action == 'complete':
            return PropertyTourCompleteSerializer
        return PropertyTourSerializer
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Students see their tour requests
        - Agents see tours for their assigned properties
        - Landlords see tours for their properties
        - Admins see all tours
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return PropertyTour.objects.none()
        
        if user.role == 'admin':
            queryset = PropertyTour.objects.all()
        elif user.role == 'student':
            queryset = PropertyTour.objects.filter(student=user)
        elif user.role == 'agent':
            # Agents see tours for properties they are assigned to (active assignments)
            assigned_property_ids = PropertyAgent.objects.filter(
                agent=user,
                status='active',
                can_manage_tours=True
            ).values_list('property_id', flat=True)
            queryset = PropertyTour.objects.filter(property_id__in=assigned_property_ids)
        elif user.role == 'landlord':
            # Landlords see tours for their properties
            queryset = PropertyTour.objects.filter(property__landlord=user)
        else:
            return PropertyTour.objects.none()
        
        # Apply status filter if provided
        status_filter = self.request.query_params.get('status', None)
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        
        # Apply property filter if provided
        property_id = self.request.query_params.get('property', None)
        if property_id:
            queryset = queryset.filter(property_id=property_id)
        
        return queryset
    
    def perform_create(self, serializer):
        """Create tour request with student set to current user"""
        if self.request.user.role != 'student':
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Only students can request tours")
        
        property_obj = serializer.validated_data['property']
        
        # Check if property has an assigned agent with tour permissions
        try:
            agent_assignment = PropertyAgent.objects.get(
                property=property_obj,
                status='active',
                can_manage_tours=True
            )
            agent = agent_assignment.agent
        except PropertyAgent.DoesNotExist:
            agent = None
        
        # Save tour with student and agent (if available)
        tour = serializer.save(student=self.request.user, agent=agent, status='pending')
        
        # Log the tour request action
        log_tour_action(
            user=self.request.user,
            action='tour_requested',
            property_obj=property_obj,
            tour=tour,
            details={
                'requested_dates': tour.requested_dates,
                'listing_id': str(tour.listing.id) if tour.listing else None,
                'assigned_agent_id': str(agent.id) if agent else None,
            },
            request=self.request
        )
        
        # Send notification to agent or landlord
        try:
            NotificationService.notify_tour_request(tour)
        except Exception as e:
            # Log error but don't fail the tour creation
            logger.error(f"Failed to send tour request notification: {e}", exc_info=True)
        
        return tour
    
    def destroy(self, request, *args, **kwargs):
        """
        Cancel tour request.
        Students can cancel their own tours.
        Agents/landlords can cancel tours for their properties.
        """
        instance = self.get_object()
        
        # Check permissions
        if request.user.role == 'student':
            if instance.student != request.user:
                return Response(
                    {'error': 'You can only cancel your own tour requests'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'agent':
            # Check if agent is assigned to this property
            is_assigned = PropertyAgent.objects.filter(
                property=instance.property,
                agent=request.user,
                status='active',
                can_manage_tours=True
            ).exists()
            if not is_assigned:
                return Response(
                    {'error': 'You are not assigned to this property'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if instance.property.landlord != request.user:
                return Response(
                    {'error': 'You can only cancel tours for your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        
        # Don't allow cancelling completed tours
        if instance.status == 'completed':
            return Response(
                {'error': 'Cannot cancel completed tours'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Cancel the tour
        instance.status = 'cancelled'
        instance.save()
        
        # Log the tour cancellation action
        log_tour_action(
            user=request.user,
            action='tour_cancelled',
            property_obj=instance.property,
            tour=instance,
            details={
                'cancelled_by_role': request.user.role,
                'original_status': 'scheduled' if instance.scheduled_date else 'pending',
            },
            request=request
        )
        
        return Response(
            {'message': 'Tour cancelled successfully'},
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def accept(self, request, pk=None):
        """
        Agent accepts tour request (without scheduling yet).
        Only assigned agents or landlords can accept.
        """
        tour = self.get_object()
        
        # Check permissions
        if request.user.role == 'agent':
            # Check if agent is assigned to this property with tour permissions
            is_assigned = PropertyAgent.objects.filter(
                property=tour.property,
                agent=request.user,
                status='active',
                can_manage_tours=True
            ).exists()
            if not is_assigned:
                return Response(
                    {'error': 'You are not assigned to this property or do not have tour management permissions'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if tour.property.landlord != request.user:
                return Response(
                    {'error': 'You can only accept tours for your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            return Response(
                {'error': 'Only agents or landlords can accept tour requests'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if tour is pending
        if tour.status != 'pending':
            return Response(
                {'error': f'Cannot accept tour with status: {tour.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Log the tour acceptance action
        log_tour_action(
            user=request.user,
            action='tour_accepted',
            property_obj=tour.property,
            tour=tour,
            details={
                'accepted_by_role': request.user.role,
            },
            request=request
        )
        
        # Accept the tour (status remains pending until scheduled)
        # TODO: Send notification to student
        
        serializer = self.get_serializer(tour)
        return Response(
            {
                'message': 'Tour request accepted. Please schedule a date.',
                'tour': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def schedule(self, request, pk=None):
        """
        Agent schedules tour with confirmed date.
        Only assigned agents or landlords can schedule.
        """
        tour = self.get_object()
        
        # Check permissions
        if request.user.role == 'agent':
            is_assigned = PropertyAgent.objects.filter(
                property=tour.property,
                agent=request.user,
                status='active',
                can_manage_tours=True
            ).exists()
            if not is_assigned:
                return Response(
                    {'error': 'You are not assigned to this property or do not have tour management permissions'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if tour.property.landlord != request.user:
                return Response(
                    {'error': 'You can only schedule tours for your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            return Response(
                {'error': 'Only agents or landlords can schedule tours'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if tour is pending
        if tour.status not in ['pending', 'scheduled']:
            return Response(
                {'error': f'Cannot schedule tour with status: {tour.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Update tour with scheduled date
        serializer = PropertyTourScheduleSerializer(tour, data=request.data, partial=True)
        if serializer.is_valid():
            updated_tour = serializer.save(status='scheduled')
            
            # Log the tour scheduling action
            log_tour_action(
                user=request.user,
                action='tour_scheduled',
                property_obj=tour.property,
                tour=updated_tour,
                details={
                    'scheduled_by_role': request.user.role,
                },
                request=request
            )
            
            # Send notification to student with confirmed date
            try:
                NotificationService.notify_tour_scheduled(updated_tour)
            except Exception as e:
                # Log error but don't fail the scheduling
                logger.error(f"Failed to send tour scheduled notification: {e}", exc_info=True)
            
            return Response(
                {
                    'message': 'Tour scheduled successfully',
                    'tour': PropertyTourSerializer(updated_tour).data
                },
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def propose_time(self, request, pk=None):
        """
        Agent proposes alternative time for tour.
        Only assigned agents or landlords can propose times.
        """
        tour = self.get_object()
        
        # Check permissions
        if request.user.role == 'agent':
            is_assigned = PropertyAgent.objects.filter(
                property=tour.property,
                agent=request.user,
                status='active',
                can_manage_tours=True
            ).exists()
            if not is_assigned:
                return Response(
                    {'error': 'You are not assigned to this property or do not have tour management permissions'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if tour.property.landlord != request.user:
                return Response(
                    {'error': 'You can only propose times for tours on your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            return Response(
                {'error': 'Only agents or landlords can propose alternative times'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if tour is pending
        if tour.status != 'pending':
            return Response(
                {'error': f'Cannot propose time for tour with status: {tour.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        proposed_date = request.data.get('proposed_date')
        if not proposed_date:
            return Response(
                {'error': 'proposed_date is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # TODO: Send notification to student with proposed time
        # For now, just return success message
        
        return Response(
            {
                'message': 'Alternative time proposed successfully',
                'proposed_date': proposed_date
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def complete(self, request, pk=None):
        """
        Agent marks tour as completed with notes.
        Only assigned agents or landlords can complete tours.
        """
        tour = self.get_object()
        
        # Check permissions
        if request.user.role == 'agent':
            is_assigned = PropertyAgent.objects.filter(
                property=tour.property,
                agent=request.user,
                status='active',
                can_manage_tours=True
            ).exists()
            if not is_assigned:
                return Response(
                    {'error': 'You are not assigned to this property or do not have tour management permissions'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if tour.property.landlord != request.user:
                return Response(
                    {'error': 'You can only complete tours for your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            return Response(
                {'error': 'Only agents or landlords can complete tours'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if tour is scheduled
        if tour.status != 'scheduled':
            return Response(
                {'error': f'Cannot complete tour with status: {tour.status}. Tour must be scheduled first.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Update tour with completion details
        serializer = PropertyTourCompleteSerializer(tour, data=request.data, partial=True)
        if serializer.is_valid():
            completed_tour = serializer.save(status='completed', completed_at=timezone.now())
            
            # Send notification to landlord with tour notes
            try:
                NotificationService.notify_tour_completed(completed_tour)
            except Exception as e:
                # Log error but don't fail the completion
                logger.error(f"Failed to send tour completed notification: {e}", exc_info=True)
            
            return Response(
                {
                    'message': 'Tour completed successfully',
                    'tour': PropertyTourSerializer(completed_tour).data
                },
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)



class AgentRecommendationViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing AgentRecommendation.
    
    Agents can:
    - Create recommendations for applications on their assigned properties
    - View their recommendations
    
    Landlords can:
    - View recommendations for their properties
    - Override agent decisions within the override period
    """
    queryset = AgentRecommendation.objects.all()
    permission_classes = [IsLandlordOrAgent]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['agent__email', 'booking__student__email', 'property__name']
    ordering_fields = ['created_at', 'rating']
    ordering = ['-created_at']
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'create':
            return AgentRecommendationCreateSerializer
        return AgentRecommendationSerializer
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Agents see their recommendations
        - Landlords see recommendations for their properties
        - Admins see all recommendations
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return AgentRecommendation.objects.none()
        
        if user.role == 'admin':
            queryset = AgentRecommendation.objects.all()
        elif user.role == 'agent':
            queryset = AgentRecommendation.objects.filter(agent=user)
        elif user.role == 'landlord':
            # Landlords see recommendations for their properties
            queryset = AgentRecommendation.objects.filter(property__landlord=user)
        else:
            return AgentRecommendation.objects.none()
        
        # Apply property filter if provided
        property_id = self.request.query_params.get('property', None)
        if property_id:
            queryset = queryset.filter(property_id=property_id)
        
        # Apply recommendation filter if provided
        recommendation_filter = self.request.query_params.get('recommendation', None)
        if recommendation_filter:
            queryset = queryset.filter(recommendation=recommendation_filter)
        
        # Apply override status filter if provided
        overridden = self.request.query_params.get('overridden', None)
        if overridden is not None:
            queryset = queryset.filter(landlord_overridden=(overridden.lower() == 'true'))
        
        return queryset
    
    def create(self, request, *args, **kwargs):
        """
        Create agent recommendation.
        Only agents can create recommendations.
        """
        if request.user.role != 'agent':
            return Response(
                {'error': 'Only agents can create recommendations'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        serializer = self.get_serializer(data=request.data)
        if serializer.is_valid():
            recommendation = serializer.save()
            
            # Send notification to landlord
            try:
                NotificationService.notify_recommendation_submitted(recommendation)
            except Exception as e:
                # Log error but don't fail the recommendation creation
                logger.error(f"Failed to send recommendation notification: {e}", exc_info=True)
            
            return Response(
                {
                    'message': 'Recommendation submitted successfully',
                    'recommendation': AgentRecommendationSerializer(recommendation).data
                },
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def update(self, request, *args, **kwargs):
        """
        Update recommendation.
        Agents can update their recommendations if not yet reviewed by landlord.
        """
        instance = self.get_object()
        
        # Only the agent who created the recommendation can update it
        if request.user != instance.agent:
            return Response(
                {'error': 'You can only update your own recommendations'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Cannot update if landlord has already reviewed or overridden
        if instance.landlord_reviewed_at or instance.landlord_overridden:
            return Response(
                {'error': 'Cannot update recommendation that has been reviewed or overridden'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Cannot update if override period has expired
        if instance.override_deadline and timezone.now() > instance.override_deadline:
            return Response(
                {'error': 'Cannot update recommendation after override period has expired'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().update(request, *args, **kwargs)
    
    def destroy(self, request, *args, **kwargs):
        """
        Delete recommendation.
        Only agents can delete their own recommendations if not yet reviewed.
        """
        instance = self.get_object()
        
        # Only the agent who created the recommendation can delete it
        if request.user != instance.agent:
            return Response(
                {'error': 'You can only delete your own recommendations'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Cannot delete if landlord has already reviewed or overridden
        if instance.landlord_reviewed_at or instance.landlord_overridden:
            return Response(
                {'error': 'Cannot delete recommendation that has been reviewed or overridden'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def override(self, request, pk=None):
        """
        Landlord overrides agent's decision.
        Only landlords can override within the override period.
        """
        recommendation = self.get_object()
        
        # Check if user is the landlord
        if request.user.role != 'landlord':
            return Response(
                {'error': 'Only landlords can override agent decisions'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        if recommendation.property.landlord != request.user:
            return Response(
                {'error': 'You can only override decisions for your properties'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if this is a final decision (has override period)
        if not recommendation.is_final_decision:
            return Response(
                {'error': 'This recommendation is not a final decision and does not require override'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Check if already overridden
        if recommendation.landlord_overridden:
            return Response(
                {'error': 'This decision has already been overridden'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Check if override period has expired
        if recommendation.override_deadline and timezone.now() > recommendation.override_deadline:
            return Response(
                {'error': 'Override period has expired'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Get override decision from request
        override_decision = request.data.get('decision')
        if override_decision not in ['approve', 'reject']:
            return Response(
                {'error': 'decision must be either "approve" or "reject"'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Override the decision
        recommendation.landlord_overridden = True
        recommendation.landlord_reviewed_at = timezone.now()
        recommendation.save()
        
        # Update booking status based on override decision
        booking = recommendation.booking
        if override_decision == 'reject':
            booking.status = 'rejected'
        else:
            booking.status = 'approved'
            # Calculate and create commission if applicable
            from agents.services import calculate_and_create_commission
            calculate_and_create_commission(booking)
        booking.save()
        
        # Send notifications to agent and student
        try:
            NotificationService.notify_decision_overridden(recommendation, request.user)
        except Exception as e:
            # Log error but don't fail the override
            logger.error(f"Failed to send override notification: {e}", exc_info=True)
        
        serializer = self.get_serializer(recommendation)
        return Response(
            {
                'message': f'Decision overridden successfully. Application {override_decision}d.',
                'recommendation': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=False, methods=['get'], permission_classes=[IsLandlordOrAgent])
    def pending_reviews(self, request):
        """
        Get pending application reviews for agent.
        Only agents can access this endpoint.
        """
        if request.user.role != 'agent':
            return Response(
                {'error': 'Only agents can access pending reviews'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Get properties assigned to this agent with review permissions
        assigned_property_ids = PropertyAgent.objects.filter(
            agent=request.user,
            status='active',
            can_review_applications=True
        ).values_list('property_id', flat=True)
        
        # Get pending bookings for these properties
        from listings.models import Booking, Listing
        
        pending_bookings = Booking.objects.filter(
            listing__parent_property__in=assigned_property_ids,
            status='pending'
        ).exclude(
            # Exclude bookings that already have recommendations
            id__in=AgentRecommendation.objects.values_list('booking_id', flat=True)
        )
        
        # Serialize and return
        from listings.serializers import BookingSerializer
        serializer = BookingSerializer(pending_bookings, many=True)
        return Response(serializer.data)



class PropertyInspectionViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing PropertyInspection.
    
    Agents can:
    - Schedule inspections for their assigned properties
    - Update inspection progress
    - Complete inspections with checklist
    - View their inspections
    
    Landlords can:
    - View inspections for their properties
    - Review completed inspections
    """
    queryset = PropertyInspection.objects.all()
    permission_classes = [IsLandlordOrAgent]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['property__name', 'agent__email', 'inspection_type']
    ordering_fields = ['created_at', 'scheduled_date', 'status']
    ordering = ['-scheduled_date']
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'create':
            return PropertyInspectionCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return PropertyInspectionUpdateSerializer
        elif self.action == 'complete':
            return PropertyInspectionCompleteSerializer
        elif self.action == 'review':
            return PropertyInspectionReviewSerializer
        return PropertyInspectionSerializer
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Agents see inspections for their assigned properties
        - Landlords see inspections for their properties
        - Admins see all inspections
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return PropertyInspection.objects.none()
        
        if user.role == 'admin':
            queryset = PropertyInspection.objects.all()
        elif user.role == 'agent':
            # Agents see inspections for properties they are assigned to
            assigned_property_ids = PropertyAgent.objects.filter(
                agent=user,
                status='active',
                can_conduct_inspections=True
            ).values_list('property_id', flat=True)
            queryset = PropertyInspection.objects.filter(property_id__in=assigned_property_ids)
        elif user.role == 'landlord':
            # Landlords see inspections for their properties
            queryset = PropertyInspection.objects.filter(property__landlord=user)
        else:
            return PropertyInspection.objects.none()
        
        # Apply status filter if provided
        status_filter = self.request.query_params.get('status', None)
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        
        # Apply property filter if provided
        property_id = self.request.query_params.get('property', None)
        if property_id:
            queryset = queryset.filter(property_id=property_id)
        
        # Apply inspection type filter if provided
        inspection_type = self.request.query_params.get('inspection_type', None)
        if inspection_type:
            queryset = queryset.filter(inspection_type=inspection_type)
        
        return queryset
    
    def create(self, request, *args, **kwargs):
        """
        Schedule a new inspection.
        Only agents can schedule inspections.
        """
        if request.user.role != 'agent':
            return Response(
                {'error': 'Only agents can schedule inspections'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        serializer = self.get_serializer(data=request.data)
        if serializer.is_valid():
            inspection = serializer.save()
            
            # Send notification to tenant (24h advance notice)
            try:
                if inspection.tenant:
                    NotificationService.notify_inspection_scheduled(inspection)
            except Exception as e:
                # Log error but don't fail the inspection creation
                logger.error(f"Failed to send inspection scheduled notification: {e}", exc_info=True)
            
            return Response(
                {
                    'message': 'Inspection scheduled successfully',
                    'inspection': PropertyInspectionSerializer(inspection).data
                },
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def update(self, request, *args, **kwargs):
        """
        Update inspection progress.
        Only the agent who created the inspection can update it.
        """
        instance = self.get_object()
        
        # Check if user is the agent who created the inspection
        if request.user != instance.agent:
            return Response(
                {'error': 'You can only update your own inspections'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Cannot update completed or cancelled inspections
        if instance.status in ['completed', 'cancelled']:
            return Response(
                {'error': f'Cannot update inspection with status: {instance.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().update(request, *args, **kwargs)
    
    def destroy(self, request, *args, **kwargs):
        """
        Cancel inspection.
        Only the agent who created the inspection or the landlord can cancel.
        """
        instance = self.get_object()
        
        # Check permissions
        if request.user.role == 'agent':
            if instance.agent != request.user:
                return Response(
                    {'error': 'You can only cancel your own inspections'},
                    status=status.HTTP_403_FORBIDDEN
                )
        elif request.user.role == 'landlord':
            if instance.property.landlord != request.user:
                return Response(
                    {'error': 'You can only cancel inspections for your properties'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            return Response(
                {'error': 'Only agents or landlords can cancel inspections'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Cannot cancel completed inspections
        if instance.status == 'completed':
            return Response(
                {'error': 'Cannot cancel completed inspections'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Cancel the inspection
        instance.status = 'cancelled'
        instance.save()
        
        return Response(
            {'message': 'Inspection cancelled successfully'},
            status=status.HTTP_200_OK
        )
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def complete(self, request, pk=None):
        """
        Complete inspection with full checklist and findings.
        Only the agent who created the inspection can complete it.
        """
        inspection = self.get_object()
        
        # Check if user is the agent who created the inspection
        if request.user != inspection.agent:
            return Response(
                {'error': 'You can only complete your own inspections'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if inspection is scheduled or in progress
        if inspection.status not in ['scheduled', 'in_progress']:
            return Response(
                {'error': f'Cannot complete inspection with status: {inspection.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Update inspection with completion details
        serializer = PropertyInspectionCompleteSerializer(inspection, data=request.data, partial=True)
        if serializer.is_valid():
            completed_inspection = serializer.save()
            
            # Send notification to landlord with inspection report
            try:
                NotificationService.notify_inspection_completed(completed_inspection)
            except Exception as e:
                # Log error but don't fail the completion
                logger.error(f"Failed to send inspection completed notification: {e}", exc_info=True)
            
            return Response(
                {
                    'message': 'Inspection completed successfully',
                    'inspection': PropertyInspectionSerializer(completed_inspection).data
                },
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=True, methods=['post'], permission_classes=[IsLandlordOrAgent])
    def review(self, request, pk=None):
        """
        Landlord reviews completed inspection.
        Only landlords can review inspections.
        """
        inspection = self.get_object()
        
        # Check if user is the landlord
        if request.user.role != 'landlord':
            return Response(
                {'error': 'Only landlords can review inspections'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        if inspection.property.landlord != request.user:
            return Response(
                {'error': 'You can only review inspections for your properties'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Check if inspection is completed
        if inspection.status != 'completed':
            return Response(
                {'error': 'Can only review completed inspections'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Update inspection with landlord review
        serializer = PropertyInspectionReviewSerializer(inspection, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            
            return Response(
                {
                    'message': 'Inspection reviewed successfully',
                    'inspection': PropertyInspectionSerializer(inspection).data
                },
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['get'], permission_classes=[IsLandlordOrAgent])
    def upcoming(self, request):
        """
        Get upcoming scheduled inspections.
        Agents see their upcoming inspections, landlords see all upcoming for their properties.
        """
        queryset = self.get_queryset()
        
        # Filter for scheduled inspections in the future
        upcoming_inspections = queryset.filter(
            status='scheduled',
            scheduled_date__gte=timezone.now()
        ).order_by('scheduled_date')
        
        serializer = self.get_serializer(upcoming_inspections, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'], permission_classes=[IsLandlordOrAgent])
    def completed(self, request):
        """
        Get completed inspections.
        Agents see their completed inspections, landlords see all completed for their properties.
        """
        queryset = self.get_queryset()
        
        # Filter for completed inspections
        completed_inspections = queryset.filter(status='completed').order_by('-completed_date')
        
        serializer = self.get_serializer(completed_inspections, many=True)
        return Response(serializer.data)


class AgentNotificationViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for managing agent notifications.
    Provides read-only access to notifications with mark as read functionality.
    """
    serializer_class = 'AgentNotificationSerializer'  # Will be defined in serializers.py
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        """
        Return notifications for the current user only.
        """
        return AgentNotification.objects.filter(recipient=self.request.user)
    
    def get_serializer_class(self):
        """Import serializer dynamically to avoid circular imports"""
        from .serializers import AgentNotificationSerializer
        return AgentNotificationSerializer
    
    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        """
        Mark a specific notification as read.
        """
        notification = self.get_object()
        notification.mark_as_read()
        
        return Response(
            {
                'message': 'Notification marked as read',
                'notification': self.get_serializer(notification).data
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        """
        Mark all notifications as read for the current user.
        """
        count = NotificationService.mark_all_as_read(request.user)
        
        return Response(
            {
                'message': f'{count} notifications marked as read'
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=False, methods=['get'])
    def unread_count(self, request):
        """
        Get count of unread notifications for the current user.
        """
        count = NotificationService.get_unread_count(request.user)
        
        return Response(
            {
                'unread_count': count
            },
            status=status.HTTP_200_OK
        )
    
    @action(detail=False, methods=['get'])
    def unread(self, request):
        """
        Get all unread notifications for the current user.
        """
        unread_notifications = self.get_queryset().filter(is_read=False).order_by('-created_at')
        serializer = self.get_serializer(unread_notifications, many=True)
        
        return Response(serializer.data)


class AgentCommissionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for managing AgentCommission records.
    
    Agents can:
    - View their commission records
    - Get commission summary statistics
    
    Landlords can:
    - View commission records for their properties
    - Get commission statistics by property
    """
    queryset = AgentCommission.objects.all()
    permission_classes = [IsLandlordOrAgent]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['agent__email', 'agent__first_name', 'agent__last_name', 'property__name']
    ordering_fields = ['created_at', 'amount', 'status']
    ordering = ['-created_at']
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'summary':
            from .serializers import AgentCommissionSummarySerializer
            return AgentCommissionSummarySerializer
        from .serializers import AgentCommissionSerializer
        return AgentCommissionSerializer
    
    def get_queryset(self):
        """
        Filter queryset based on user role:
        - Agents see their commission records
        - Landlords see commission records for their properties
        - Admins see all commission records
        """
        user = self.request.user
        
        if not user.is_authenticated:
            return AgentCommission.objects.none()
        
        if user.role == 'admin':
            queryset = AgentCommission.objects.all()
        elif user.role == 'agent':
            queryset = AgentCommission.objects.filter(agent=user)
        elif user.role == 'landlord':
            # Landlords see commission records for their properties
            queryset = AgentCommission.objects.filter(property__landlord=user)
        else:
            return AgentCommission.objects.none()
        
        # Apply status filter if provided
        status_filter = self.request.query_params.get('status', None)
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        
        # Apply property filter if provided
        property_id = self.request.query_params.get('property', None)
        if property_id:
            queryset = queryset.filter(property_id=property_id)
        
        return queryset
    
    @action(detail=False, methods=['get'], permission_classes=[IsLandlordOrAgent])
    def summary(self, request):
        """
        Get commission summary statistics.
        Agents see their own stats, landlords see stats for their properties.
        """
        queryset = self.get_queryset()
        
        from django.db.models import Sum, Count, Avg
        
        # Calculate summary statistics
        stats = queryset.aggregate(
            total_commissions=Sum('amount') or 0,
            pending_commissions=Sum('amount', filter=models.Q(status='pending')) or 0,
            paid_commissions=Sum('amount', filter=models.Q(status='paid')) or 0,
            commission_count=Count('id'),
            average_commission=Avg('amount') or 0
        )
        
        # Count unique properties
        properties_count = queryset.values('property').distinct().count()
        stats['properties_count'] = properties_count
        
        serializer = self.get_serializer(stats)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'], permission_classes=[IsLandlordOrAgent])
    def by_property(self, request):
        """
        Get commission records grouped by property.
        """
        property_id = request.query_params.get('property_id')
        if not property_id:
            return Response(
                {'error': 'property_id parameter is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Filter by property
        queryset = self.get_queryset().filter(property_id=property_id)
        
        # Check if user has access to this property
        if not queryset.exists():
            return Response(
                {'error': 'Property not found or access denied'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

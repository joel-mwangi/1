from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django_filters.rest_framework import DjangoFilterBackend
from django.db.models import Q, Count, Avg, F
from django.utils import timezone
from datetime import timedelta

from .models import (
    SupportTicket, 
    SupportMessage, 
    SupportCategory,
    SupportKnowledgeBase
)
from .serializers import (
    SupportTicketSerializer,
    SupportTicketCreateSerializer,
    SupportTicketUpdateSerializer,
    SupportMessageCreateSerializer,
    SupportMessageSerializer,
    SupportCategorySerializer,
    SupportKnowledgeBaseSerializer,
    SupportAnalyticsSerializer
)

class SupportCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SupportCategory.objects.filter(is_active=True)
    serializer_class = SupportCategorySerializer
    permission_classes = [IsAuthenticated]

class SupportTicketViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'priority', 'ticket_type', 'category', 'assigned_to']
    search_fields = ['title', 'description', 'tags']
    ordering_fields = ['created_at', 'updated_at', 'priority', 'status']
    ordering = ['-created_at']

    def get_serializer_class(self):
        if self.action == 'create':
            return SupportTicketCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return SupportTicketUpdateSerializer
        return SupportTicketSerializer

    def get_queryset(self):
        user = self.request.user
        
        if user.role in ['admin']:
            # Staff can see all tickets
            queryset = SupportTicket.objects.all()
            
            # Filter by assignment if requested
            if self.request.query_params.get('my_tickets'):
                queryset = queryset.filter(assigned_to=user)
                
        else:
            # Users can only see their own tickets
            queryset = SupportTicket.objects.filter(user=user)
        
        return queryset.select_related(
            'user', 'assigned_to', 'category', 'related_listing', 
            'related_booking', 'related_payment'
        ).prefetch_related('messages', 'history')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=['post'])
    def add_message(self, request, pk=None):
        """Add a message to the ticket"""
        ticket = self.get_object()
        
        # Check permissions
        if (request.user != ticket.user and 
            request.user.role not in ['admin'] and
            request.user != ticket.assigned_to):
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        serializer = SupportMessageCreateSerializer(
            data=request.data, 
            context={'request': request}
        )
        
        if serializer.is_valid():
            message = serializer.save(
                ticket=ticket,
                sender=request.user
            )
            
            # Update ticket status if needed
            if ticket.status == 'waiting_user' and request.user == ticket.user:
                ticket.status = 'in_progress'
                ticket.save()
            
            response_serializer = SupportMessageSerializer(
                message, 
                context={'request': request}
            )
            return Response(response_serializer.data, status=status.HTTP_201_CREATED)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def assign_ticket(self, request, pk=None):
        """Assign ticket to staff member"""
        if request.user.role not in ['admin']:
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        ticket = self.get_object()
        assignee_id = request.data.get('assignee_id')
        
        if assignee_id:
            from django.contrib.auth import get_user_model
            User = get_user_model()
            try:
                assignee = User.objects.get(
                    id=assignee_id, 
                    role__in=['admin']
                )
                ticket.assigned_to = assignee
                ticket.save()
                
                return Response({'status': 'Ticket assigned successfully'})
            except User.DoesNotExist:
                return Response(
                    {'error': 'Invalid assignee'}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
        else:
            # Unassign ticket
            ticket.assigned_to = None
            ticket.save()
            return Response({'status': 'Ticket unassigned'})

    @action(detail=True, methods=['post'])
    def update_priority(self, request, pk=None):
        """Update ticket priority"""
        if request.user.role not in ['admin']:
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        ticket = self.get_object()
        priority = request.data.get('priority')
        
        if priority in dict(SupportTicket.PRIORITY_CHOICES):
            old_priority = ticket.priority
            ticket.priority = priority
            ticket.save()
            
            # Create history record
            from .models import SupportTicketHistory
            SupportTicketHistory.objects.create(
                ticket=ticket,
                changed_by=request.user,
                field_name='priority',
                old_value=old_priority,
                new_value=priority,
                change_reason=f'Priority updated by {request.user.email}'
            )
            
            return Response({'status': 'Priority updated successfully'})
        
        return Response(
            {'error': 'Invalid priority'}, 
            status=status.HTTP_400_BAD_REQUEST
        )

    @action(detail=True, methods=['post'])
    def close_ticket(self, request, pk=None):
        """Close a ticket"""
        ticket = self.get_object()
        
        # Check permissions
        if (request.user != ticket.user and 
            request.user.role not in ['admin']):
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        resolution_notes = request.data.get('resolution_notes', '')
        
        ticket.status = 'closed'
        ticket.resolution_notes = resolution_notes
        ticket.closed_at = timezone.now()
        ticket.save()
        
        return Response({'status': 'Ticket closed successfully'})

    @action(detail=True, methods=['post'])
    def reopen_ticket(self, request, pk=None):
        """Reopen a closed ticket"""
        ticket = self.get_object()
        
        # Check permissions
        if (request.user != ticket.user and 
            request.user.role not in ['admin']):
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        if ticket.status != 'closed':
            return Response(
                {'error': 'Only closed tickets can be reopened'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        ticket.status = 'open'
        ticket.closed_at = None
        ticket.save()
        
        return Response({'status': 'Ticket reopened successfully'})

    @action(detail=False, methods=['get'])
    def my_tickets(self, request):
        """Get current user's tickets"""
        tickets = self.get_queryset().filter(user=request.user)
        
        # Apply filters
        status_filter = request.query_params.get('status')
        if status_filter:
            tickets = tickets.filter(status=status_filter)
        
        page = self.paginate_queryset(tickets)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        
        serializer = self.get_serializer(tickets, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def analytics(self, request):
        """Get support analytics (admin only)"""
        if request.user.role not in ['admin']:
            return Response(
                {'error': 'Permission denied'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        # Time filters
        days = int(request.query_params.get('days', 30))
        start_date = timezone.now() - timedelta(days=days)
        
        # Basic counts
        total_tickets = SupportTicket.objects.count()
        recent_tickets = SupportTicket.objects.filter(created_at__gte=start_date)
        
        # Status breakdown
        status_counts = dict(
            SupportTicket.objects.values('status').annotate(
                count=Count('id')
            ).values_list('status', 'count')
        )
        
        # Priority breakdown
        priority_counts = dict(
            SupportTicket.objects.values('priority').annotate(
                count=Count('id')
            ).values_list('priority', 'count')
        )
        
        # Type breakdown
        type_counts = dict(
            SupportTicket.objects.values('ticket_type').annotate(
                count=Count('id')
            ).values_list('ticket_type', 'count')
        )
        
        # Response and resolution times
        response_times = SupportTicket.objects.filter(
            first_response_at__isnull=False
        ).annotate(
            response_time_hours=F('first_response_at') - F('created_at')
        ).aggregate(
            avg_response_time=Avg('response_time_hours')
        )
        
        resolution_times = SupportTicket.objects.filter(
            resolved_at__isnull=False
        ).annotate(
            resolution_time_hours=F('resolved_at') - F('created_at')
        ).aggregate(
            avg_resolution_time=Avg('resolution_time_hours')
        )
        
        # Calculate averages in hours
        avg_response_hours = 0
        if response_times['avg_response_time']:
            avg_response_hours = response_times['avg_response_time'].total_seconds() / 3600
        
        avg_resolution_hours = 0
        if resolution_times['avg_resolution_time']:
            avg_resolution_hours = resolution_times['avg_resolution_time'].total_seconds() / 3600
        
        # Resolution rate
        resolved_count = status_counts.get('resolved', 0) + status_counts.get('closed', 0)
        resolution_rate = (resolved_count / total_tickets * 100) if total_tickets > 0 else 0
        
        analytics_data = {
            'total_tickets': total_tickets,
            'open_tickets': status_counts.get('open', 0),
            'in_progress_tickets': status_counts.get('in_progress', 0),
            'resolved_tickets': status_counts.get('resolved', 0),
            'overdue_tickets': SupportTicket.objects.filter(is_overdue=True).count(),
            'avg_response_time_hours': round(avg_response_hours, 2),
            'avg_resolution_time_hours': round(avg_resolution_hours, 2),
            'tickets_by_priority': priority_counts,
            'tickets_by_type': type_counts,
            'tickets_by_status': status_counts,
            'resolution_rate': round(resolution_rate, 2),
            'customer_satisfaction': 0.0  # Placeholder for future implementation
        }
        
        serializer = SupportAnalyticsSerializer(analytics_data)
        return Response(serializer.data)

class SupportKnowledgeBaseViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SupportKnowledgeBase.objects.filter(is_published=True)
    serializer_class = SupportKnowledgeBaseSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['category', 'is_featured']
    search_fields = ['title', 'content', 'tags']

    @action(detail=True, methods=['post'])
    def vote_helpful(self, request, pk=None):
        """Vote article as helpful"""
        article = self.get_object()
        vote_type = request.data.get('helpful', True)
        
        if vote_type:
            article.helpful_votes += 1
        else:
            article.unhelpful_votes += 1
        
        article.save()
        return Response({'status': 'Vote recorded'})

    @action(detail=True, methods=['post'])
    def increment_views(self, request, pk=None):
        """Increment view count"""
        article = self.get_object()
        article.view_count += 1
        article.save()
        return Response({'status': 'View recorded'})

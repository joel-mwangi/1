from rest_framework import viewsets, status, filters, parsers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import JSONParser
from django.utils import timezone
from django.db.models import Q

from .models import Property, PropertyTour
from .serializers import (
    PropertySerializer,
    PropertyTourSerializer,
    PropertyTourCreateSerializer,
    PropertyTourScheduleSerializer,
    PropertyTourCompleteSerializer,
)
from .permissions import IsPropertyOwner


class PropertyViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing Properties.

    Landlords can:
    - Create properties
    - View their properties
    - Update their properties
    - Delete their properties

    Admins can:
    - View and manage all properties
    """
    queryset = Property.objects.all()
    serializer_class = PropertySerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'property_number', 'address', 'city']
    ordering_fields = ['created_at', 'name']
    ordering = ['-created_at']
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, JSONParser]

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Property.objects.none()
        if user.role == 'admin':
            return Property.objects.all()
        if user.role == 'landlord':
            return Property.objects.filter(landlord=user)
        return Property.objects.none()

    def perform_create(self, serializer):
        if self.request.user.role not in ['landlord', 'admin']:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Only landlords can create properties")
        serializer.save(landlord=self.request.user)

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if request.user.role != 'admin' and instance.landlord != request.user:
            return Response(
                {'error': 'Only the property owner can update this property'},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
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
        from listings.models import Listing
        from listings.serializers import ListingSerializer

        property_obj = self.get_object()
        units = Listing.objects.filter(parent_property=property_obj)
        serializer = ListingSerializer(units, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['get'])
    def stats(self, request, pk=None):
        """Get property statistics"""
        from listings.models import Listing

        property_obj = self.get_object()
        units = Listing.objects.filter(parent_property=property_obj)
        total_units = units.count()
        available_units = units.filter(status='available').count()
        booked_units = units.filter(status='booked').count()

        return Response({
            'total_units': total_units,
            'available_units': available_units,
            'booked_units': booked_units,
            'occupancy_rate': (booked_units / total_units * 100) if total_units > 0 else 0,
        })


class PropertyTourViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing PropertyTour requests.

    Students can:
    - Create tour requests
    - View their tour requests
    - Cancel their tour requests

    Landlords can:
    - View tour requests for their properties
    - Schedule and complete tours

    Admins can:
    - View all tours
    """
    queryset = PropertyTour.objects.all()
    permission_classes = [IsAuthenticated]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['property__name', 'student__email', 'student__first_name', 'student__last_name']
    ordering_fields = ['created_at', 'scheduled_date', 'status']
    ordering = ['-created_at']

    def get_serializer_class(self):
        if self.action == 'create':
            return PropertyTourCreateSerializer
        if self.action == 'schedule':
            return PropertyTourScheduleSerializer
        if self.action == 'complete':
            return PropertyTourCompleteSerializer
        return PropertyTourSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return PropertyTour.objects.none()
        queryset = PropertyTour.objects.select_related(
            'property',
            'student',
            'listing',
            'listing__parent_property',
        )
        if user.role == 'admin':
            return queryset
        if user.role == 'student':
            return queryset.filter(student=user)
        if user.role == 'landlord':
            return queryset.filter(property__landlord=user)
        return PropertyTour.objects.none()

    def perform_create(self, serializer):
        if self.request.user.role != 'student':
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Only students can request tours")
        serializer.save(student=self.request.user, status='pending')

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def schedule(self, request, pk=None):
        tour = self.get_object()
        if request.user.role not in ['landlord', 'admin']:
            return Response({'error': 'Only landlords can schedule tours'}, status=status.HTTP_403_FORBIDDEN)
        serializer = PropertyTourScheduleSerializer(tour, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save(status='scheduled')
            return Response(PropertyTourSerializer(tour).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def complete(self, request, pk=None):
        tour = self.get_object()
        if request.user.role not in ['landlord', 'admin']:
            return Response({'error': 'Only landlords can complete tours'}, status=status.HTTP_403_FORBIDDEN)
        serializer = PropertyTourCompleteSerializer(tour, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save(status='completed', completed_at=timezone.now())
            return Response(PropertyTourSerializer(tour).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

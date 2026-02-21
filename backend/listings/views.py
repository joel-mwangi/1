from rest_framework import viewsets, permissions, status, filters, serializers, parsers
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.parsers import JSONParser
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Q, Avg, Sum
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.utils.timesince import timesince
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
from datetime import date, timedelta
from .models import Listing, Booking, MaintenanceRequest, PropertyDocument
from payments.models import Payment
from .serializers import (
    ListingSerializer, BookingSerializer, MaintenanceRequestSerializer,
    PropertyDocumentSerializer
)
from users.permissions import IsStudentOrAdmin
from profiles.models import Profile

# Import notification service for maintenance notifications
try:
    from agents.notifications import NotificationService
except ImportError:
    NotificationService = None


class IsLandlordOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user.is_authenticated and request.user.role == 'landlord'


class IsStudent(permissions.BasePermission):
    def has_permission(self, request, view):
        # Allow students and admins (for testing purposes)
        return request.user.is_authenticated and request.user.role in ['student', 'admin']


class IsOwnerOrReadOnly(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.uploaded_by == request.user


class ListingViewSet(viewsets.ModelViewSet):
    serializer_class = ListingSerializer
    permission_classes = [IsLandlordOrReadOnly]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['description', 'address', 'unit_number', 'parent_property__name']
    ordering_fields = ['created_at', 'price', 'status']
    ordering = ['-created_at']
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, JSONParser]

    @staticmethod
    def _sync_legacy_property_type(unit_type):
        """
        Keep legacy `property_type` aligned with the new `unit_type` taxonomy.
        """
        mapping = {
            'studio': 'studio',
            'apartment_1br': 'apartment',
            'apartment_2br': 'apartment',
            'apartment_3br_plus': 'apartment',
            'private_room': 'room',
            'shared_room': 'room',
            'ensuite_room': 'room',
            'duplex': 'duplex',
            'townhouse_unit': 'house',
        }
        return mapping.get(unit_type, 'apartment')

    def get_queryset(self):
        user = self.request.user
        parent_property_id = self.request.query_params.get('parent_property')
        status_filter = self.request.query_params.get('status')
        queryset = None

        if user.is_authenticated:
            if user.role == 'admin':
                queryset = Listing.objects.all()
            elif user.role == 'landlord':
                queryset = Listing.objects.filter(landlord=user)
        if queryset is None:
            queryset = Listing.objects.filter(status='available')

        if parent_property_id:
            queryset = queryset.filter(parent_property_id=parent_property_id)

        if status_filter and status_filter != 'all':
            queryset = queryset.filter(status=status_filter)

        return queryset

    def perform_create(self, serializer):
        parent_property = serializer.validated_data.get('parent_property')
        unit_type = serializer.validated_data.get('unit_type')

        # Landlords must always create listings as units under one of their properties.
        if self.request.user.role == 'landlord':
            if not parent_property:
                raise serializers.ValidationError({
                    'parent_property': 'Parent property is required when creating a unit.'
                })
            if parent_property.landlord_id != self.request.user.id:
                raise serializers.ValidationError({
                    'parent_property': 'You can only create units under your own properties.'
                })
        if not unit_type:
            raise serializers.ValidationError({
                'unit_type': 'Unit type is required.'
            })
        synced_property_type = self._sync_legacy_property_type(unit_type)
        serializer.save(
            landlord=self.request.user,
            property_type=synced_property_type,
        )

    def perform_update(self, serializer):
        parent_property = serializer.validated_data.get('parent_property')
        unit_type = serializer.validated_data.get('unit_type')
        if parent_property is None:
            parent_property = getattr(serializer.instance, 'parent_property', None)
        if unit_type is None:
            unit_type = getattr(serializer.instance, 'unit_type', None)

        if self.request.user.role == 'landlord':
            if not parent_property:
                raise serializers.ValidationError({
                    'parent_property': 'Parent property is required for units.'
                })
            if parent_property.landlord_id != self.request.user.id:
                raise serializers.ValidationError({
                    'parent_property': 'You can only assign units to your own properties.'
                })
        if not unit_type:
            raise serializers.ValidationError({
                'unit_type': 'Unit type is required.'
            })

        synced_property_type = self._sync_legacy_property_type(unit_type)
        serializer.save(
            property_type=synced_property_type,
        )

    @action(detail=False, methods=['get'])
    def dashboard_stats(self, request):
        if not request.user.is_authenticated or request.user.role != 'landlord':
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        listings = Listing.objects.filter(landlord=request.user)
        total_listings = listings.count()
        available_listings = listings.filter(status='available').count()
        bookings = Booking.objects.filter(listing__landlord=request.user)
        total_bookings = bookings.count()
        maintenance_requests = MaintenanceRequest.objects.filter(
            listing__landlord=request.user,
            status='pending'
        ).count()

        return Response({
            'total_listings': total_listings,
            'available_listings': available_listings,
            'total_bookings': total_bookings,
            'pending_maintenance': maintenance_requests,
        })

    @action(detail=False, methods=['get'])
    def stats(self, request):
        if not request.user.is_authenticated or request.user.role != 'landlord':
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        listings = Listing.objects.filter(landlord=request.user)
        active_listings = listings.filter(status='available').count()
        total_income = Payment.objects.filter(payee=request.user, status='completed').aggregate(total=Sum('amount'))['total'] or 0
        booked_listings = listings.filter(status='booked').count()
        occupancy_rate = (booked_listings / listings.count()) * 100 if listings.count() > 0 else 0
        pending_applications = Booking.objects.filter(listing__landlord=request.user, status='pending').count()

        return Response({
            'activeListings': active_listings,
            'totalIncome': total_income,
            'occupancyRate': round(occupancy_rate, 2),
            'pendingApplications': pending_applications,
        })

    @action(detail=False, methods=['get'])
    def applications(self, request):
        if not request.user.is_authenticated or request.user.role != 'landlord':
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        bookings = Booking.objects.filter(listing__landlord=request.user).select_related('student', 'listing')
        data = []
        for booking in bookings:
            data.append({
                'id': booking.id,
                'student': {
                    'name': booking.student.get_full_name() or booking.student.email,
                    'email': booking.student.email,
                    'university': getattr(booking.student, 'university', ''),
                    'avatar': getattr(booking.student, 'avatar', None),
                },
                'listing': {
                    'title': booking.listing.title,
                    'address': booking.listing.address,
                },
                'status': booking.status,
                'created_at': booking.created_at,
                'move_in_at': booking.move_in_at,
                'move_out_date': booking.move_out_date,
                'end_request_status': booking.end_request_status,
                'notice_submitted_at': booking.notice_submitted_at,
                'message': booking.notes,
            })
        return Response(data)

    @action(detail=False, methods=['patch'], url_path=r'applications/(?P<application_id>\d+)')
    def update_application(self, request, application_id=None):
        if not request.user.is_authenticated or request.user.role != 'landlord':
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            booking = Booking.objects.get(
                id=application_id,
                listing__landlord=request.user
            )
        except Booking.DoesNotExist:
            return Response(
                {'error': 'Application not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        action = request.data.get('action')
        reason = request.data.get('reason', '')

        if action == 'approve':
            was_approved = booking.status == 'approved'
            booking.status = 'approved'
            # Keep approve idempotent: only create side-effects once.
            if not was_approved:
                # Create single initial payment (security deposit + first month's rent)
                # Initial payment:
                # - month-to-month: deposit + first month
                # - fixed term: deposit + full lease months upfront
                initial_months = booking.listing.get_initial_rent_months()
                total_initial_amount = booking.security_deposit + (booking.monthly_rent * initial_months)
                existing_initial_payment = Payment.objects.filter(
                    booking=booking,
                    payment_type='initial'
                ).first()

                if not existing_initial_payment:
                    Payment.objects.create(
                        payer=booking.student,
                        payee=booking.listing.landlord,
                        amount=total_initial_amount,
                        payment_type='initial',
                        listing=booking.listing,
                        booking=booking,
                        status='pending',
                        reference=f"initial_{booking.id}_{timezone.now().strftime('%Y%m%d%H%M%S%f')}",
                        due_date=timezone.now() + timedelta(days=7)  # Due in 7 days
                    )

                # Calculate and create commission if applicable
                from agents.services import calculate_and_create_commission
                calculate_and_create_commission(booking)
        elif action == 'reject':
            booking.status = 'rejected'
            booking.notes = reason
        else:
            return Response(
                {'error': 'Invalid action'},
                status=status.HTTP_400_BAD_REQUEST
            )

        booking.save()
        return Response({
            'id': booking.id,
            'status': booking.status,
            'message': 'Application updated successfully'
        })

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def featured(self, request):
        """
        Get featured listings for homepage display
        """
        featured_listings = Listing.objects.filter(
            status='available',
            featured=True
        ).order_by('-created_at')[:6]  # Get up to 6 featured listings

        if not featured_listings.exists():
            # If no featured listings, return recent available listings
            featured_listings = Listing.objects.filter(
                status='available'
            ).order_by('-created_at')[:6]

        serializer = self.get_serializer(featured_listings, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def popular(self, request):
        """
        Get popular/trending listings based on booking count
        """
        from django.db.models import Count

        popular_listings = Listing.objects.filter(
            status='available'
        ).annotate(
            booking_count=Count('bookings')
        ).order_by('-booking_count', '-created_at')[:10] 

        serializer = self.get_serializer(popular_listings, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny])
    def search(self, request):
        """
        Search listings with filters
        """
        query = request.data.get('query', '')
        location = request.data.get('location', '')
        min_price = request.data.get('min_price')
        max_price = request.data.get('max_price')
        unit_type = request.data.get('unit_type') or request.data.get('property_type')
        property_type = request.data.get('property_category')
        parent_property_id = request.data.get('parent_property')
        amenities = request.data.get('amenities', [])

        queryset = Listing.objects.filter(status='available')

        # Text search in parent property name, description, address, and unit number
        if query:
            queryset = queryset.filter(
                Q(parent_property__name__icontains=query) |
                Q(description__icontains=query) |
                Q(address__icontains=query) |
                Q(unit_number__icontains=query)
            )

        # Location filter
        if location:
            queryset = queryset.filter(
                Q(address__icontains=location) 

            )

        # Price range filter
        if min_price:
            queryset = queryset.filter(price__gte=min_price)
        if max_price:
            queryset = queryset.filter(price__lte=max_price)

        # Unit type filter
        if unit_type:
            queryset = queryset.filter(unit_type=unit_type)

        # Parent property category filter
        if property_type:
            queryset = queryset.filter(parent_property__property_type=property_type)

        # Parent property filter
        if parent_property_id:
            queryset = queryset.filter(parent_property_id=parent_property_id)

        # Amenities filter (if amenities field exists)
        if amenities:
            for amenity in amenities:
                queryset = queryset.filter(amenities__icontains=amenity)

        # Order by relevance (newest first for now)
        queryset = queryset.order_by('-created_at')

        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def property_options(self, request):
        """
        List distinct parent properties that currently have available units/listings.
        Used by student search filter dropdown.
        """
        rows = (
            Listing.objects.filter(status='available', parent_property__isnull=False)
            .values(
                'parent_property_id',
                'parent_property__name',
                'parent_property__city',
                'parent_property__region',
            )
            .distinct()
            .order_by('parent_property__name')
        )

        data = [
            {
                'id': row['parent_property_id'],
                'name': row['parent_property__name'],
                'city': row['parent_property__city'],
                'region': row['parent_property__region'],
            }
            for row in rows
        ]
        return Response(data)

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def property_catalog(self, request):
        """
        Return all active properties with summary details and unit counts
        for the student "View All Properties" catalog.
        """
        from django.db.models import Count
        from agents.models import Property

        properties = (
            Property.objects.filter(is_active=True)
            .annotate(
                total_units_count=Count('units', distinct=True),
                available_units=Count('units', filter=Q(units__status='available'), distinct=True),
            )
            .order_by('-created_at')
        )

        data = []
        for property_obj in properties:
            images = property_obj.images or []
            cover_image = images[0] if images else None
            if cover_image and hasattr(request, 'build_absolute_uri'):
                cover_image = request.build_absolute_uri(cover_image)

            data.append({
                'id': str(property_obj.id),
                'name': property_obj.name,
                'property_type': property_obj.property_type,
                'property_type_display': property_obj.get_property_type_display(),
                'description': property_obj.description,
                'address': property_obj.address,
                'city': property_obj.city,
                'region': property_obj.region,
                'cover_image': cover_image,
                'total_units': property_obj.total_units_count,
                'available_units': property_obj.available_units,
            })

        return Response(data)

    @action(detail=True, methods=['post'])
    def update_status(self, request, pk=None):
        listing = self.get_object()
        new_status = request.data.get('status')
        if new_status not in dict(Listing.LISTING_STATUS_CHOICES):
            return Response(
                {'error': 'Invalid status'},
                status=status.HTTP_400_BAD_REQUEST
            )

        listing.status = new_status
        listing.save()
        return Response(ListingSerializer(listing).data)

    @action(detail=False, methods=['get'], url_path='student/applications')
    def student_applications(self, request):
        """
        Get applications for the current student user
        """
        if not request.user.is_authenticated or request.user.role != 'student':
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        bookings = Booking.objects.filter(student=request.user).select_related('listing', 'listing__parent_property')
        data = []
        for booking in bookings:
            image_url = None
            if booking.listing.images:
                image_url = request.build_absolute_uri(booking.listing.images[0])

            data.append({
                'id': booking.id,
                'listing': {
                    'id': booking.listing.id,
                    'title': booking.listing.title,
                    'address': booking.listing.address,
                    'image': image_url,
                    'lease_term': booking.listing.lease_term,
                    'unit_number': booking.listing.unit_number,
                    'parent_property': booking.listing.parent_property_id,
                    'parent_property_name': (
                        booking.listing.parent_property.name
                        if booking.listing.parent_property else None
                    ),
                    'start_date': booking.start_date,
                    'end_date': booking.end_date,
                },
                'status': booking.status,
                'createdAt': booking.created_at.isoformat(),
                'moveInAt': booking.move_in_at.isoformat() if booking.move_in_at else None,
                'moveOutDate': booking.move_out_date.isoformat() if booking.move_out_date else None,
                'endRequestStatus': booking.end_request_status,
                'monthlyRent': str(booking.monthly_rent),
                'security_deposit': str(booking.security_deposit),
            })
        return Response(data)


class BookingViewSet(viewsets.ModelViewSet):
    queryset = Booking.objects.all()
    serializer_class = BookingSerializer
    permission_classes = [IsStudentOrAdmin]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['created_at', 'start_date', 'status']
    ordering = ['-created_at']

    def _parse_move_in_at(self, raw_value):
        if not raw_value:
            raise serializers.ValidationError('move_in_at is required when applying for a house.')

        move_in_at = parse_datetime(raw_value)
        if not move_in_at:
            raise serializers.ValidationError('Invalid move_in_at datetime format.')

        if timezone.is_naive(move_in_at):
            move_in_at = timezone.make_aware(move_in_at, timezone.get_current_timezone())

        return move_in_at

    @staticmethod
    def _end_of_next_month(base_date):
        first_of_this = base_date.replace(day=1)
        if first_of_this.month == 12:
            first_of_next = date(first_of_this.year + 1, 1, 1)
        else:
            first_of_next = date(first_of_this.year, first_of_this.month + 1, 1)

        if first_of_next.month == 12:
            first_after_next = date(first_of_next.year + 1, 1, 1)
        else:
            first_after_next = date(first_of_next.year, first_of_next.month + 1, 1)

        return first_after_next - timedelta(days=1)

    def get_queryset(self):
        user = self.request.user
        if user.role == 'admin':
            return Booking.objects.select_related('listing').all()
        elif user.role == 'landlord':
            return Booking.objects.select_related('listing').filter(listing__landlord=user)
        return Booking.objects.select_related('listing').filter(student=user)

    def perform_create(self, serializer):
        try:
            # Only verified students can create booking applications.
            if self.request.user.role == 'student':
                profile, _ = Profile.objects.get_or_create(user=self.request.user)
                if not profile.verified:
                    raise serializers.ValidationError(
                        'Your student credentials must be approved before booking a property.'
                    )

            # Get the listing first to perform validations
            listing_id = self.request.data['listing']
            listing = Listing.objects.get(pk=listing_id)

            # Check property availability
            if listing.status != 'available':
                raise serializers.ValidationError(
                    'This property is not available for booking'
                )

            # Basic check - ensure only students/admins can apply for student housing
            if listing.is_student_housing and self.request.user.role not in ['student', 'admin']:
                raise serializers.ValidationError(
                    'This property is designated for students only.'
                )

            # Check for existing pending/active applications for this student/property
            existing_booking = Booking.objects.filter(
                student=self.request.user,
                listing=listing,
                status__in=['pending', 'approved', 'active']
            ).exists()

            if existing_booking:
                raise serializers.ValidationError(
                    'You already have a pending or active application for this property'
                )

            # Security deposit equals one month's rent as per flow
            security_deposit = listing.price
            move_in_at = self._parse_move_in_at(self.request.data.get('move_in_at'))
            
            # Save the booking with all required fields
            serializer.save(
                student=self.request.user,
                monthly_rent=listing.price,
                security_deposit=security_deposit,
                move_in_at=move_in_at
            )
            
        except Listing.DoesNotExist:
            raise serializers.ValidationError('Listing not found')
        except Exception as e:
            raise

    @action(detail=False, methods=['post'])
    def create_booking(self, request):
        """Custom create action for booking applications"""
        try:
            # Only verified students can create booking applications.
            if request.user.role == 'student':
                profile, _ = Profile.objects.get_or_create(user=request.user)
                if not profile.verified:
                    return Response(
                        {'error': 'Your student credentials must be approved before booking a property.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

            # Get the listing first to perform validations
            listing_id = request.data.get('listing')
            if not listing_id:
                return Response(
                    {'error': 'listing field is required'},
                    status=status.HTTP_400_BAD_REQUEST
                )
                
            listing = Listing.objects.get(pk=listing_id)

            # Check property availability
            if listing.status != 'available':
                return Response(
                    {'error': 'This property is not available for booking'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Check for existing pending/active applications for this student/property
            existing_booking = Booking.objects.filter(
                student=request.user,
                listing=listing,
                status__in=['pending', 'approved', 'active']
            ).exists()

            if existing_booking:
                return Response(
                    {'error': 'You already have a pending or active application for this property'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Create the booking
            move_in_at = self._parse_move_in_at(request.data.get('move_in_at'))
            booking_data = {
                'student': request.user.id,
                'listing': listing.id,
                'monthly_rent': listing.price,
                'security_deposit': listing.price,
                'notes': request.data.get('notes', ''),
                'status': 'pending',
                'move_in_at': move_in_at.isoformat(),
            }
            
            serializer = self.get_serializer(data=booking_data)
            if serializer.is_valid():
                booking = serializer.save(student=request.user)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            else:
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
                
        except serializers.ValidationError as e:
            detail = getattr(e, 'detail', str(e))
            return Response(
                {'error': detail},
                status=status.HTTP_400_BAD_REQUEST
            )
        except Listing.DoesNotExist:
            return Response(
                {'error': 'Listing not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    @action(detail=True, methods=['post'])
    def update_status(self, request, pk=None):
        booking = self.get_object()
        new_status = request.data.get('status')
        
        if new_status not in dict(Booking.BOOKING_STATUS_CHOICES):
            return Response(
                {'error': 'Invalid status'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Update listing status based on booking status
        if new_status == 'active':
            booking.listing.status = 'booked'
            booking.listing.save()
        elif (new_status in ['completed', 'cancelled'] and
            booking.status == 'active'):
            booking.listing.status = 'available'
            booking.listing.save()

        # Update booking status
        booking.status = new_status
        booking.save()

        # Handle booking status updates based on payment completion
        if new_status == 'completed':
            from payments.models import Escrow
            escrow = Escrow.objects.filter(
                payment__booking=booking, 
                payment__payment_type='initial'
            ).first()
            if escrow:
                escrow.released = True
                escrow.released_at = timezone.now()
                escrow.save()

        # Return updated booking
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def end_tenancy(self, request, pk=None):
        booking = self.get_object()
        user = request.user

        if user.role not in ['student', 'admin']:
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        if user.role == 'student' and booking.student_id != user.id:
            return Response({'error': 'Not authorized for this booking'}, status=status.HTTP_403_FORBIDDEN)

        if booking.status != 'active':
            return Response({'error': 'Only active tenancies can be ended.'}, status=status.HTTP_400_BAD_REQUEST)

        booking.notice_submitted_at = timezone.now()
        booking.move_out_date = self._end_of_next_month(timezone.localdate())
        booking.end_request_status = 'requested'
        booking.save(update_fields=['notice_submitted_at', 'move_out_date', 'end_request_status', 'updated_at'])

        return Response({
            'message': 'End tenancy request submitted.',
            'booking_id': booking.id,
            'move_out_date': booking.move_out_date,
            'end_request_status': booking.end_request_status,
        })

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def review_end_tenancy(self, request, pk=None):
        booking = self.get_object()
        user = request.user

        if user.role not in ['landlord', 'admin']:
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        if user.role == 'landlord' and booking.listing.landlord_id != user.id:
            return Response({'error': 'Not authorized for this booking'}, status=status.HTTP_403_FORBIDDEN)

        decision = request.data.get('decision')
        move_out_date_raw = request.data.get('move_out_date')

        if decision not in ['approve', 'decline']:
            return Response({'error': 'decision must be approve or decline'}, status=status.HTTP_400_BAD_REQUEST)

        if decision == 'approve':
            if move_out_date_raw:
                try:
                    booking.move_out_date = date.fromisoformat(move_out_date_raw)
                except ValueError:
                    return Response({'error': 'Invalid move_out_date format. Use YYYY-MM-DD.'}, status=status.HTTP_400_BAD_REQUEST)
            elif not booking.move_out_date:
                booking.move_out_date = self._end_of_next_month(timezone.localdate())
            booking.end_request_status = 'approved'
        else:
            booking.end_request_status = 'declined'
            booking.move_out_date = None

        booking.save(update_fields=['move_out_date', 'end_request_status', 'updated_at'])

        return Response({
            'message': 'Tenancy end request reviewed.',
            'booking_id': booking.id,
            'move_out_date': booking.move_out_date,
            'end_request_status': booking.end_request_status,
        })



class MaintenanceRequestViewSet(viewsets.ModelViewSet):
    serializer_class = MaintenanceRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = []
    search_fields = ['title', 'description']
    ordering_fields = ['created_at', 'priority', 'status']
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        if user.role == 'admin':
            queryset = MaintenanceRequest.objects.all()
        elif user.role == 'landlord':
            queryset = MaintenanceRequest.objects.filter(listing__landlord=user)
        elif user.role == 'agent':
            # Agents see maintenance requests ONLY for properties they're assigned to with active status
            from agents.models import PropertyAgent
            assigned_property_ids = PropertyAgent.objects.filter(
                agent=user,
                status='active',
                can_coordinate_maintenance=True
            ).values_list('property_id', flat=True)
            queryset = MaintenanceRequest.objects.filter(property_id__in=assigned_property_ids)
        else:
            queryset = MaintenanceRequest.objects.filter(tenant=user)

        # Handle 'all' status filter
        status = self.request.query_params.get('status')
        if status and status != 'all':
            queryset = queryset.filter(status=status)

        return queryset
    
    def perform_create(self, serializer):
        """Create maintenance request and send notifications"""
        user = self.request.user
        listing = serializer.validated_data.get('listing')

        if user.role != 'student':
            raise serializers.ValidationError(
                {'error': 'Only students can create maintenance requests.'}
            )

        if not listing:
            raise serializers.ValidationError(
                {'listing_id': 'Listing is required.'}
            )

        # Student can only request maintenance for listings where they are active tenants.
        has_active_booking = Booking.objects.filter(
            student=user,
            listing=listing,
            status='active'
        ).exists()
        if not has_active_booking:
            raise serializers.ValidationError(
                {'error': 'You can only request maintenance for listings where your booking is active.'}
            )

        # Save the maintenance request
        maintenance_request = serializer.save(
            tenant=user,
            property=listing.parent_property
        )
        
        # Determine if there's an assigned agent for this property
        if hasattr(maintenance_request, 'property') and maintenance_request.property:
            try:
                from agents.models import PropertyAgent
                agent_assignment = PropertyAgent.objects.get(
                    property=maintenance_request.property,
                    status='active',
                    can_coordinate_maintenance=True
                )
                maintenance_request.assigned_agent = agent_assignment.agent
                maintenance_request.save()
            except PropertyAgent.DoesNotExist:
                pass  # No agent assigned
        
        # Send notification to agent or landlord
        if NotificationService:
            try:
                NotificationService.notify_maintenance_reported(maintenance_request)
            except Exception as e:
                # Log error but don't fail the maintenance request creation
                pass

    @action(detail=True, methods=['post'])
    def update_status(self, request, pk=None):
        maintenance_request = self.get_object()
        if request.user.role not in ['landlord', 'admin', 'agent']:
            return Response(
                {'error': 'Not authorized to update maintenance status'},
                status=status.HTTP_403_FORBIDDEN
            )

        new_status = request.data.get('status')
        if new_status not in dict(MaintenanceRequest.STATUS_CHOICES):
            return Response(
                {'error': 'Invalid status'},
                status=status.HTTP_400_BAD_REQUEST
            )

        scheduled_at_raw = request.data.get('scheduled_at')
        if new_status == 'in_progress':
            if scheduled_at_raw:
                scheduled_at = parse_datetime(scheduled_at_raw)
                if not scheduled_at:
                    return Response(
                        {'error': 'Invalid scheduled_at datetime format.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                if timezone.is_naive(scheduled_at):
                    scheduled_at = timezone.make_aware(scheduled_at, timezone.get_current_timezone())
                maintenance_request.scheduled_at = scheduled_at
            elif maintenance_request.scheduled_at is None:
                return Response(
                    {'error': 'scheduled_at is required when starting work.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        if new_status == 'completed':
            maintenance_request.completed_date = timezone.now()

        maintenance_request.status = new_status
        maintenance_request.save()
        return Response(MaintenanceRequestSerializer(maintenance_request).data)

    @action(detail=True, methods=['post', 'patch'], url_path='agent-update')
    def agent_update(self, request, pk=None):
        """
        Agent updates maintenance ticket with inspection photos, urgency, service provider details, etc.
        """
        maintenance_request = self.get_object()
        user = request.user

        # Check if user is the assigned agent or has permission
        if user.role != 'agent' and user.role != 'landlord' and user.role != 'admin':
            return Response(
                {'error': 'Only agents, landlords, or admins can update maintenance tickets'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Update agent-specific fields
        if 'agent_inspection_photos' in request.data:
            maintenance_request.agent_inspection_photos = request.data['agent_inspection_photos']
        
        if 'agent_urgency_level' in request.data:
            urgency = request.data['agent_urgency_level']
            if urgency not in dict(MaintenanceRequest.AGENT_URGENCY_CHOICES):
                return Response(
                    {'error': 'Invalid urgency level'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            maintenance_request.agent_urgency_level = urgency
        
        if 'service_provider_name' in request.data:
            maintenance_request.service_provider_name = request.data['service_provider_name']
        
        if 'service_provider_contact' in request.data:
            maintenance_request.service_provider_contact = request.data['service_provider_contact']
        
        if 'estimated_cost' in request.data:
            maintenance_request.estimated_cost = request.data['estimated_cost']
        
        if 'final_cost' in request.data:
            maintenance_request.final_cost = request.data['final_cost']
        
        if 'agent_notes' in request.data:
            maintenance_request.agent_notes = request.data['agent_notes']
        
        if 'status' in request.data:
            new_status = request.data['status']
            if new_status not in dict(MaintenanceRequest.STATUS_CHOICES):
                return Response(
                    {'error': 'Invalid status'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            maintenance_request.status = new_status
            if new_status == 'completed':
                maintenance_request.completed_date = timezone.now()

        if 'scheduled_at' in request.data:
            scheduled_at_raw = request.data.get('scheduled_at')
            if scheduled_at_raw:
                scheduled_at = parse_datetime(scheduled_at_raw)
                if not scheduled_at:
                    return Response(
                        {'error': 'Invalid scheduled_at datetime format.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                if timezone.is_naive(scheduled_at):
                    scheduled_at = timezone.make_aware(scheduled_at, timezone.get_current_timezone())
                maintenance_request.scheduled_at = scheduled_at
            else:
                maintenance_request.scheduled_at = None

        maintenance_request.save()
        
        # Send notification to landlord about maintenance update
        if NotificationService:
            try:
                NotificationService.notify_maintenance_updated(maintenance_request)
            except Exception as e:
                # Log error but don't fail the update
                pass
        
        return Response(MaintenanceRequestSerializer(maintenance_request).data)

    @action(detail=True, methods=['post'], url_path='request-payment')
    def request_payment(self, request, pk=None):
        """
        Agent requests payment approval from landlord for maintenance work.
        """
        maintenance_request = self.get_object()
        user = request.user

        # Check if user is the assigned agent
        if user.role != 'agent' and user.role != 'admin':
            return Response(
                {'error': 'Only agents can request payment approval'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Ensure final cost is provided
        final_cost = request.data.get('final_cost')
        if not final_cost:
            return Response(
                {'error': 'Final cost is required to request payment'},
                status=status.HTTP_400_BAD_REQUEST
            )

        maintenance_request.final_cost = final_cost
        maintenance_request.status = 'completed'
        maintenance_request.completed_date = timezone.now()
        maintenance_request.save()

        # Send notification to landlord for payment approval
        if NotificationService:
            try:
                NotificationService.notify_maintenance_updated(maintenance_request)
            except Exception as e:
                # Log error but don't fail the request
                pass

        return Response(MaintenanceRequestSerializer(maintenance_request).data)

    @action(detail=True, methods=['post'], url_path='approve-payment')
    def approve_payment(self, request, pk=None):
        """
        Landlord approves payment for maintenance work.
        """
        maintenance_request = self.get_object()
        user = request.user

        # Check if user is the landlord
        if user.role != 'landlord' and user.role != 'admin':
            return Response(
                {'error': 'Only landlords can approve payment'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Check if user owns the property
        if user.role == 'landlord' and maintenance_request.listing.landlord != user:
            return Response(
                {'error': 'You can only approve payment for your own properties'},
                status=status.HTTP_403_FORBIDDEN
            )

        maintenance_request.landlord_payment_approved = True
        maintenance_request.save()

        # TODO: Process payment through existing payment system

        return Response(MaintenanceRequestSerializer(maintenance_request).data)


    @action(detail=False, methods=['get'])
    def statistics(self, request):
        if request.user.role not in ['landlord', 'admin']:
            return Response(
                {'error': 'Not authorized'},
                status=status.HTTP_403_FORBIDDEN
            )

        queryset = MaintenanceRequest.objects.filter(
            listing__landlord=request.user
        )
        completed_requests = queryset.filter(completed_date__isnull=False)
        avg_time = completed_requests.aggregate(
            avg_time=Avg('completed_date' - 'created_at')
        )['avg_time']

        return Response({
            'total_requests': queryset.count(),
            'pending_requests': queryset.filter(status='pending').count(),
            'in_progress': queryset.filter(status='in_progress').count(),
            'completed': queryset.filter(status='completed').count(),
            'avg_completion_time': avg_time,
            'by_priority': {
                priority: queryset.filter(priority=priority).count()
                for priority, _ in MaintenanceRequest.PRIORITY_CHOICES
            }
        })


class PropertyDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = PropertyDocumentSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrReadOnly]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['document_type']
    search_fields = ['title', 'description']
    ordering_fields = ['created_at', 'document_type']
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        queryset = None
        
        if user.role == 'admin':
            queryset = PropertyDocument.objects.all()
        elif user.role == 'landlord':
            queryset = PropertyDocument.objects.filter(listing__landlord=user)
        else:
            queryset = PropertyDocument.objects.filter(
                Q(listing__tenant=user) | Q(uploaded_by=user)
            )
        
        # Handle document_type filtering manually if needed
        document_type = self.request.query_params.get('document_type')
        if document_type and document_type != 'all':
            queryset = queryset.filter(document_type=document_type)
            
        return queryset

    def perform_create(self, serializer):
        serializer.save(uploaded_by=self.request.user)


def test_bookings(request):
    return JsonResponse({'message': 'Bookings endpoint is working!'})

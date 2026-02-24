from rest_framework import viewsets, permissions,status
from rest_framework.decorators import  action
from rest_framework.response import Response
from .models import User, Student, Landlord
from .serializers import UserSerializer, UserCreateSerializer, StudentSerializer, LandlordSerializer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken
from listings.models import Listing, Booking
from listings.serializers import ListingSerializer
from messaging.models import Message, Conversation
from payments.models import Payment
from django.db.models import Q, Count
from django.utils.timesince import timesince
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
from verification.models import Verification
import logging
User = get_user_model()


class StudentViewSet(viewsets.ModelViewSet):
	queryset = Student.objects.all()
	serializer_class = StudentSerializer
	permission_classes = [permissions.AllowAny]

class LandlordViewSet(viewsets.ModelViewSet):
	queryset = Landlord.objects.all()
	serializer_class = LandlordSerializer
	permission_classes = [permissions.AllowAny]

class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = User.objects.all()
        
        # Filter by role if specified
        role = self.request.query_params.get('role')
        if role:
            queryset = queryset.filter(role=role)
        
        # Search by name or email if specified
        search = self.request.query_params.get('search')
        if search:
            queryset = queryset.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(email__icontains=search)
            )
        
        return queryset.order_by('first_name', 'last_name')

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer

    @action(detail=False, methods=["post"], permission_classes=[permissions.AllowAny])
    def social_login(self, request):
        """
        Custom endpoint: /users/social_login/
        """
        email = request.data.get("email")
        first_name = request.data.get("first_name", "")
        last_name = request.data.get("last_name", "")
        provider = request.data.get("provider", "")
        role = request.data.get("role", "student")  

        if not email:
            return Response({"error": "Email is required"}, status=status.HTTP_400_BAD_REQUEST)

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "first_name": first_name,
                "last_name": last_name,
                "role": "student",  # All users are students by default
            }
        )

        if created:
            user.set_unusable_password()
            user.save()

        verification_status = (
            "approved" if getattr(user, "profile", None) and user.profile.verified else "pending"
        )

        # Generate JWT tokens for the user
        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)

        return Response({
            "id": user.id,
            "email": user.email,
            "role": user.role,
            "verification_status": verification_status,
            "provider": provider,
            "is_new": created,
            "access": access_token,
            "refresh": refresh_token,
        })

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated])
    def dashboard(self, request):
        """
        Get student dashboard data including profile, recommendations, and recent activity
        """
        if request.user.role != 'student' and not request.user.requested_role:
            return Response({"error": "Access denied. Student role or pending application required."}, status=status.HTTP_403_FORBIDDEN)

        # Ensure student profile exists
        if request.user.role == 'student' and not hasattr(request.user, 'student'):
            Student.objects.create(
                user=request.user,
                university='Not specified',
                student_id=''
            )

        # Get profile data
        profile_data = {
            "verificationStatus": "verified" if hasattr(request.user, 'student') and request.user.student.student_id else "pending",
            "activeBookings": Booking.objects.filter(student=request.user, status='active').count(),
            "savedListings": 0,
            "unreadMessages": Message.objects.filter(
                conversation__participants=request.user,
                is_read=False
            ).exclude(sender=request.user).count(),
        }

        # Get recommended listings (available listings, limit to 4)
        recommended_listings = Listing.objects.filter(
            status='available'
        ).select_related('landlord')[:4]

        recommended_data = []
        for listing in recommended_listings:
            serializer = ListingSerializer(listing, context={'request': request})
            listing_data = serializer.data
            recommended_data.append({
                "id": listing_data['id'],
                "title": listing_data['title'],
                "location": listing_data['address'],
                "price": float(listing_data['price']),
                "image": listing_data['image'] or '/placeholder.png'
            })

        # Get recent activity (bookings, messages, payments)
        recent_activity = []

        # Recent bookings
        recent_bookings = Booking.objects.filter(
            student=request.user
        ).select_related('listing').order_by('-created_at')[:3]

        for booking in recent_bookings:
            recent_activity.append({
                "icon": "📅",
                "title": f"Booking {'confirmed' if booking.status == 'approved' else booking.status}",
                "description": f"Your booking for {booking.listing.title} has been {booking.status}",
                "time": timesince(booking.created_at)
            })

        # Recent messages
        recent_messages = Message.objects.filter(
            conversation__participants=request.user
        ).exclude(sender=request.user).select_related('sender', 'conversation').order_by('-created_at')[:2]

        for message in recent_messages:
            recent_activity.append({
                "icon": "💬",
                "title": "New message",
                "description": f"Message from {message.sender.get_full_name() or message.sender.email}",
                "time": timesince(message.created_at)
            })

        # Recent payments
        recent_payments = Payment.objects.filter(
            payer=request.user,
            status='completed'
        ).order_by('-paid_at')[:2]

        for payment in recent_payments:
            recent_activity.append({
                "icon": "💰",
                "title": "Payment completed",
                "description": f"${payment.amount} paid for {payment.get_payment_type_display()}",
                "time": timesince(payment.paid_at) if payment.paid_at else "Recently"
            })

        # Sort recent activity by time (most recent first)
        recent_activity.sort(key=lambda x: x['time'])

        return Response({
            "profile": profile_data,
            "recommendedListings": recommended_data,
            "recentActivity": recent_activity[:5]  # Limit to 5 most recent
        })

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def set_password(self, request):
        """
        Allow social login users to set a password for email/password authentication
        Endpoint: POST /api/users/set_password/
        """
        user = request.user
        new_password = request.data.get("new_password")
        current_password = request.data.get("current_password")

        if not new_password:
            return Response(
                {"error": "New password is required"}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate password strength
        if len(new_password) < 8:
            return Response(
                {"error": "Password must be at least 8 characters long"}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        # If user has a usable password, require current password
        if user.has_usable_password():
            if not current_password:
                return Response(
                    {"error": "Current password is required to change password"}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
            if not user.check_password(current_password):
                return Response(
                    {"error": "Current password is incorrect"}, 
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Set the new password
        user.set_password(new_password)
        user.save()

        return Response({
            "message": "Password set successfully. You can now login with email and password.",
            "has_password": True
        })

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated])
    def check_password_status(self, request):
        """
        Check if user has a usable password
        Endpoint: GET /api/users/check_password_status/
        """
        user = request.user
        return Response({
            "has_usable_password": user.has_usable_password(),
            "email": user.email
        })

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def apply_for_role(self, request):
        """
        Apply for a role (landlord) with required documents
        Endpoint: POST /api/users/apply_for_role/
        """
        user = request.user
        requested_role = request.POST.get('requested_role')
        reason = request.POST.get('reason', '')
        experience = request.POST.get('experience', '')

        # TODO: Re-enable verification check once verification system is implemented
        # Check verification level before allowing role applications
        # if user.verification_level != 'verified':
        #     return Response(
        #         {"error": "You must be verified as a student before applying for landlord roles"},
        #         status=status.HTTP_400_BAD_REQUEST
        #     )

        if requested_role != 'landlord':
            return Response(
                {"error": "Invalid role. Must be 'landlord'"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if user already has this role or is applying
        if user.role == requested_role:
            return Response(
                {"error": f"You are already a {requested_role}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if user.requested_role:
            return Response(
                {"error": "You already have a pending application"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Get common fields
        national_id = request.POST.get('national_id', '').strip()

        if not national_id:
            return Response(
                {"error": "National ID is required for all applications"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate role-specific requirements
        if requested_role == 'landlord':
            proof_of_property = request.FILES.get('proof_of_property')

            if not proof_of_property:
                return Response(
                    {"error": "Proof of property ownership is required for landlord applications"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Validate file type and size
            allowed_types = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
            if proof_of_property.content_type not in allowed_types:
                return Response(
                    {"error": "Invalid file type. Only PDF, DOC, DOCX, JPG, PNG files are allowed"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if proof_of_property.size > 5 * 1024 * 1024:  # 5MB limit
                return Response(
                    {"error": "File size too large. Maximum 5MB allowed"},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Set requested role for application
        user.requested_role = requested_role
        user.save()

        # Create or update the role-specific model instance
        if requested_role == 'landlord':
            proof_of_property = request.FILES.get('proof_of_property')

            # Save the proof of property file
            file_name = f"landlord_applications/{user.id}_{proof_of_property.name}"
            file_path = default_storage.save(file_name, ContentFile(proof_of_property.read()))

            # Check if landlord profile already exists, update it instead of creating new
            landlord, created = Landlord.objects.get_or_create(
                user=user,
                defaults={
                    'national_id': national_id,
                    'proof_of_property': file_path
                }
            )

            # If it already existed, update the fields
            if not created:
                landlord.national_id = national_id
                landlord.proof_of_property = file_path
                landlord.save()

            # Create or update verification records for landlord docs
            def upsert_verification(user_obj, verification_type, document_path=None):
                verification, created = Verification.objects.get_or_create(
                    user=user_obj,
                    verification_type=verification_type,
                    defaults={'document': document_path}
                )
                if not created:
                    if document_path is not None:
                        verification.document = document_path
                    verification.status = 'pending'
                    verification.rejection_reason = ''
                    verification.approver = None
                    verification.reviewed_at = None
                    verification.save()

            # Track landlord document verifications
            upsert_verification(user, 'national_id', None)
            upsert_verification(user, 'property_proof', file_path)

        # Log the application submission
        logger = logging.getLogger('users')
        logger.info(f"User {user.email} (ID: {user.id}) submitted application for {requested_role} role")

        return Response({
            "message": f"Your application to become a {requested_role} has been submitted successfully",
            "status": "pending",
            "requested_role": requested_role
        })

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def update_role(self, request, pk=None):
        """
        Update user role (used by admins only)
        """
        if request.user.role != 'admin':
            return Response(
                {"error": "Permission denied. Admin access required."},
                status=status.HTTP_403_FORBIDDEN
            )

        user = self.get_object()
        new_role = request.data.get('role')

        if new_role not in dict(User.ROLE_CHOICES):
            return Response(
                {"error": "Invalid role"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # If approving a requested role, clear the requested_role field
        if user.requested_role and new_role == user.requested_role:
            user.requested_role = None

        # If changing to landlord, ensure landlord profile exists
        if new_role == 'landlord' and not hasattr(user, 'landlord'):
            Landlord.objects.create(user=user)

        old_role = user.role
        user.role = new_role
        user.save()

        return Response({
            "message": f"User role updated from {old_role} to {new_role}",
            "role": new_role
        })


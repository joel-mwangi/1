from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db.utils import OperationalError, ProgrammingError
from .models import Verification
from .serializers import VerificationSerializer
from users.permissions import IsStudent
from users.models import User
from profiles.models import Profile

class VerificationViewSet(viewsets.ModelViewSet):
	queryset = Verification.objects.all()
	serializer_class = VerificationSerializer
	permission_classes = [permissions.IsAuthenticated]
	REQUIRED_STUDENT_DOC_TYPES = ['student_id', 'enrollment_letter']
	STUDENT_DOC_TYPES = ['student_id', 'enrollment_letter', 'profile_photo']
	LANDLORD_DOC_TYPES = ['national_id', 'property_proof']

	def get_queryset(self):
		queryset = super().get_queryset()
		scope = self.request.query_params.get('scope')
		if scope not in ['student', 'landlord', 'all', None]:
			scope = 'student'
		if scope == 'student':
			queryset = queryset.filter(verification_type__in=self.STUDENT_DOC_TYPES)
		elif scope == 'landlord':
			queryset = queryset.filter(verification_type__in=self.LANDLORD_DOC_TYPES)
		elif scope == 'all':
			pass
		status_filter = self.request.query_params.get('status')
		if status_filter in ['pending', 'approved', 'rejected']:
			queryset = queryset.filter(status=status_filter)
		return queryset.order_by('-submitted_at')

	def perform_create(self, serializer):
		serializer.save(user = self.request.user)

	@action(detail=False, methods=['post'], permission_classes=[permissions.IsAuthenticated])
	def upload_student_documents(self, request):
		"""Allow students to upload verification documents"""
		if request.user.role != 'student':
			return Response({"error": "Only students can upload verification documents"}, status=status.HTTP_403_FORBIDDEN)

		files = request.FILES
		if not files:
			return Response({"error": "No files uploaded"}, status=status.HTTP_400_BAD_REQUEST)

		uploaded_verifications = []

		# Handle different document types
		document_types = {
			'student_id': 'Student ID',
			'enrollment_letter': 'Enrollment Letter',
			'profile_photo': 'Profile Photo'
		}

		for field_name, file in files.items():
			doc_type = document_types.get(field_name)
			if doc_type:
				verification = Verification.objects.create(
					user=request.user,
					verification_type=field_name,
					document=file,
					status='pending'
				)
				uploaded_verifications.append({
					'id': verification.id,
					'type': doc_type,
					'status': 'pending'
				})

		return Response({
			"message": f"Successfully uploaded {len(uploaded_verifications)} document(s)",
			"documents": uploaded_verifications
		})

	@action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
	def student_verifications(self, request):
		"""Get student's own verification documents"""
		if request.user.role != 'student':
			return Response({"error": "Only students can view their verifications"}, status=status.HTTP_403_FORBIDDEN)
		try:
			verifications = Verification.objects.filter(
				user=request.user,
				verification_type__in=['student_id', 'enrollment_letter', 'profile_photo']
			).order_by('-submitted_at')
		except (OperationalError, ProgrammingError):
			return Response(
				{"error": "Verification database is not initialized. Please run migrations."},
				status=status.HTTP_503_SERVICE_UNAVAILABLE
			)

		data = []
		for v in verifications:
			data.append({
				'id': v.id,
				'type': v.get_verification_type_display(),
				'status': v.status,
				'submitted_at': v.submitted_at.isoformat(),
				'reviewed_at': v.reviewed_at.isoformat() if v.reviewed_at else None,
				'rejection_reason': v.rejection_reason
			})

		return Response(data)

	@action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
	def pending_reviews(self, request):
		"""Get pending student verifications for admin review"""
		if request.user.role != 'admin':
			return Response({"error": "Only admins can review verifications"}, status=status.HTTP_403_FORBIDDEN)
		try:
			scope = request.query_params.get('scope', 'student')
			if scope == 'landlord':
				verification_types = self.LANDLORD_DOC_TYPES
			elif scope == 'all':
				verification_types = self.STUDENT_DOC_TYPES + self.LANDLORD_DOC_TYPES
			else:
				verification_types = self.STUDENT_DOC_TYPES

			verifications = Verification.objects.filter(
				verification_type__in=verification_types,
				status='pending'
			).select_related('user').order_by('submitted_at')
		except (OperationalError, ProgrammingError):
			return Response(
				{"error": "Verification database is not initialized. Please run migrations."},
				status=status.HTTP_503_SERVICE_UNAVAILABLE
			)

		data = []
		for v in verifications:
			data.append({
				'id': v.id,
				'student': {
					'id': v.user.id,
					'name': f"{v.user.first_name} {v.user.last_name}".strip() or v.user.email.split('@')[0],
					'email': v.user.email
				},
				'type': v.get_verification_type_display(),
				'document_url': request.build_absolute_uri(v.document.url) if v.document else None,
				'submitted_at': v.submitted_at.isoformat()
			})

		return Response(data)

	@action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
	def review_verification(self, request, pk=None):
		"""Allow admins to approve/reject student verifications"""
		if request.user.role != 'admin':
			return Response({"error": "Only admins can review verifications"}, status=status.HTTP_403_FORBIDDEN)

		verification = self.get_object()
		action = request.data.get('action')
		reason = request.data.get('reason', '')

		if action not in ['approve', 'reject']:
			return Response({"error": "Action must be 'approve' or 'reject'"}, status=status.HTTP_400_BAD_REQUEST)

		if action == 'approve':
			verification.status = 'approved'
			verification.approver = request.user
			verification.reviewed_at = timezone.now()

			# Update user verification level if this is a key document
			# Student verification approved - could add logging here if needed

		elif action == 'reject':
			verification.status = 'rejected'
			verification.approver = request.user
			verification.reviewed_at = timezone.now()
			verification.rejection_reason = reason

		verification.save()

		# Keep profile verification state in sync with required approved docs.
		approved_types = set(
			Verification.objects.filter(
				user=verification.user,
				verification_type__in=self.REQUIRED_STUDENT_DOC_TYPES,
				status='approved'
			).values_list('verification_type', flat=True)
		)
		is_verified = all(doc_type in approved_types for doc_type in self.REQUIRED_STUDENT_DOC_TYPES)
		profile, _ = Profile.objects.get_or_create(user=verification.user)
		if profile.verified != is_verified:
			profile.verified = is_verified
			profile.save(update_fields=['verified'])

		return Response({
			"message": f"Verification {action}d successfully",
			"status": verification.status
		})

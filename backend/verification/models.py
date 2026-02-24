from django.db import models
from django.conf import settings

class Verification(models.Model):
	VERIFICATION_TYPE_CHOICES = [
		("student_id", "Student ID"),
		("national_id", "National ID"),
		("property_proof", "Proof of Property"),
		("enrollment_letter", "Enrollment Letter"),
		("profile_photo", "Profile Photo"),
		("address", "Address Proof"),
	]
	STATUS_CHOICES = [
		("pending", "Pending"),
		("approved", "Approved"),
		("rejected", "Rejected"),
	]
	user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
	verification_type = models.CharField(max_length=30, choices=VERIFICATION_TYPE_CHOICES)
	document = models.FileField(upload_to="verifications/", null=True, blank=True)
	status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
	submitted_at = models.DateTimeField(auto_now_add=True)
	reviewed_at = models.DateTimeField(null=True, blank=True)
	approver = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_verifications")
	rejection_reason = models.TextField(blank=True)
	# ...existing code...

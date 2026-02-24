
from rest_framework import serializers
from .models import Verification

class VerificationSerializer(serializers.ModelSerializer):
    student = serializers.SerializerMethodField()
    document_url = serializers.SerializerMethodField()
    text_value = serializers.SerializerMethodField()

    class Meta:
        model = Verification
        fields = "__all__"
        read_only_fields = ["user", "status", "submitted_at", "reviewed_at", "approver", "rejection_reason"]

    def get_student(self, obj):
        user = getattr(obj, "user", None)
        if not user:
            return None
        return {
            "id": user.id,
            "name": f"{user.first_name} {user.last_name}".strip() or user.email.split("@")[0],
            "email": user.email,
        }

    def get_document_url(self, obj):
        if not obj.document:
            return None
        request = self.context.get("request") if hasattr(self, "context") else None
        if request:
            return request.build_absolute_uri(obj.document.url)
        return obj.document.url

    def get_text_value(self, obj):
        if obj.verification_type != "national_id":
            return None
        user = getattr(obj, "user", None)
        if not user or not hasattr(user, "landlord") or not user.landlord:
            return None
        return user.landlord.national_id

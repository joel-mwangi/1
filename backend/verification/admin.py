from django.contrib import admin
from .models import Verification


@admin.register(Verification)
class VerificationAdmin(admin.ModelAdmin):
    list_display = ['user', 'verification_type', 'status', 'submitted_at', 'approver', 'reviewed_at']
    list_filter = ['status', 'verification_type', 'submitted_at', 'reviewed_at']
    search_fields = ['user__email', 'user__first_name', 'user__last_name']
    readonly_fields = ['submitted_at', 'reviewed_at']
    date_hierarchy = 'submitted_at'

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user', 'approver')

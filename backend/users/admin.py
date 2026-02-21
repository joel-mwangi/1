from django.contrib import admin
from django.db import transaction
from django.contrib import messages
from .models import User, Student, Landlord, Agent

@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ('email', 'first_name', 'last_name', 'role', 'requested_role', 'is_active', 'date_joined')
    list_filter = ('role', 'requested_role', 'is_active', 'date_joined')
    search_fields = ('email', 'first_name', 'last_name')
    ordering = ('-date_joined',)
    actions = ['approve_landlord_applications', 'reject_role_applications']

    def delete_queryset(self, request, queryset):
        """
        Override delete_queryset to handle cascading deletes properly
        """
        for obj in queryset:
            self.delete_model(request, obj)

    def delete_model(self, request, obj):
        """
        Override delete_model to handle cascading deletes properly
        """
        with transaction.atomic():
            # Delete related profile first
            if hasattr(obj, 'student'):
                obj.student.delete()
            if hasattr(obj, 'landlord'):
                obj.landlord.delete()
            if hasattr(obj, 'agent'):
                obj.agent.delete()

            # Delete the user
            super().delete_model(request, obj)

    def approve_landlord_applications(self, request, queryset):
        """
        Admin action to approve selected users' landlord applications
        """
        approved_count = 0
        for user in queryset:
            if user.requested_role == 'landlord':
                # Update role to landlord
                user.role = 'landlord'
                user.requested_role = None
                user.save()

                # Ensure landlord profile exists
                if not hasattr(user, 'landlord'):
                    Landlord.objects.create(user=user, national_id='Not specified')

                approved_count += 1

        if approved_count > 0:
            self.message_user(
                request,
                f'Successfully approved {approved_count} landlord application(s).',
                messages.SUCCESS
            )
        else:
            self.message_user(
                request,
                'No pending landlord applications found in the selected users.',
                messages.WARNING
            )
    approve_landlord_applications.short_description = "Approve selected landlord applications"

    def reject_role_applications(self, request, queryset):
        """
        Admin action to reject selected users' role applications
        """
        rejected_count = 0
        for user in queryset:
            if user.requested_role in ['landlord']:
                user.requested_role = None
                user.save()
                rejected_count += 1

        if rejected_count > 0:
            self.message_user(
                request,
                f'Successfully rejected {rejected_count} role application(s).',
                messages.SUCCESS
            )
        else:
            self.message_user(
                request,
                'No pending role applications found in the selected users.',
                messages.WARNING
            )
    reject_role_applications.short_description = "Reject selected role applications"

@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ('user', 'university', 'student_id')
    search_fields = ('user__email', 'university', 'student_id')

@admin.register(Landlord)
class LandlordAdmin(admin.ModelAdmin):
    list_display = ('user', 'national_id')
    search_fields = ('user__email', 'national_id')

@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ('user', 'national_id', 'campus_region')
    search_fields = ('user__email', 'national_id', 'campus_region')

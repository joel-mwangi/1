from django.contrib import admin
from .models import Property, PropertyAgent, PropertyTour, AgentRecommendation, PropertyInspection, AgentCommission, AuditLog
from .notifications import AgentNotification

# Register your models here.

@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ['name', 'property_number', 'landlord', 'city', 'property_type', 'total_units', 'is_active', 'created_at']
    list_filter = ['property_type', 'is_active', 'city', 'region']
    search_fields = ['name', 'property_number', 'address', 'city', 'landlord__email']
    readonly_fields = ['id', 'created_at', 'updated_at']
    fieldsets = (
        ('Property Identification', {
            'fields': ('id', 'name', 'property_number', 'landlord')
        }),
        ('Location', {
            'fields': ('address', 'city', 'region')
        }),
        ('Property Details', {
            'fields': ('property_type', 'total_units', 'description')
        }),
        ('Management', {
            'fields': ('is_active',)
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(PropertyAgent)
class PropertyAgentAdmin(admin.ModelAdmin):
    list_display = ['agent', 'property', 'landlord', 'status', 'commission_rate', 'assigned_at', 'accepted_at']
    list_filter = ['status', 'can_manage_tours', 'can_review_applications', 'can_approve_applications', 'can_coordinate_maintenance', 'can_conduct_inspections']
    search_fields = ['agent__email', 'agent__first_name', 'agent__last_name', 'property__name', 'landlord__email']
    readonly_fields = ['id', 'assigned_at', 'accepted_at', 'deactivated_at']
    fieldsets = (
        ('Assignment Details', {
            'fields': ('id', 'landlord', 'agent', 'property', 'status')
        }),
        ('Commission', {
            'fields': ('commission_rate',)
        }),
        ('Permissions', {
            'fields': ('can_manage_tours', 'can_review_applications', 'can_approve_applications', 'can_coordinate_maintenance', 'can_conduct_inspections')
        }),
        ('Timestamps', {
            'fields': ('assigned_at', 'accepted_at', 'deactivated_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(PropertyTour)
class PropertyTourAdmin(admin.ModelAdmin):
    list_display = ['property', 'student', 'agent', 'status', 'scheduled_date', 'created_at']
    list_filter = ['status', 'student_interest_level']
    search_fields = ['property__name', 'student__email', 'student__first_name', 'student__last_name', 'agent__email']
    readonly_fields = ['id', 'created_at', 'completed_at']
    fieldsets = (
        ('Tour Details', {
            'fields': ('id', 'property', 'listing', 'student', 'agent', 'status')
        }),
        ('Scheduling', {
            'fields': ('requested_dates', 'scheduled_date')
        }),
        ('Tour Results', {
            'fields': ('tour_notes', 'student_interest_level', 'units_shown')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'completed_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(AgentRecommendation)
class AgentRecommendationAdmin(admin.ModelAdmin):
    list_display = ['booking', 'agent', 'property', 'recommendation', 'rating', 'is_final_decision', 'landlord_overridden', 'created_at']
    list_filter = ['recommendation', 'rating', 'is_final_decision', 'landlord_overridden']
    search_fields = ['agent__email', 'agent__first_name', 'agent__last_name', 'property__name', 'booking__student__email']
    readonly_fields = ['id', 'created_at', 'landlord_reviewed_at']
    fieldsets = (
        ('Recommendation Details', {
            'fields': ('id', 'booking', 'agent', 'property')
        }),
        ('Assessment', {
            'fields': ('rating', 'recommendation', 'notes')
        }),
        ('Decision Tracking', {
            'fields': ('is_final_decision', 'override_deadline', 'landlord_overridden')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'landlord_reviewed_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(PropertyInspection)
class PropertyInspectionAdmin(admin.ModelAdmin):
    list_display = ['property', 'inspection_type', 'inspection_scope', 'agent', 'status', 'scheduled_date', 'completed_date']
    list_filter = ['inspection_type', 'inspection_scope', 'status', 'landlord_reviewed']
    search_fields = ['property__name', 'agent__email', 'agent__first_name', 'agent__last_name', 'tenant__email']
    readonly_fields = ['id', 'created_at', 'completed_date']
    fieldsets = (
        ('Inspection Details', {
            'fields': ('id', 'property', 'listing', 'agent', 'tenant')
        }),
        ('Inspection Configuration', {
            'fields': ('inspection_type', 'inspection_scope', 'status')
        }),
        ('Scheduling', {
            'fields': ('scheduled_date', 'completed_date')
        }),
        ('Findings', {
            'fields': ('checklist_data', 'issues_found', 'photos', 'units_inspected')
        }),
        ('Landlord Review', {
            'fields': ('landlord_reviewed', 'landlord_notes')
        }),
        ('Timestamps', {
            'fields': ('created_at',),
            'classes': ('collapse',)
        }),
    )


@admin.register(AgentCommission)
class AgentCommissionAdmin(admin.ModelAdmin):
    list_display = ['agent', 'property', 'booking', 'amount', 'commission_rate', 'status', 'created_at', 'paid_at']
    list_filter = ['status', 'created_at', 'paid_at']
    search_fields = ['agent__email', 'agent__first_name', 'agent__last_name', 'property__name', 'booking__student__email']
    readonly_fields = ['id', 'created_at', 'paid_at']
    fieldsets = (
        ('Commission Details', {
            'fields': ('id', 'agent', 'booking', 'property_agent', 'property')
        }),
        ('Financial', {
            'fields': ('amount', 'commission_rate', 'status')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'paid_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(AgentNotification)
class AgentNotificationAdmin(admin.ModelAdmin):
    list_display = ['recipient', 'notification_type', 'title', 'is_read', 'created_at']
    list_filter = ['notification_type', 'is_read', 'created_at']
    search_fields = ['recipient__email', 'recipient__first_name', 'recipient__last_name', 'title', 'message']
    readonly_fields = ['id', 'created_at', 'read_at']
    fieldsets = (
        ('Notification Details', {
            'fields': ('id', 'recipient', 'notification_type', 'title', 'message')
        }),
        ('Related Objects', {
            'fields': ('property', 'property_agent', 'tour', 'recommendation', 'inspection', 'maintenance_request'),
            'classes': ('collapse',)
        }),
        ('Additional Data', {
            'fields': ('metadata', 'action_url'),
            'classes': ('collapse',)
        }),
        ('Status', {
            'fields': ('is_read', 'read_at')
        }),
        ('Timestamps', {
            'fields': ('created_at',),
            'classes': ('collapse',)
        }),
    )
    
    def mark_as_read(self, request, queryset):
        """Admin action to mark notifications as read"""
        count = 0
        for notification in queryset:
            if not notification.is_read:
                notification.mark_as_read()
                count += 1
        self.message_user(request, f'{count} notifications marked as read.')
    
    mark_as_read.short_description = "Mark selected notifications as read"
    actions = ['mark_as_read']


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ['user', 'action', 'property', 'timestamp', 'ip_address']
    list_filter = ['action', 'timestamp', 'property']
    search_fields = ['user__email', 'user__first_name', 'user__last_name', 'property__name', 'action', 'ip_address']
    readonly_fields = ['id', 'user', 'action', 'property', 'details', 'timestamp', 'ip_address', 'user_agent']
    date_hierarchy = 'timestamp'
    ordering = ['-timestamp']
    
    fieldsets = (
        ('Action Details', {
            'fields': ('id', 'user', 'action', 'property', 'timestamp')
        }),
        ('Request Information', {
            'fields': ('ip_address', 'user_agent'),
            'classes': ('collapse',)
        }),
        ('Additional Details', {
            'fields': ('details',),
            'classes': ('collapse',)
        }),
    )
    
    def has_add_permission(self, request):
        """Prevent manual creation of audit logs"""
        return False
    
    def has_change_permission(self, request, obj=None):
        """Prevent modification of audit logs"""
        return False
    
    def has_delete_permission(self, request, obj=None):
        """Prevent deletion of audit logs"""
        return False

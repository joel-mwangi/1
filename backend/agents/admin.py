from django.contrib import admin
from .models import Property, PropertyTour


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


@admin.register(PropertyTour)
class PropertyTourAdmin(admin.ModelAdmin):
    list_display = ['property', 'student', 'status', 'scheduled_date', 'created_at']
    list_filter = ['status', 'student_interest_level']
    search_fields = ['property__name', 'student__email', 'student__first_name', 'student__last_name']
    readonly_fields = ['id', 'created_at', 'completed_at']
    fieldsets = (
        ('Tour Details', {
            'fields': ('id', 'property', 'listing', 'student', 'status')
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

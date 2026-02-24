from django.db import models
from django.conf import settings
import uuid

# Properties are landlord-owned. Agent delegation has been removed.

class Property(models.Model):
    """Represents a building or complex containing multiple units"""

    PROPERTY_TYPE_CHOICES = [
        ('apartment_complex', 'Apartment Complex'),
        ('hostel', 'Hostel'),
        ('residential_building', 'Residential Building'),
        ('student_housing', 'Student Housing'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='properties'
    )

    # Property identification
    name = models.CharField(max_length=200, help_text="e.g., 'Sunset Apartments'")
    property_number = models.CharField(
        max_length=50,
        unique=True,
        help_text="e.g., 'PROP-001'"
    )

    # Location
    address = models.CharField(max_length=500)
    city = models.CharField(max_length=100)
    region = models.CharField(max_length=100)

    # Property details
    property_type = models.CharField(
        max_length=50,
        choices=PROPERTY_TYPE_CHOICES,
        default='apartment_complex'
    )
    total_units = models.IntegerField(
        help_text="Total number of units in this property"
    )
    description = models.TextField(blank=True)
    images = models.JSONField(default=list, blank=True)

    # Management
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Property"
        verbose_name_plural = "Properties"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.property_number})"


class PropertyTour(models.Model):
    """Represents a property tour request and scheduling (landlord-managed)"""

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('scheduled', 'Scheduled'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    INTEREST_LEVEL_CHOICES = [
        (1, 'Low'),
        (2, 'Medium'),
        (3, 'High'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='tours',
        help_text="Tour is for this property (building/complex)"
    )
    listing = models.ForeignKey(
        'listings.Listing',
        on_delete=models.CASCADE,
        related_name='tours',
        null=True,
        blank=True,
        help_text="Specific unit of interest (optional)"
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='tour_requests'
    )

    # Scheduling
    requested_dates = models.JSONField(
        help_text="List of preferred datetime strings from student"
    )
    scheduled_date = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Confirmed tour date and time"
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='pending'
    )

    # Tour details (filled after completion)
    tour_notes = models.TextField(
        blank=True,
        help_text="Notes about the tour"
    )
    student_interest_level = models.IntegerField(
        null=True,
        blank=True,
        choices=INTEREST_LEVEL_CHOICES,
        help_text="Assessment of student interest"
    )
    units_shown = models.JSONField(
        default=list,
        blank=True,
        help_text="List of unit IDs shown during tour"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Property Tour"
        verbose_name_plural = "Property Tours"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['student', 'status']),
            models.Index(fields=['scheduled_date']),
            models.Index(fields=['property', 'status']),
        ]

    def __str__(self):
        return f"Tour for {self.property.name} - {self.student.get_full_name()} ({self.status})"

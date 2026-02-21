from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()


class Listing(models.Model):
    LISTING_STATUS_CHOICES = [
        ('available', 'Available'),
        ('booked', 'Booked'),
        ('maintenance', 'Under Maintenance'),
        ('inactive', 'Inactive'),
    ]

    # Property/Unit structure - links to parent property (building/complex)
    parent_property = models.ForeignKey('agents.Property', on_delete=models.CASCADE, related_name='units', null=True, blank=True)
    unit_number = models.CharField(max_length=50, blank=True)  # e.g., "A-101", "Room 205", "Unit 3B"
    UNIT_TYPE_CHOICES = [
        ('studio', 'Studio'),
        ('apartment_1br', '1BR Apartment'),
        ('apartment_2br', '2BR Apartment'),
        ('apartment_3br_plus', '3BR+ Apartment'),
        ('private_room', 'Private Room'),
        ('shared_room', 'Shared Room'),
        ('ensuite_room', 'Ensuite Room'),
        ('duplex', 'Duplex'),
        ('townhouse_unit', 'Townhouse Unit'),
    ]
    
    description = models.TextField()
    address = models.CharField(max_length=300)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    bedrooms = models.IntegerField(default=1)
    bathrooms = models.DecimalField(max_digits=3, decimal_places=1, default=1.0)
    square_feet = models.IntegerField(null=True, blank=True)
    property_type = models.CharField(max_length=50, choices=[
        ('apartment', 'Apartment'),
        ('house', 'House'),
        ('studio', 'Studio'),
        ('room', 'Room'),
        ('duplex', 'Duplex'),
    ])
    unit_type = models.CharField(max_length=50, choices=UNIT_TYPE_CHOICES, default='studio')
    amenities = models.JSONField(default=list, blank=True)
    images = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=20, choices=LISTING_STATUS_CHOICES, default='available')
    available_from = models.DateField(null=True, blank=True)
    lease_term = models.CharField(max_length=50, choices=[
        ('month-to-month', 'Month to Month'),
        ('6-months', '6 Months'),
        ('12-months', '12 Months'),
        ('24-months', '24 Months'),
    ], default='month-to-month')
    verified = models.BooleanField(default=False)
    featured = models.BooleanField(default=False)
    landlord = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='listings')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def display_title(self):
        unit_type_label = self.get_unit_type_display() if self.unit_type else 'Unit'
        property_name = getattr(self.parent_property, 'name', '') if self.parent_property else ''
        unit_number = (self.unit_number or '').strip()
        if property_name and unit_number:
            return f"{property_name} {unit_number} - {unit_type_label}"
        if property_name:
            return f"{property_name} - {unit_type_label}"
        if unit_number:
            return f"{unit_number} - {unit_type_label}"
        return unit_type_label

    @property
    def title(self):
        # Backward-compatible alias for API/UI consumers after dropping db column.
        return self.display_title

    def __str__(self):
        return self.display_title
    
    @property
    def is_student_housing(self):
        """Check if this is student housing."""
        parent_name_lower = self.parent_property.name.lower() if self.parent_property and self.parent_property.name else ''
        desc_lower = self.description.lower() if self.description else ''
        return 'student' in parent_name_lower or 'university' in desc_lower
    
   
    @property
    def price_per_night(self):
        """Alias for price field for compatibility."""
        return self.price
    
    @property
    def location(self):
        """Alias for address field for compatibility."""
        return self.address

    def get_initial_rent_months(self):
        """
        Number of rent months to charge in the initial payment.
        Month-to-month follows existing flow (1 month upfront).
        """
        mapping = {
            '6-months': 6,
            '12-months': 12,
            '24-months': 24,
        }
        return mapping.get(self.lease_term, 1)

    class Meta:
        ordering = ['-created_at']


class Booking(models.Model):
    BOOKING_STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('active', 'Active'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
        ('rejected', 'Rejected'),
    ]
    END_REQUEST_STATUS_CHOICES = [
        ('none', 'None'),
        ('requested', 'Requested'),
        ('approved', 'Approved'),
        ('declined', 'Declined'),
    ]

    student = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='bookings')
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name='bookings')
    move_in_at = models.DateTimeField(null=True, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    notice_submitted_at = models.DateTimeField(null=True, blank=True)
    move_out_date = models.DateField(null=True, blank=True)
    end_request_status = models.CharField(max_length=20, choices=END_REQUEST_STATUS_CHOICES, default='none')
    monthly_rent = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    security_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=BOOKING_STATUS_CHOICES, default='pending')
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.student.get_full_name()} - {self.listing.title}"

    class Meta:
        ordering = ['-created_at']
        # Prevent duplicate active bookings for same student/property
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'listing'],
                condition=models.Q(status__in=['pending', 'approved', 'active']),
                name='unique_active_booking_per_student_listing'
            )
        ]


class MaintenanceRequest(models.Model):
    PRIORITY_CHOICES = [
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('urgent', 'Urgent'),
    ]

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    AGENT_URGENCY_CHOICES = [
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('emergency', 'Emergency'),
    ]

    title = models.CharField(max_length=200)
    description = models.TextField()
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default='medium')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    tenant = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='maintenance_requests')
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name='maintenance_requests')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    scheduled_at = models.DateTimeField(null=True, blank=True)
    completed_date = models.DateTimeField(null=True, blank=True)

    # Agent coordination fields
    property = models.ForeignKey('agents.Property', on_delete=models.SET_NULL, null=True, blank=True, related_name='maintenance_requests')
    assigned_agent = models.ForeignKey('users.User', on_delete=models.SET_NULL, null=True, blank=True, related_name='maintenance_tickets')
    agent_inspection_photos = models.JSONField(default=list, blank=True)
    agent_urgency_level = models.CharField(max_length=20, choices=AGENT_URGENCY_CHOICES, null=True, blank=True)
    service_provider_name = models.CharField(max_length=255, blank=True)
    service_provider_contact = models.CharField(max_length=50, blank=True)
    estimated_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    final_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    agent_notes = models.TextField(blank=True)
    landlord_payment_approved = models.BooleanField(default=False)

    def __str__(self):
        return self.title

    class Meta:
        ordering = ['-created_at']


class PropertyDocument(models.Model):
    DOCUMENT_TYPES = [
        ('lease', 'Lease Agreement'),
        ('inspection', 'Inspection Report'),
        ('permit', 'Permit'),
        ('warranty', 'Warranty'),
        ('other', 'Other'),
    ]

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    document_type = models.CharField(max_length=20, choices=DOCUMENT_TYPES, default='other')
    file = models.FileField(upload_to='property_documents/')
    uploaded_by = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='uploaded_documents')
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name='documents')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    class Meta:
        ordering = ['-created_at']


class Review(models.Model):
    RATING_CHOICES = [
        (1, '1 Star'),
        (2, '2 Stars'),
        (3, '3 Stars'),
        (4, '4 Stars'),
        (5, '5 Stars'),
    ]

    user = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='reviews')
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name='reviews')
    rating = models.IntegerField(choices=RATING_CHOICES)
    comment = models.TextField(blank=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.get_full_name()} - {self.listing.title} ({self.rating} stars)"

    class Meta:
        ordering = ['-created_at']

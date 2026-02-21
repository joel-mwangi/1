from django.db import models
from django.conf import settings
import uuid

# Create your models here.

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


class PropertyAgent(models.Model):
    """Represents the assignment of an agent to a property (building/complex) with permissions"""
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('active', 'Active'),
        ('declined', 'Declined'),
        ('removed', 'Removed'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='agent_assignments'
    )
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='property_assignments'
    )
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='assigned_agents'
    )
    
    # Commission
    commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Commission rate as percentage (0-100)"
    )
    
    # Status tracking
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='pending'
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    deactivated_at = models.DateTimeField(null=True, blank=True)
    
    # Permissions - apply to all units in the property
    can_manage_tours = models.BooleanField(default=True)
    can_review_applications = models.BooleanField(default=True)
    can_approve_applications = models.BooleanField(
        default=False,
        help_text="Full delegation - agent can approve applications with override period"
    )
    can_coordinate_maintenance = models.BooleanField(default=True)
    can_conduct_inspections = models.BooleanField(default=True)
    
    class Meta:
        verbose_name = "Property Agent"
        verbose_name_plural = "Property Agents"
        ordering = ['-assigned_at']
        constraints = [
            models.UniqueConstraint(
                fields=['property'],
                condition=models.Q(status='active'),
                name='unique_active_agent_per_property'
            )
        ]
        indexes = [
            models.Index(fields=['agent', 'status']),
            models.Index(fields=['property', 'status']),
        ]
    
    def __str__(self):
        return f"{self.agent.get_full_name()} assigned to {self.property.name} ({self.status})"


class PropertyTour(models.Model):
    """Represents a property tour request and scheduling"""
    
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
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='scheduled_tours',
        null=True,
        blank=True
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
        help_text="Agent's notes about the tour"
    )
    student_interest_level = models.IntegerField(
        null=True,
        blank=True,
        choices=INTEREST_LEVEL_CHOICES,
        help_text="Agent's assessment of student interest"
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
            models.Index(fields=['agent', 'status']),
            models.Index(fields=['student', 'status']),
            models.Index(fields=['scheduled_date']),
            models.Index(fields=['property', 'status']),
        ]
    
    def __str__(self):
        return f"Tour for {self.property.name} - {self.student.get_full_name()} ({self.status})"


class AgentRecommendation(models.Model):
    """Agent's assessment and recommendation for a student application"""
    
    RECOMMENDATION_CHOICES = [
        ('approve', 'Approve'),
        ('reject', 'Reject'),
    ]
    
    RATING_CHOICES = [
        (1, '1'),
        (2, '2'),
        (3, '3'),
        (4, '4'),
        (5, '5'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.OneToOneField(
        'listings.Booking',
        on_delete=models.CASCADE,
        related_name='agent_recommendation',
        help_text="The booking/application being reviewed"
    )
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='recommendations',
        help_text="Agent who made the recommendation"
    )
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='recommendations',
        help_text="Property context for the recommendation"
    )
    
    # Recommendation details
    rating = models.IntegerField(
        choices=RATING_CHOICES,
        help_text="Agent's rating of the applicant (1-5)"
    )
    recommendation = models.CharField(
        max_length=20,
        choices=RECOMMENDATION_CHOICES,
        help_text="Agent's recommendation: approve or reject"
    )
    notes = models.TextField(
        help_text="Detailed notes explaining the recommendation"
    )
    
    # Decision tracking
    is_final_decision = models.BooleanField(
        default=False,
        help_text="True if agent has full delegation and this is a final decision"
    )
    override_deadline = models.DateTimeField(
        null=True,
        blank=True,
        help_text="24 hours from creation if agent has full delegation"
    )
    landlord_overridden = models.BooleanField(
        default=False,
        help_text="True if landlord overrode the agent's decision"
    )
    
    created_at = models.DateTimeField(auto_now_add=True)
    landlord_reviewed_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        verbose_name = "Agent Recommendation"
        verbose_name_plural = "Agent Recommendations"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['booking']),
            models.Index(fields=['agent']),
            models.Index(fields=['override_deadline']),
            models.Index(fields=['property']),
        ]
    
    def __str__(self):
        return f"{self.agent.get_full_name()} recommends {self.recommendation} for {self.booking}"


class PropertyInspection(models.Model):
    """Property inspection conducted by an agent"""
    
    INSPECTION_TYPE_CHOICES = [
        ('move_in', 'Move-In'),
        ('routine', 'Routine'),
        ('move_out', 'Move-Out'),
        ('maintenance', 'Maintenance'),
        ('property_wide', 'Property-Wide'),
    ]
    
    INSPECTION_SCOPE_CHOICES = [
        ('single_unit', 'Single Unit'),
        ('multiple_units', 'Multiple Units'),
        ('common_areas', 'Common Areas'),
        ('entire_property', 'Entire Property'),
    ]
    
    STATUS_CHOICES = [
        ('scheduled', 'Scheduled'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='inspections',
        help_text="Property being inspected"
    )
    listing = models.ForeignKey(
        'listings.Listing',
        on_delete=models.CASCADE,
        related_name='inspections',
        null=True,
        blank=True,
        help_text="Specific unit being inspected (if applicable)"
    )
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='inspections',
        help_text="Agent conducting the inspection"
    )
    tenant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='property_inspections',
        null=True,
        blank=True,
        help_text="Tenant of the unit being inspected (if applicable)"
    )
    
    # Inspection details
    inspection_type = models.CharField(
        max_length=20,
        choices=INSPECTION_TYPE_CHOICES,
        help_text="Type of inspection being conducted"
    )
    inspection_scope = models.CharField(
        max_length=20,
        choices=INSPECTION_SCOPE_CHOICES,
        help_text="Scope of the inspection"
    )
    scheduled_date = models.DateTimeField(
        help_text="Scheduled date and time for the inspection"
    )
    completed_date = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Date and time when inspection was completed"
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='scheduled'
    )
    
    # Checklist and findings
    checklist_data = models.JSONField(
        default=dict,
        blank=True,
        help_text="Structured checklist with pass/fail/needs_attention for each item"
    )
    issues_found = models.TextField(
        blank=True,
        help_text="Detailed description of issues found during inspection"
    )
    photos = models.JSONField(
        default=list,
        blank=True,
        help_text="List of photo URLs from the inspection"
    )
    units_inspected = models.JSONField(
        default=list,
        blank=True,
        help_text="List of unit IDs inspected (for multi-unit inspections)"
    )
    
    # Landlord review
    landlord_reviewed = models.BooleanField(
        default=False,
        help_text="Whether landlord has reviewed the inspection report"
    )
    landlord_notes = models.TextField(
        blank=True,
        help_text="Landlord's notes on the inspection report"
    )
    
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        verbose_name = "Property Inspection"
        verbose_name_plural = "Property Inspections"
        ordering = ['-scheduled_date']
        indexes = [
            models.Index(fields=['agent', 'status']),
            models.Index(fields=['scheduled_date']),
            models.Index(fields=['property', 'status']),
        ]
    
    def __str__(self):
        return f"{self.get_inspection_type_display()} inspection for {self.property.name} on {self.scheduled_date.strftime('%Y-%m-%d')}"


class AgentCommission(models.Model):
    """Tracks commission earned by agents on successful bookings"""
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('paid', 'Paid'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='commissions',
        help_text="Agent who earned this commission"
    )
    booking = models.ForeignKey(
        'listings.Booking',
        on_delete=models.CASCADE,
        related_name='agent_commission',
        help_text="The booking that generated this commission"
    )
    property_agent = models.ForeignKey(
        PropertyAgent,
        on_delete=models.CASCADE,
        related_name='commissions',
        help_text="The property agent assignment at the time of booking"
    )
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='commissions',
        help_text="Property context for the commission"
    )
    
    # Commission details
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        help_text="Commission amount in currency"
    )
    commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Commission rate as percentage (0-100) at time of booking"
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='pending',
        help_text="Payment status of the commission"
    )
    
    created_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Date and time when commission was paid"
    )
    
    class Meta:
        verbose_name = "Agent Commission"
        verbose_name_plural = "Agent Commissions"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['agent', 'status']),
            models.Index(fields=['booking']),
            models.Index(fields=['property']),
        ]
    
    def __str__(self):
        return f"Commission for {self.agent.get_full_name()} - {self.property.name} ({self.amount})"


class AuditLog(models.Model):
    """Audit log for tracking all agent actions and system events"""
    
    ACTION_CHOICES = [
        # Agent assignment actions
        ('agent_assigned', 'Agent Assigned'),
        ('agent_accepted', 'Agent Accepted Assignment'),
        ('agent_declined', 'Agent Declined Assignment'),
        ('agent_removed', 'Agent Removed'),
        ('permissions_updated', 'Agent Permissions Updated'),
        
        # Tour management actions
        ('tour_requested', 'Tour Requested'),
        ('tour_accepted', 'Tour Accepted'),
        ('tour_declined', 'Tour Declined'),
        ('tour_scheduled', 'Tour Scheduled'),
        ('tour_completed', 'Tour Completed'),
        ('tour_cancelled', 'Tour Cancelled'),
        
        # Application review actions
        ('application_reviewed', 'Application Reviewed'),
        ('recommendation_submitted', 'Recommendation Submitted'),
        ('application_approved', 'Application Approved by Agent'),
        ('application_rejected', 'Application Rejected by Agent'),
        ('decision_overridden', 'Decision Overridden by Landlord'),
        
        # Maintenance coordination actions
        ('maintenance_assigned', 'Maintenance Assigned to Agent'),
        ('maintenance_updated', 'Maintenance Updated by Agent'),
        ('maintenance_photos_uploaded', 'Maintenance Photos Uploaded'),
        ('maintenance_urgency_set', 'Maintenance Urgency Set'),
        ('service_provider_assigned', 'Service Provider Assigned'),
        ('maintenance_completed', 'Maintenance Completed'),
        ('payment_requested', 'Payment Requested'),
        ('payment_approved', 'Payment Approved'),
        
        # Inspection actions
        ('inspection_scheduled', 'Inspection Scheduled'),
        ('inspection_started', 'Inspection Started'),
        ('inspection_completed', 'Inspection Completed'),
        ('inspection_reviewed', 'Inspection Reviewed by Landlord'),
        
        # Data access actions
        ('property_data_accessed', 'Property Data Accessed'),
        ('student_documents_accessed', 'Student Documents Accessed'),
        ('application_data_accessed', 'Application Data Accessed'),
        
        # System actions
        ('override_period_started', 'Override Period Started'),
        ('override_period_expired', 'Override Period Expired'),
        ('commission_calculated', 'Commission Calculated'),
        ('commission_paid', 'Commission Paid'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    
    # Who performed the action
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='audit_logs',
        help_text="User who performed the action"
    )
    
    # What action was performed
    action = models.CharField(
        max_length=50,
        choices=ACTION_CHOICES,
        help_text="Type of action performed"
    )
    
    # Where the action was performed (property context)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name='audit_logs',
        null=True,
        blank=True,
        help_text="Property context for the action"
    )
    
    # Additional details about the action
    details = models.JSONField(
        default=dict,
        blank=True,
        help_text="Additional details about the action (object IDs, changes made, etc.)"
    )
    
    # When the action was performed
    timestamp = models.DateTimeField(
        auto_now_add=True,
        help_text="When the action was performed"
    )
    
    # IP address for security tracking
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        help_text="IP address from which the action was performed"
    )
    
    # User agent for additional context
    user_agent = models.TextField(
        blank=True,
        help_text="User agent string from the request"
    )
    
    class Meta:
        verbose_name = "Audit Log"
        verbose_name_plural = "Audit Logs"
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['user', 'timestamp']),
            models.Index(fields=['property', 'timestamp']),
            models.Index(fields=['action', 'timestamp']),
            models.Index(fields=['timestamp']),
        ]
    
    def __str__(self):
        property_name = f" on {self.property.name}" if self.property else ""
        return f"{self.user.get_full_name()} - {self.get_action_display()}{property_name} at {self.timestamp}"

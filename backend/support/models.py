from django.db import models
from django.contrib.auth import get_user_model
from django.utils import timezone

User = get_user_model()

class SupportCategory(models.Model):
    """Categories for support tickets"""
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "Support Categories"
        ordering = ['name']

    def __str__(self):
        return self.name

class SupportTicket(models.Model):
    PRIORITY_CHOICES = [
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('urgent', 'Urgent'),
    ]

    STATUS_CHOICES = [
        ('open', 'Open'),
        ('in_progress', 'In Progress'),
        ('waiting_user', 'Waiting for User'),
        ('resolved', 'Resolved'),
        ('closed', 'Closed'),
    ]

    TICKET_TYPES = [
        ('technical', 'Technical Issue'),
        ('payment', 'Payment Issue'),
        ('account', 'Account Issue'),
        ('booking', 'Booking Issue'),
        ('verification', 'Verification Issue'),
        ('dispute', 'Dispute'),
        ('feature_request', 'Feature Request'),
        ('other', 'Other'),
    ]

    # Basic ticket information
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='support_tickets')
    title = models.CharField(max_length=200)
    description = models.TextField()
    ticket_type = models.CharField(max_length=20, choices=TICKET_TYPES, default='other')
    category = models.ForeignKey(SupportCategory, on_delete=models.SET_NULL, null=True, blank=True)
    
    # Priority and status
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default='medium')
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='open')
    
    # Assignment and tracking
    assigned_to = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='assigned_support_tickets',
        limit_choices_to={'role__in': ['admin']}
    )
    
    # Related objects (for context)
    related_listing = models.ForeignKey(
        'listings.Listing', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        help_text="Related listing if applicable"
    )
    related_booking = models.ForeignKey(
        'listings.Booking', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        help_text="Related booking if applicable"
    )
    related_payment = models.ForeignKey(
        'payments.Payment', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        help_text="Related payment if applicable"
    )
    
    # Metadata
    tags = models.JSONField(default=list, blank=True, help_text="Tags for categorization")
    internal_notes = models.TextField(blank=True, help_text="Internal notes for staff")
    resolution_notes = models.TextField(blank=True, help_text="Resolution summary")
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    first_response_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    
    # SLA tracking
    due_date = models.DateTimeField(null=True, blank=True)
    is_overdue = models.BooleanField(default=False)
    
    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'priority']),
            models.Index(fields=['assigned_to', 'status']),
            models.Index(fields=['user', 'status']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f"#{self.id} - {self.title} - {self.user.email}"

    def save(self, *args, **kwargs):
        # Set resolved_at when status changes to resolved
        if self.status == 'resolved' and not self.resolved_at:
            self.resolved_at = timezone.now()
        
        # Set closed_at when status changes to closed
        if self.status == 'closed' and not self.closed_at:
            self.closed_at = timezone.now()
            
        # Calculate SLA due date based on priority
        if not self.due_date and self.created_at:
            hours_to_add = {
                'urgent': 4,
                'high': 24,
                'medium': 72,
                'low': 168  # 1 week
            }
            self.due_date = self.created_at + timezone.timedelta(
                hours=hours_to_add.get(self.priority, 72)
            )
        
        # Check if overdue
        if self.due_date and timezone.now() > self.due_date and self.status not in ['resolved', 'closed']:
            self.is_overdue = True
        
        super().save(*args, **kwargs)

    @property
    def response_time(self):
        """Time to first response"""
        if self.first_response_at:
            return self.first_response_at - self.created_at
        return None

    @property
    def resolution_time(self):
        """Time to resolution"""
        if self.resolved_at:
            return self.resolved_at - self.created_at
        return None

    @property
    def is_sla_breached(self):
        """Check if SLA is breached"""
        return self.is_overdue

class SupportMessage(models.Model):
    MESSAGE_TYPES = [
        ('user_message', 'User Message'),
        ('staff_response', 'Staff Response'),
        ('system_note', 'System Note'),
        ('internal_note', 'Internal Note'),
    ]

    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(User, on_delete=models.CASCADE)
    message_type = models.CharField(max_length=20, choices=MESSAGE_TYPES, default='user_message')
    content = models.TextField()
    
    # Attachments
    attachment = models.FileField(upload_to='support_attachments/', null=True, blank=True)
    
    # Metadata
    is_internal = models.BooleanField(default=False, help_text="Internal messages not visible to users")
    is_read = models.BooleanField(default=False)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"Ticket #{self.ticket.id} - {self.sender.email}: {self.content[:50]}"

    def save(self, *args, **kwargs):
        # Set first_response_at on ticket if this is first staff response
        if (self.message_type == 'staff_response' and 
            not self.ticket.first_response_at and 
            self.sender.role in ['admin']):
            self.ticket.first_response_at = timezone.now()
            self.ticket.save()
        
        super().save(*args, **kwargs)

class SupportTicketHistory(models.Model):
    """Track changes to support tickets"""
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='history')
    changed_by = models.ForeignKey(User, on_delete=models.CASCADE)
    field_name = models.CharField(max_length=50)
    old_value = models.TextField(blank=True)
    new_value = models.TextField(blank=True)
    change_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Ticket #{self.ticket.id} - {self.field_name} changed by {self.changed_by.email}"

class SupportKnowledgeBase(models.Model):
    """Knowledge base articles for common issues"""
    title = models.CharField(max_length=200)
    content = models.TextField()
    category = models.ForeignKey(SupportCategory, on_delete=models.CASCADE)
    tags = models.JSONField(default=list, blank=True)
    
    # SEO and search
    slug = models.SlugField(unique=True)
    meta_description = models.CharField(max_length=160, blank=True)
    
    # Status
    is_published = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    
    # Analytics
    view_count = models.PositiveIntegerField(default=0)
    helpful_votes = models.PositiveIntegerField(default=0)
    unhelpful_votes = models.PositiveIntegerField(default=0)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title

    @property
    def helpfulness_ratio(self):
        total_votes = self.helpful_votes + self.unhelpful_votes
        if total_votes == 0:
            return 0
        return (self.helpful_votes / total_votes) * 100

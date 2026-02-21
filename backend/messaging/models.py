from django.db import models
from django.conf import settings
from listings.models import Listing

class Conversation(models.Model):
    CONVERSATION_TYPES = [
        ('property_inquiry', 'Property Inquiry'),
        ('booking_related', 'Booking Related'),
        ('maintenance', 'Maintenance'),
        ('general', 'General'),
    ]
    
    participants = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='conversations')
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, null=True, blank=True)
    conversation_type = models.CharField(max_length=20, choices=CONVERSATION_TYPES, default='general')
    is_flagged = models.BooleanField(default=False)
    flagged_reason = models.TextField(blank=True, null=True)
    flagged_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='flagged_conversations')
    is_archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        participants_names = [user.get_full_name() or user.email for user in self.participants.all()]
        return f"Conversation between {', '.join(participants_names)}"

    @property
    def unread_count_for_user(self, user):
        return self.messages.filter(is_read=False).exclude(sender=user).count()

    @property
    def last_message(self):
        return self.messages.order_by('-created_at').first()

class Message(models.Model):
    MESSAGE_TYPES = [
        ('text', 'Text'),
        ('system', 'System'),
        ('attachment', 'Attachment'),
    ]
    
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    content = models.TextField()
    message_type = models.CharField(max_length=20, choices=MESSAGE_TYPES, default='text')
    attachment = models.FileField(upload_to='message_attachments/', null=True, blank=True)
    is_read = models.BooleanField(default=False)
    read_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='read_messages', blank=True)
    is_flagged = models.BooleanField(default=False)
    flagged_reason = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"Message from {self.sender.get_full_name() or self.sender.email}: {self.content[:50]}"

    def mark_as_read_by(self, user):
        """Mark message as read by specific user"""
        self.read_by.add(user)
        if not self.read_by.filter(id__in=self.conversation.participants.all()).exists():
            self.is_read = True
            self.save()

class ConversationParticipant(models.Model):
    """Track participant-specific conversation settings"""
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    is_muted = models.BooleanField(default=False)
    last_read_at = models.DateTimeField(auto_now_add=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['conversation', 'user']

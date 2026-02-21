from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import (
    SupportTicket, 
    SupportMessage, 
    SupportCategory, 
    SupportTicketHistory,
    SupportKnowledgeBase
)

User = get_user_model()

class SupportCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportCategory
        fields = ['id', 'name', 'description', 'is_active']

class SupportMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.get_full_name', read_only=True)
    sender_email = serializers.CharField(source='sender.email', read_only=True)
    sender_role = serializers.CharField(source='sender.role', read_only=True)
    is_own_message = serializers.SerializerMethodField()

    class Meta:
        model = SupportMessage
        fields = [
            'id', 'message_type', 'content', 'attachment', 'is_internal', 
            'is_read', 'created_at', 'edited_at', 'sender', 'sender_name', 
            'sender_email', 'sender_role', 'is_own_message'
        ]
        read_only_fields = ['id', 'sender', 'created_at', 'edited_at']

    def get_is_own_message(self, obj):
        request = self.context.get('request')
        if request and request.user:
            return obj.sender == request.user
        return False

class SupportTicketHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)
    changed_by_email = serializers.CharField(source='changed_by.email', read_only=True)

    class Meta:
        model = SupportTicketHistory
        fields = [
            'id', 'field_name', 'old_value', 'new_value', 'change_reason',
            'created_at', 'changed_by', 'changed_by_name', 'changed_by_email'
        ]

class SupportTicketSerializer(serializers.ModelSerializer):
    messages = serializers.SerializerMethodField()
    history = SupportTicketHistorySerializer(many=True, read_only=True)
    user_name = serializers.CharField(source='user.get_full_name', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_role = serializers.CharField(source='user.role', read_only=True)
    assigned_to_name = serializers.CharField(source='assigned_to.get_full_name', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    
    # Related object info
    related_listing_info = serializers.SerializerMethodField()
    related_booking_info = serializers.SerializerMethodField()
    related_payment_info = serializers.SerializerMethodField()
    
    # Computed fields
    response_time_hours = serializers.SerializerMethodField()
    resolution_time_hours = serializers.SerializerMethodField()
    unread_messages_count = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'title', 'description', 'ticket_type', 'category', 'category_name',
            'priority', 'status', 'tags', 'internal_notes', 'resolution_notes',
            'created_at', 'updated_at', 'first_response_at', 'resolved_at', 'closed_at',
            'due_date', 'is_overdue', 'is_sla_breached',
            'user', 'user_name', 'user_email', 'user_role',
            'assigned_to', 'assigned_to_name',
            'related_listing', 'related_booking', 'related_payment',
            'related_listing_info', 'related_booking_info', 'related_payment_info',
            'messages', 'history',
            'response_time_hours', 'resolution_time_hours', 'unread_messages_count'
        ]
        read_only_fields = [
            'id', 'created_at', 'updated_at', 'first_response_at', 
            'resolved_at', 'closed_at', 'is_overdue', 'is_sla_breached'
        ]

    def get_messages(self, obj):
        request = self.context.get('request')
        messages = obj.messages.all()
        
        # Filter internal messages for non-staff users
        if request and request.user.role not in ['admin']:
            messages = messages.filter(is_internal=False)
        
        return SupportMessageSerializer(messages, many=True, context=self.context).data

    def get_related_listing_info(self, obj):
        if obj.related_listing:
            return {
                'id': obj.related_listing.id,
                'title': obj.related_listing.title,
                'address': obj.related_listing.address
            }
        return None

    def get_related_booking_info(self, obj):
        if obj.related_booking:
            return {
                'id': obj.related_booking.id,
                'status': obj.related_booking.status,
                'move_in_date': obj.related_booking.move_in_date
            }
        return None

    def get_related_payment_info(self, obj):
        if obj.related_payment:
            return {
                'id': obj.related_payment.id,
                'amount': str(obj.related_payment.amount),
                'status': obj.related_payment.status
            }
        return None

    def get_response_time_hours(self, obj):
        response_time = obj.response_time
        if response_time:
            return round(response_time.total_seconds() / 3600, 2)
        return None

    def get_resolution_time_hours(self, obj):
        resolution_time = obj.resolution_time
        if resolution_time:
            return round(resolution_time.total_seconds() / 3600, 2)
        return None

    def get_unread_messages_count(self, obj):
        request = self.context.get('request')
        if request and request.user:
            return obj.messages.filter(
                is_read=False, 
                is_internal=False
            ).exclude(sender=request.user).count()
        return 0

class SupportTicketCreateSerializer(serializers.ModelSerializer):
    initial_message = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = SupportTicket
        fields = [
            'title', 'description', 'ticket_type', 'category', 'priority',
            'related_listing', 'related_booking', 'related_payment',
            'tags', 'initial_message'
        ]

    def create(self, validated_data):
        initial_message = validated_data.pop('initial_message', None)
        ticket = super().create(validated_data)
        
        # Create initial message if provided
        if initial_message:
            SupportMessage.objects.create(
                ticket=ticket,
                sender=self.context['request'].user,
                content=initial_message,
                message_type='user_message'
            )
        
        return ticket

class SupportTicketUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = [
            'title', 'description', 'ticket_type', 'category', 'priority', 
            'status', 'assigned_to', 'tags', 'internal_notes', 'resolution_notes'
        ]

    def update(self, instance, validated_data):
        request = self.context.get('request')
        
        # Track changes for history
        changes = []
        for field, new_value in validated_data.items():
            old_value = getattr(instance, field)
            if old_value != new_value:
                changes.append({
                    'field_name': field,
                    'old_value': str(old_value) if old_value else '',
                    'new_value': str(new_value) if new_value else ''
                })
        
        # Update the instance
        instance = super().update(instance, validated_data)
        
        # Create history records
        if request and changes:
            for change in changes:
                SupportTicketHistory.objects.create(
                    ticket=instance,
                    changed_by=request.user,
                    **change
                )
        
        return instance

class SupportMessageCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportMessage
        fields = ['content', 'message_type', 'attachment', 'is_internal']

    def create(self, validated_data):
        # Set message type based on sender role
        request = self.context.get('request')
        if request and request.user:
            if request.user.role in ['admin']:
                validated_data['message_type'] = 'staff_response'
            else:
                validated_data['message_type'] = 'user_message'
                validated_data['is_internal'] = False  # Users can't send internal messages
        
        return super().create(validated_data)

class SupportKnowledgeBaseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)

    class Meta:
        model = SupportKnowledgeBase
        fields = [
            'id', 'title', 'content', 'category', 'category_name', 'tags',
            'slug', 'meta_description', 'is_published', 'is_featured',
            'view_count', 'helpful_votes', 'unhelpful_votes', 'helpfulness_ratio',
            'created_at', 'updated_at', 'created_by', 'created_by_name'
        ]
        read_only_fields = [
            'id', 'view_count', 'helpful_votes', 'unhelpful_votes', 
            'created_at', 'updated_at', 'created_by'
        ]

class SupportAnalyticsSerializer(serializers.Serializer):
    """Serializer for support analytics data"""
    total_tickets = serializers.IntegerField()
    open_tickets = serializers.IntegerField()
    in_progress_tickets = serializers.IntegerField()
    resolved_tickets = serializers.IntegerField()
    overdue_tickets = serializers.IntegerField()
    avg_response_time_hours = serializers.FloatField()
    avg_resolution_time_hours = serializers.FloatField()
    tickets_by_priority = serializers.DictField()
    tickets_by_type = serializers.DictField()
    tickets_by_status = serializers.DictField()
    resolution_rate = serializers.FloatField()
    customer_satisfaction = serializers.FloatField()

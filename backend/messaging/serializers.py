from rest_framework import serializers
from django.db.models import Q
from .models import Conversation, Message, ConversationParticipant

class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.get_full_name', read_only=True)
    sender_email = serializers.EmailField(source='sender.email', read_only=True)
    sender_role = serializers.CharField(source='sender.role', read_only=True)
    is_own_message = serializers.SerializerMethodField()
    read_by_count = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ['id', 'content', 'message_type', 'attachment', 'sender', 'sender_name', 
                 'sender_email', 'sender_role', 'created_at', 'edited_at', 'is_read', 
                 'is_flagged', 'is_own_message', 'read_by_count']
        read_only_fields = ['id', 'sender', 'created_at', 'edited_at']

    def get_is_own_message(self, obj):
        request = self.context.get('request')
        if request and request.user:
            return obj.sender == request.user
        return False

    def get_read_by_count(self, obj):
        return obj.read_by.count()

class ConversationParticipantSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.get_full_name', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_role = serializers.CharField(source='user.role', read_only=True)

    class Meta:
        model = ConversationParticipant
        fields = ['user', 'user_name', 'user_email', 'user_role', 'is_muted', 
                 'last_read_at', 'joined_at']

class ConversationSerializer(serializers.ModelSerializer):
    participants_info = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    other_participant = serializers.SerializerMethodField()
    listing_info = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ['id', 'participants', 'listing', 'conversation_type', 'is_flagged', 
                 'flagged_reason', 'is_archived', 'created_at', 'updated_at', 
                 'participants_info', 'last_message', 'unread_count', 'other_participant',
                 'listing_info']

    def get_participants_info(self, obj):
        return [
            {
                'id': user.id,
                'name': user.get_full_name() or user.email,
                'email': user.email,
                'role': user.role
            }
            for user in obj.participants.all()
        ]

    def get_last_message(self, obj):
        last_msg = obj.messages.order_by('-created_at').first()
        if last_msg:
            return {
                'content': last_msg.content,
                'sender_name': last_msg.sender.get_full_name() or last_msg.sender.email,
                'created_at': last_msg.created_at,
                'message_type': last_msg.message_type
            }
        return None

    def get_unread_count(self, obj):
        request = self.context.get('request')
        if request and request.user:
            return obj.messages.filter(
                ~Q(sender=request.user) & Q(is_read=False)
            ).count()
        return 0

    def get_other_participant(self, obj):
        request = self.context.get('request')
        if request and request.user:
            other_participant = obj.participants.exclude(id=request.user.id).first()
            if other_participant:
                return {
                    'id': other_participant.id,
                    'name': other_participant.get_full_name() or other_participant.email,
                    'email': other_participant.email,
                    'role': other_participant.role
                }
        return None

    def get_listing_info(self, obj):
        if obj.listing:
            return {
                'id': obj.listing.id,
                'title': obj.listing.title,
                'address': obj.listing.address,
                'monthly_rent': obj.listing.monthly_rent
            }
        return None

class ConversationCreateSerializer(serializers.ModelSerializer):
    other_participant_id = serializers.IntegerField(write_only=True)
    initial_message = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = Conversation
        fields = ['listing', 'conversation_type', 'other_participant_id', 'initial_message']

    def create(self, validated_data):
        other_participant_id = validated_data.pop('other_participant_id')
        initial_message = validated_data.pop('initial_message', None)
        
        from django.contrib.auth import get_user_model
        User = get_user_model()
        
        try:
            other_participant = User.objects.get(id=other_participant_id)
        except User.DoesNotExist:
            raise serializers.ValidationError("Other participant not found")

        conversation = Conversation.objects.create(**validated_data)
        conversation.participants.add(self.context['request'].user, other_participant)

        # Create initial message if provided
        if initial_message:
            Message.objects.create(
                conversation=conversation,
                sender=self.context['request'].user,
                content=initial_message
            )

        return conversation

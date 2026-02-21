from rest_framework import viewsets, status, serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from django.db.models import Q, Max, Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from .models import Conversation, Message, ConversationParticipant
from .serializers import (
    ConversationSerializer, 
    MessageSerializer, 
    ConversationCreateSerializer,
    ConversationParticipantSerializer
)
from listings.models import Listing

class ConversationViewSet(viewsets.ModelViewSet):
    serializer_class = ConversationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = Conversation.objects.filter(
            participants=self.request.user,
            is_archived=False
        ).select_related('listing').prefetch_related('participants', 'messages')
        
        # Filter by conversation type if specified
        conversation_type = self.request.query_params.get('type')
        if conversation_type:
            queryset = queryset.filter(conversation_type=conversation_type)
            
        # Filter by listing if specified
        listing_id = self.request.query_params.get('listing')
        if listing_id:
            queryset = queryset.filter(listing_id=listing_id)
            
        return queryset

    def get_serializer_class(self):
        if self.action == 'create':
            return ConversationCreateSerializer
        return ConversationSerializer

    def perform_create(self, serializer):
        conversation = serializer.save()
        
        # Create participant records
        for participant in conversation.participants.all():
            ConversationParticipant.objects.get_or_create(
                conversation=conversation,
                user=participant
            )

    @action(detail=False, methods=['get'])
    def conversations(self, request):
        """Get conversations with enhanced data"""
        conversations = self.get_queryset().annotate(
            last_message_time=Max('messages__created_at'),
            message_count=Count('messages')
        ).order_by('-last_message_time')

        # Add pagination
        page = self.paginate_queryset(conversations)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(conversations, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def mark_as_read(self, request, pk=None):
        """Mark all messages in conversation as read"""
        conversation = self.get_object()
        
        # Mark messages as read
        unread_messages = conversation.messages.filter(
            ~Q(sender=request.user) & Q(is_read=False)
        )
        
        for message in unread_messages:
            message.mark_as_read_by(request.user)
        
        # Update participant's last_read_at
        participant, created = ConversationParticipant.objects.get_or_create(
            conversation=conversation,
            user=request.user
        )
        participant.last_read_at = timezone.now()
        participant.save()
        
        return Response({'status': 'marked_as_read'})

    @action(detail=True, methods=['post'])
    def flag_conversation(self, request, pk=None):
        """Flag conversation for admin review"""
        conversation = self.get_object()
        reason = request.data.get('reason', '')
        
        conversation.is_flagged = True
        conversation.flagged_reason = reason
        conversation.flagged_by = request.user
        conversation.save()
        
        return Response({'status': 'flagged'})

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        """Archive conversation"""
        conversation = self.get_object()
        conversation.is_archived = True
        conversation.save()
        
        return Response({'status': 'archived'})

class MessageViewSet(viewsets.ModelViewSet):
    serializer_class = MessageSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        conversation_id = self.kwargs.get('conversation_pk')
        if conversation_id:
            # Ensure user is participant in conversation
            conversation = get_object_or_404(
                Conversation, 
                id=conversation_id, 
                participants=self.request.user
            )
            return Message.objects.filter(conversation=conversation)
        return Message.objects.none()

    def perform_create(self, serializer):
        conversation_id = self.kwargs.get('conversation_pk')
        conversation = get_object_or_404(
            Conversation, 
            id=conversation_id, 
            participants=self.request.user
        )
        
        message = serializer.save(
            conversation=conversation, 
            sender=self.request.user
        )
        
        # Update conversation timestamp
        conversation.updated_at = timezone.now()
        conversation.save()

    @action(detail=True, methods=['post'])
    def flag_message(self, request, pk=None, conversation_pk=None):
        """Flag message for admin review"""
        message = self.get_object()
        reason = request.data.get('reason', '')
        
        message.is_flagged = True
        message.flagged_reason = reason
        message.save()
        
        return Response({'status': 'flagged'})

class MessageListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, conversation_id):
        conversation = get_object_or_404(
            Conversation, 
            id=conversation_id, 
            participants=request.user
        )
        
        messages = conversation.messages.all().select_related('sender')
        
        # Mark messages as read
        unread_messages = messages.filter(
            ~Q(sender=request.user) & Q(is_read=False)
        )
        
        for message in unread_messages:
            message.mark_as_read_by(request.user)

        serializer = MessageSerializer(messages, many=True, context={'request': request})
        return Response(serializer.data)

class SendMessageView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        conversation = get_object_or_404(
            Conversation, 
            id=conversation_id, 
            participants=request.user
        )

        serializer = MessageSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            message = serializer.save(
                conversation=conversation, 
                sender=request.user
            )
            
            # Update conversation timestamp
            conversation.updated_at = timezone.now()
            conversation.save()
            
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class ConversationStatsView(APIView):
    """Get conversation statistics for admin"""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        stats = {
            'total_conversations': Conversation.objects.count(),
            'active_conversations': Conversation.objects.filter(
                messages__created_at__gte=timezone.now() - timezone.timedelta(days=7)
            ).distinct().count(),
            'flagged_conversations': Conversation.objects.filter(is_flagged=True).count(),
            'conversations_by_type': dict(
                Conversation.objects.values('conversation_type').annotate(
                    count=Count('id')
                ).values_list('conversation_type', 'count')
            ),
            'messages_today': Message.objects.filter(
                created_at__date=timezone.now().date()
            ).count(),
            'flagged_messages': Message.objects.filter(is_flagged=True).count(),
        }
        
        return Response(stats)

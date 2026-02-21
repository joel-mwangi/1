from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db.models import Q, Count, Avg
from django.utils import timezone
from datetime import timedelta

from messaging.models import Conversation, Message
from messaging.serializers import ConversationSerializer, MessageSerializer


class AdminMessagingViewSet(viewsets.ReadOnlyModelViewSet):
    """Admin interface for messaging oversight"""
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        if not self.request.user.role == 'admin':
            return Conversation.objects.none()
        return Conversation.objects.all()

    def get_serializer_class(self):
        return ConversationSerializer

    @action(detail=False, methods=['get'])
    def flagged_conversations(self, request):
        """Get all flagged conversations"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        flagged = Conversation.objects.filter(is_flagged=True).select_related('listing')
        serializer = ConversationSerializer(flagged, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def flagged_messages(self, request):
        """Get all flagged messages"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        flagged = Message.objects.filter(is_flagged=True).select_related('sender', 'conversation')
        serializer = MessageSerializer(flagged, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def resolve_flag(self, request, pk=None):
        """Resolve a flagged conversation"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        conversation = self.get_object()
        action_taken = request.data.get('action', 'resolved')
        admin_notes = request.data.get('notes', '')
        
        conversation.is_flagged = False
        conversation.flagged_reason = f"Resolved by {request.user.email}: {admin_notes}"
        conversation.save()
        
        return Response({'status': 'resolved', 'action': action_taken})

    @action(detail=False, methods=['get'])
    def analytics(self, request):
        """Get messaging analytics"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        now = timezone.now()
        last_30_days = now - timedelta(days=30)
        last_7_days = now - timedelta(days=7)
        
        analytics = {
            'total_conversations': Conversation.objects.count(),
            'active_conversations_30d': Conversation.objects.filter(
                updated_at__gte=last_30_days
            ).count(),
            'active_conversations_7d': Conversation.objects.filter(
                updated_at__gte=last_7_days
            ).count(),
            'total_messages': Message.objects.count(),
            'messages_30d': Message.objects.filter(
                created_at__gte=last_30_days
            ).count(),
            'messages_7d': Message.objects.filter(
                created_at__gte=last_7_days
            ).count(),
            'flagged_conversations': Conversation.objects.filter(is_flagged=True).count(),
            'flagged_messages': Message.objects.filter(is_flagged=True).count(),
            'conversations_by_type': dict(
                Conversation.objects.values('conversation_type').annotate(
                    count=Count('id')
                ).values_list('conversation_type', 'count')
            ),
            'avg_messages_per_conversation': Conversation.objects.annotate(
                message_count=Count('messages')
            ).aggregate(avg=Avg('message_count'))['avg'] or 0,
            'most_active_users': list(
                Message.objects.values('sender__email', 'sender__role').annotate(
                    message_count=Count('id')
                ).order_by('-message_count')[:10]
            )
        }
        
        return Response(analytics)

    @action(detail=False, methods=['get'])
    def user_conversations(self, request):
        """Get conversations for a specific user"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        user_id = request.query_params.get('user_id')
        if not user_id:
            return Response({'error': 'user_id parameter required'}, status=status.HTTP_400_BAD_REQUEST)
        
        conversations = Conversation.objects.filter(participants__id=user_id)
        serializer = ConversationSerializer(conversations, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def admin_message(self, request, pk=None):
        """Send message as admin to conversation"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        conversation = self.get_object()
        content = request.data.get('content')
        
        if not content:
            return Response({'error': 'Content required'}, status=status.HTTP_400_BAD_REQUEST)
        
        # Add admin as participant if not already
        if not conversation.participants.filter(id=request.user.id).exists():
            conversation.participants.add(request.user)
        
        message = Message.objects.create(
            conversation=conversation,
            sender=request.user,
            content=content,
            message_type='system'
        )
        
        serializer = MessageSerializer(message, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)
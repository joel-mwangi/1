from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django_filters.rest_framework import DjangoFilterBackend
from django.db.models import Q, Count, Avg, F
from django.utils import timezone
from datetime import timedelta

from support.models import (
    SupportTicket, 
    SupportMessage, 
    SupportCategory,
    SupportKnowledgeBase,
    SupportTicketHistory
)
from support.serializers import (
    SupportTicketSerializer,
    SupportTicketUpdateSerializer,
    SupportMessageSerializer,
    SupportCategorySerializer,
    SupportKnowledgeBaseSerializer,
    SupportAnalyticsSerializer
)


class AdminSupportTicketViewSet(viewsets.ModelViewSet):
    """Admin interface for managing all support tickets"""
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = [
        'status', 'priority', 'ticket_type', 'category', 'assigned_to', 
        'user', 'is_overdue'
    ]
    search_fields = ['title', 'description', 'user__email', 'user__first_name', 'user__last_name']
    ordering_fields = ['created_at', 'updated_at', 'priority', 'status', 'due_date']
    ordering = ['-created_at']

    def get_queryset(self):
        if not self.request.user.role in ['admin']:
            return SupportTicket.objects.none()
        
        return SupportTicket.objects.all().select_related(
            'user', 'assigned_to', 'category', 'related_listing', 
            'related_booking', 'related_payment'
        ).prefetch_related('messages', 'history')

    def get_serializer_class(self):
        if self.action in ['update', 'partial_update']:
            return SupportTicketUpdateSerializer
        return SupportTicketSerializer

    @action(detail=False, methods=['get'])
    def dashboard_stats(self, request):
        """Get dashboard statistics for admin"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        now = timezone.now()
        today = now.date()
        week_ago = now - timedelta(days=7)
        month_ago = now - timedelta(days=30)
        
        stats = {
            # Current counts
            'total_tickets': SupportTicket.objects.count(),
            'open_tickets': SupportTicket.objects.filter(status='open').count(),
            'in_progress_tickets': SupportTicket.objects.filter(status='in_progress').count(),
            'overdue_tickets': SupportTicket.objects.filter(is_overdue=True).count(),
            'unassigned_tickets': SupportTicket.objects.filter(assigned_to__isnull=True, status__in=['open', 'in_progress']).count(),
            
            # Today's activity
            'tickets_created_today': SupportTicket.objects.filter(created_at__date=today).count(),
            'tickets_resolved_today': SupportTicket.objects.filter(resolved_at__date=today).count(),
            'messages_today': SupportMessage.objects.filter(created_at__date=today).count(),
            
            # Trends
            'tickets_this_week': SupportTicket.objects.filter(created_at__gte=week_ago).count(),
            'tickets_this_month': SupportTicket.objects.filter(created_at__gte=month_ago).count(),
            
            # Performance metrics
            'avg_response_time_hours': self._calculate_avg_response_time(),
            'avg_resolution_time_hours': self._calculate_avg_resolution_time(),
            'resolution_rate': self._calculate_resolution_rate(),
            
            # Priority breakdown
            'tickets_by_priority': dict(
                SupportTicket.objects.values('priority').annotate(
                    count=Count('id')
                ).values_list('priority', 'count')
            ),
            
            # Type breakdown
            'tickets_by_type': dict(
                SupportTicket.objects.values('ticket_type').annotate(
                    count=Count('id')
                ).values_list('ticket_type', 'count')
            ),
            
            # Assignee workload
            'tickets_by_assignee': list(
                SupportTicket.objects.filter(
                    assigned_to__isnull=False,
                    status__in=['open', 'in_progress']
                ).values(
                    'assigned_to__email',
                    'assigned_to__first_name',
                    'assigned_to__last_name'
                ).annotate(
                    ticket_count=Count('id')
                ).order_by('-ticket_count')
            )
        }
        
        return Response(stats)

    @action(detail=False, methods=['get'])
    def urgent_tickets(self, request):
        """Get urgent tickets requiring immediate attention"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        urgent_tickets = SupportTicket.objects.filter(
            Q(priority='urgent') | Q(is_overdue=True) | 
            Q(status='open', created_at__lt=timezone.now() - timedelta(hours=24))
        ).order_by('-created_at')
        
        serializer = SupportTicketSerializer(urgent_tickets, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def my_assigned_tickets(self, request):
        """Get tickets assigned to current user"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        tickets = SupportTicket.objects.filter(
            assigned_to=request.user,
            status__in=['open', 'in_progress', 'waiting_user']
        ).order_by('-updated_at')
        
        serializer = SupportTicketSerializer(tickets, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def bulk_assign(self, request):
        """Bulk assign tickets to admins"""
        if not request.user.role == 'admin':
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        ticket_ids = request.data.get('ticket_ids', [])
        assignee_id = request.data.get('assignee_id')
        
        if not ticket_ids or not assignee_id:
            return Response(
                {'error': 'ticket_ids and assignee_id are required'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        from django.contrib.auth import get_user_model
        User = get_user_model()
        
        try:
            assignee = User.objects.get(id=assignee_id, role__in=['admin'])
        except User.DoesNotExist:
            return Response(
                {'error': 'Invalid assignee'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        updated_count = SupportTicket.objects.filter(
            id__in=ticket_ids
        ).update(assigned_to=assignee)
        
        return Response({
            'status': f'{updated_count} tickets assigned successfully',
            'updated_count': updated_count
        })

    @action(detail=False, methods=['post'])
    def bulk_update_status(self, request):
        """Bulk update ticket status"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        ticket_ids = request.data.get('ticket_ids', [])
        new_status = request.data.get('status')
        
        if not ticket_ids or not new_status:
            return Response(
                {'error': 'ticket_ids and status are required'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        if new_status not in dict(SupportTicket.STATUS_CHOICES):
            return Response(
                {'error': 'Invalid status'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        updated_count = SupportTicket.objects.filter(
            id__in=ticket_ids
        ).update(status=new_status)
        
        return Response({
            'status': f'{updated_count} tickets updated successfully',
            'updated_count': updated_count
        })

    @action(detail=True, methods=['post'])
    def escalate(self, request, pk=None):
        """Escalate ticket priority"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        ticket = self.get_object()
        reason = request.data.get('reason', '')
        
        # Escalate priority
        priority_escalation = {
            'low': 'medium',
            'medium': 'high',
            'high': 'urgent',
            'urgent': 'urgent'  # Already at highest
        }
        
        old_priority = ticket.priority
        new_priority = priority_escalation.get(old_priority, 'urgent')
        
        ticket.priority = new_priority
        ticket.save()
        
        # Create history record
        SupportTicketHistory.objects.create(
            ticket=ticket,
            changed_by=request.user,
            field_name='priority',
            old_value=old_priority,
            new_value=new_priority,
            change_reason=f'Escalated by {request.user.email}: {reason}'
        )
        
        # Add internal note
        SupportMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            content=f'Ticket escalated from {old_priority} to {new_priority}. Reason: {reason}',
            message_type='system_note',
            is_internal=True
        )
        
        return Response({'status': f'Ticket escalated to {new_priority}'})

    def _calculate_avg_response_time(self):
        """Calculate average response time in hours"""
        tickets_with_response = SupportTicket.objects.filter(
            first_response_at__isnull=False
        ).annotate(
            response_time=F('first_response_at') - F('created_at')
        )
        
        if not tickets_with_response.exists():
            return 0
        
        avg_response = tickets_with_response.aggregate(
            avg=Avg('response_time')
        )['avg']
        
        if avg_response:
            return round(avg_response.total_seconds() / 3600, 2)
        return 0

    def _calculate_avg_resolution_time(self):
        """Calculate average resolution time in hours"""
        resolved_tickets = SupportTicket.objects.filter(
            resolved_at__isnull=False
        ).annotate(
            resolution_time=F('resolved_at') - F('created_at')
        )
        
        if not resolved_tickets.exists():
            return 0
        
        avg_resolution = resolved_tickets.aggregate(
            avg=Avg('resolution_time')
        )['avg']
        
        if avg_resolution:
            return round(avg_resolution.total_seconds() / 3600, 2)
        return 0

    def _calculate_resolution_rate(self):
        """Calculate resolution rate percentage"""
        total_tickets = SupportTicket.objects.count()
        if total_tickets == 0:
            return 0
        
        resolved_tickets = SupportTicket.objects.filter(
            status__in=['resolved', 'closed']
        ).count()
        
        return round((resolved_tickets / total_tickets) * 100, 2)


class AdminSupportCategoryViewSet(viewsets.ModelViewSet):
    """Admin interface for managing support categories"""
    queryset = SupportCategory.objects.all()
    serializer_class = SupportCategorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if not self.request.user.role == 'admin':
            return SupportCategory.objects.none()
        return SupportCategory.objects.all()


class AdminSupportKnowledgeBaseViewSet(viewsets.ModelViewSet):
    """Admin interface for managing knowledge base"""
    queryset = SupportKnowledgeBase.objects.all()
    serializer_class = SupportKnowledgeBaseSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['category', 'is_published', 'is_featured']
    search_fields = ['title', 'content']

    def get_queryset(self):
        if not self.request.user.role in ['admin']:
            return SupportKnowledgeBase.objects.none()
        return SupportKnowledgeBase.objects.all()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['get'])
    def analytics(self, request):
        """Get knowledge base analytics"""
        if not request.user.role in ['admin']:
            return Response({'error': 'Admin access required'}, status=status.HTTP_403_FORBIDDEN)
        
        stats = {
            'total_articles': SupportKnowledgeBase.objects.count(),
            'published_articles': SupportKnowledgeBase.objects.filter(is_published=True).count(),
            'featured_articles': SupportKnowledgeBase.objects.filter(is_featured=True).count(),
            'total_views': SupportKnowledgeBase.objects.aggregate(
                total=Count('view_count')
            )['total'] or 0,
            'most_viewed_articles': list(
                SupportKnowledgeBase.objects.filter(is_published=True)
                .order_by('-view_count')[:10]
                .values('id', 'title', 'view_count')
            ),
            'articles_by_category': dict(
                SupportKnowledgeBase.objects.filter(is_published=True)
                .values('category__name')
                .annotate(count=Count('id'))
                .values_list('category__name', 'count')
            )
        }
        
        return Response(stats)

"""
Notification service for agent delegation system events.

This module provides notification creation and management for all agent-related events
including assignments, tours, applications, recommendations, maintenance, and inspections.
"""

from django.db import models
from django.conf import settings
from django.utils import timezone
from typing import Dict, List, Optional
import uuid


class AgentNotification(models.Model):
    """
    Notifications for agent delegation system events.
    
    This model tracks all notifications sent to users (landlords, agents, students)
    for agent-related events such as assignments, tours, applications, etc.
    """
    
    NOTIFICATION_TYPES = [
        # Agent assignment notifications
        ('agent_assigned', 'Agent Assigned'),
        ('assignment_accepted', 'Assignment Accepted'),
        ('assignment_declined', 'Assignment Declined'),
        ('assignment_removed', 'Assignment Removed'),
        ('permissions_updated', 'Permissions Updated'),
        
        # Tour notifications
        ('tour_requested', 'Tour Requested'),
        ('tour_accepted', 'Tour Accepted'),
        ('tour_scheduled', 'Tour Scheduled'),
        ('tour_completed', 'Tour Completed'),
        ('tour_cancelled', 'Tour Cancelled'),
        ('tour_time_proposed', 'Tour Time Proposed'),
        
        # Application notifications
        ('application_submitted', 'Application Submitted'),
        ('recommendation_submitted', 'Recommendation Submitted'),
        ('application_approved', 'Application Approved'),
        ('application_rejected', 'Application Rejected'),
        ('decision_overridden', 'Decision Overridden'),
        ('override_period_expiring', 'Override Period Expiring'),
        
        # Maintenance notifications
        ('maintenance_reported', 'Maintenance Reported'),
        ('maintenance_assigned', 'Maintenance Assigned'),
        ('maintenance_updated', 'Maintenance Updated'),
        ('maintenance_completed', 'Maintenance Completed'),
        ('payment_requested', 'Payment Requested'),
        ('payment_approved', 'Payment Approved'),
        
        # Inspection notifications
        ('inspection_scheduled', 'Inspection Scheduled'),
        ('inspection_reminder', 'Inspection Reminder'),
        ('inspection_completed', 'Inspection Completed'),
        ('inspection_reviewed', 'Inspection Reviewed'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='agent_notifications',
        help_text="User who should receive this notification"
    )
    notification_type = models.CharField(
        max_length=50,
        choices=NOTIFICATION_TYPES,
        help_text="Type of notification event"
    )
    
    # Content
    title = models.CharField(
        max_length=200,
        help_text="Notification title/subject"
    )
    message = models.TextField(
        help_text="Notification message body"
    )
    
    # Related objects (for context and linking)
    property = models.ForeignKey(
        'agents.Property',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
        help_text="Related property if applicable"
    )
    property_agent = models.ForeignKey(
        'agents.PropertyAgent',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
        help_text="Related property agent assignment if applicable"
    )
    tour = models.ForeignKey(
        'agents.PropertyTour',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
        help_text="Related tour if applicable"
    )
    recommendation = models.ForeignKey(
        'agents.AgentRecommendation',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
        help_text="Related recommendation if applicable"
    )
    inspection = models.ForeignKey(
        'agents.PropertyInspection',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
        help_text="Related inspection if applicable"
    )
    maintenance_request = models.ForeignKey(
        'listings.MaintenanceRequest',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='agent_notifications',
        help_text="Related maintenance request if applicable"
    )
    
    # Additional data
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text="Additional context data for the notification"
    )
    
    # Action URL (for frontend navigation)
    action_url = models.CharField(
        max_length=500,
        blank=True,
        help_text="URL to navigate to when notification is clicked"
    )
    
    # Status
    is_read = models.BooleanField(
        default=False,
        help_text="Whether the notification has been read"
    )
    read_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When the notification was read"
    )
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        verbose_name = "Agent Notification"
        verbose_name_plural = "Agent Notifications"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
            models.Index(fields=['notification_type', '-created_at']),
            models.Index(fields=['property', '-created_at']),
        ]
    
    def __str__(self):
        return f"{self.get_notification_type_display()} for {self.recipient.email}"
    
    def mark_as_read(self):
        """Mark this notification as read"""
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=['is_read', 'read_at'])


class NotificationService:
    """
    Service class for creating and managing agent notifications.
    
    This service handles notification creation for all agent delegation system events
    and ensures notifications are sent to the appropriate recipients.
    """
    
    @staticmethod
    def create_notification(
        recipient,
        notification_type: str,
        title: str,
        message: str,
        property_obj=None,
        property_agent=None,
        tour=None,
        recommendation=None,
        inspection=None,
        maintenance_request=None,
        metadata: Optional[Dict] = None,
        action_url: str = ""
    ) -> AgentNotification:
        """
        Create a new notification.
        
        Args:
            recipient: User who should receive the notification
            notification_type: Type of notification (must be in NOTIFICATION_TYPES)
            title: Notification title
            message: Notification message body
            property_obj: Related Property object (optional)
            property_agent: Related PropertyAgent object (optional)
            tour: Related PropertyTour object (optional)
            recommendation: Related AgentRecommendation object (optional)
            inspection: Related PropertyInspection object (optional)
            maintenance_request: Related MaintenanceRequest object (optional)
            metadata: Additional context data (optional)
            action_url: URL for frontend navigation (optional)
        
        Returns:
            Created AgentNotification instance
        """
        notification = AgentNotification.objects.create(
            recipient=recipient,
            notification_type=notification_type,
            title=title,
            message=message,
            property=property_obj,
            property_agent=property_agent,
            tour=tour,
            recommendation=recommendation,
            inspection=inspection,
            maintenance_request=maintenance_request,
            metadata=metadata or {},
            action_url=action_url
        )
        return notification
    
    @staticmethod
    def notify_agent_assignment(property_agent) -> AgentNotification:
        """
        Notify agent when they are assigned to a property.
        Validates: Requirements 1.5, 9.1
        """
        return NotificationService.create_notification(
            recipient=property_agent.agent,
            notification_type='agent_assigned',
            title=f"New Property Assignment: {property_agent.property.name}",
            message=f"You have been assigned to manage {property_agent.property.name} by {property_agent.landlord.get_full_name()}. Please review and accept or decline this assignment.",
            property_obj=property_agent.property,
            property_agent=property_agent,
            metadata={
                'landlord_id': str(property_agent.landlord.id),
                'landlord_name': property_agent.landlord.get_full_name(),
                'commission_rate': str(property_agent.commission_rate) if property_agent.commission_rate else None,
            },
            action_url=f"/dashboard/agent/assignments/{property_agent.id}"
        )
    
    @staticmethod
    def notify_assignment_accepted(property_agent) -> AgentNotification:
        """
        Notify landlord when agent accepts assignment.
        Validates: Requirements 1.6, 9.1
        """
        return NotificationService.create_notification(
            recipient=property_agent.landlord,
            notification_type='assignment_accepted',
            title=f"Agent Accepted Assignment: {property_agent.property.name}",
            message=f"{property_agent.agent.get_full_name()} has accepted the assignment to manage {property_agent.property.name}.",
            property_obj=property_agent.property,
            property_agent=property_agent,
            metadata={
                'agent_id': str(property_agent.agent.id),
                'agent_name': property_agent.agent.get_full_name(),
            },
            action_url=f"/dashboard/landlord/agents/{property_agent.id}"
        )
    
    @staticmethod
    def notify_assignment_declined(property_agent) -> AgentNotification:
        """
        Notify landlord when agent declines assignment.
        Validates: Requirements 1.6, 9.1
        """
        return NotificationService.create_notification(
            recipient=property_agent.landlord,
            notification_type='assignment_declined',
            title=f"Agent Declined Assignment: {property_agent.property.name}",
            message=f"{property_agent.agent.get_full_name()} has declined the assignment to manage {property_agent.property.name}.",
            property_obj=property_agent.property,
            property_agent=property_agent,
            metadata={
                'agent_id': str(property_agent.agent.id),
                'agent_name': property_agent.agent.get_full_name(),
            },
            action_url=f"/dashboard/landlord/agents"
        )
    
    @staticmethod
    def notify_assignment_removed(property_agent) -> AgentNotification:
        """
        Notify agent when they are removed from a property.
        Validates: Requirements 1.8, 9.1
        """
        return NotificationService.create_notification(
            recipient=property_agent.agent,
            notification_type='assignment_removed',
            title=f"Assignment Removed: {property_agent.property.name}",
            message=f"Your assignment to manage {property_agent.property.name} has been removed by {property_agent.landlord.get_full_name()}.",
            property_obj=property_agent.property,
            property_agent=property_agent,
            metadata={
                'landlord_id': str(property_agent.landlord.id),
                'landlord_name': property_agent.landlord.get_full_name(),
            },
            action_url="/dashboard/agent/properties"
        )
    
    @staticmethod
    def notify_permissions_updated(property_agent) -> AgentNotification:
        """
        Notify agent when their permissions are updated.
        Validates: Requirements 1.7, 9.1
        """
        permissions = []
        if property_agent.can_manage_tours:
            permissions.append("Tour Management")
        if property_agent.can_review_applications:
            permissions.append("Application Review")
        if property_agent.can_approve_applications:
            permissions.append("Application Approval")
        if property_agent.can_coordinate_maintenance:
            permissions.append("Maintenance Coordination")
        if property_agent.can_conduct_inspections:
            permissions.append("Inspections")
        
        return NotificationService.create_notification(
            recipient=property_agent.agent,
            notification_type='permissions_updated',
            title=f"Permissions Updated: {property_agent.property.name}",
            message=f"Your permissions for {property_agent.property.name} have been updated. Current permissions: {', '.join(permissions)}.",
            property_obj=property_agent.property,
            property_agent=property_agent,
            metadata={
                'permissions': permissions,
            },
            action_url=f"/dashboard/agent/properties/{property_agent.property.id}"
        )
    
    @staticmethod
    def notify_tour_request(tour) -> List[AgentNotification]:
        """
        Notify agent or landlord when a tour is requested.
        Validates: Requirements 2.3, 2.4, 2.6, 9.2
        """
        notifications = []
        
        # Determine who should receive the notification
        if tour.agent:
            # Agent assigned - notify agent
            notifications.append(
                NotificationService.create_notification(
                    recipient=tour.agent,
                    notification_type='tour_requested',
                    title=f"New Tour Request: {tour.property.name}",
                    message=f"{tour.student.get_full_name()} has requested a tour of {tour.property.name}. Please review and schedule the tour.",
                    property_obj=tour.property,
                    tour=tour,
                    metadata={
                        'student_id': str(tour.student.id),
                        'student_name': tour.student.get_full_name(),
                        'requested_dates': tour.requested_dates,
                    },
                    action_url=f"/dashboard/agent/tours/{tour.id}"
                )
            )
        else:
            # No agent - notify landlord
            notifications.append(
                NotificationService.create_notification(
                    recipient=tour.property.landlord,
                    notification_type='tour_requested',
                    title=f"New Tour Request: {tour.property.name}",
                    message=f"{tour.student.get_full_name()} has requested a tour of {tour.property.name}. Please review and schedule the tour.",
                    property_obj=tour.property,
                    tour=tour,
                    metadata={
                        'student_id': str(tour.student.id),
                        'student_name': tour.student.get_full_name(),
                        'requested_dates': tour.requested_dates,
                    },
                    action_url=f"/dashboard/landlord/tours/{tour.id}"
                )
            )
        
        return notifications
    
    @staticmethod
    def notify_tour_scheduled(tour) -> AgentNotification:
        """
        Notify student when tour is scheduled.
        Validates: Requirements 2.6, 9.2
        """
        return NotificationService.create_notification(
            recipient=tour.student,
            notification_type='tour_scheduled',
            title=f"Tour Scheduled: {tour.property.name}",
            message=f"Your tour of {tour.property.name} has been scheduled for {tour.scheduled_date.strftime('%B %d, %Y at %I:%M %p')}.",
            property_obj=tour.property,
            tour=tour,
            metadata={
                'scheduled_date': tour.scheduled_date.isoformat(),
                'agent_id': str(tour.agent.id) if tour.agent else None,
                'agent_name': tour.agent.get_full_name() if tour.agent else None,
            },
            action_url=f"/dashboard/student/tours/{tour.id}"
        )
    
    @staticmethod
    def notify_tour_completed(tour) -> AgentNotification:
        """
        Notify landlord when tour is completed with notes.
        Validates: Requirements 2.8, 9.2
        """
        return NotificationService.create_notification(
            recipient=tour.property.landlord,
            notification_type='tour_completed',
            title=f"Tour Completed: {tour.property.name}",
            message=f"A tour of {tour.property.name} with {tour.student.get_full_name()} has been completed. Review the agent's notes.",
            property_obj=tour.property,
            tour=tour,
            metadata={
                'student_id': str(tour.student.id),
                'student_name': tour.student.get_full_name(),
                'agent_id': str(tour.agent.id) if tour.agent else None,
                'agent_name': tour.agent.get_full_name() if tour.agent else None,
                'interest_level': tour.student_interest_level,
            },
            action_url=f"/dashboard/landlord/tours/{tour.id}"
        )
    
    @staticmethod
    def notify_application_submitted(recommendation) -> AgentNotification:
        """
        Notify agent when application is submitted.
        Validates: Requirements 3.1, 9.3
        """
        return NotificationService.create_notification(
            recipient=recommendation.agent,
            notification_type='application_submitted',
            title=f"New Application: {recommendation.property.name}",
            message=f"A new application for {recommendation.property.name} requires your review.",
            property_obj=recommendation.property,
            recommendation=recommendation,
            metadata={
                'booking_id': str(recommendation.booking.id),
                'student_id': str(recommendation.booking.student.id),
                'student_name': recommendation.booking.student.get_full_name(),
            },
            action_url=f"/dashboard/agent/applications/{recommendation.booking.id}"
        )
    
    @staticmethod
    def notify_recommendation_submitted(recommendation) -> AgentNotification:
        """
        Notify landlord when agent submits recommendation.
        Validates: Requirements 3.4, 9.4
        """
        return NotificationService.create_notification(
            recipient=recommendation.property.landlord,
            notification_type='recommendation_submitted',
            title=f"Agent Recommendation: {recommendation.property.name}",
            message=f"{recommendation.agent.get_full_name()} has submitted a recommendation to {recommendation.recommendation} the application for {recommendation.property.name}.",
            property_obj=recommendation.property,
            recommendation=recommendation,
            metadata={
                'agent_id': str(recommendation.agent.id),
                'agent_name': recommendation.agent.get_full_name(),
                'recommendation': recommendation.recommendation,
                'rating': recommendation.rating,
                'is_final_decision': recommendation.is_final_decision,
                'override_deadline': recommendation.override_deadline.isoformat() if recommendation.override_deadline else None,
            },
            action_url=f"/dashboard/landlord/applications/{recommendation.booking.id}"
        )
    
    @staticmethod
    def notify_decision_overridden(recommendation, overridden_by) -> List[AgentNotification]:
        """
        Notify agent and student when landlord overrides decision.
        Validates: Requirements 6.3, 9.7
        """
        notifications = []
        
        # Notify agent
        notifications.append(
            NotificationService.create_notification(
                recipient=recommendation.agent,
                notification_type='decision_overridden',
                title=f"Decision Overridden: {recommendation.property.name}",
                message=f"Your recommendation for {recommendation.property.name} has been overridden by {overridden_by.get_full_name()}.",
                property_obj=recommendation.property,
                recommendation=recommendation,
                metadata={
                    'landlord_id': str(overridden_by.id),
                    'landlord_name': overridden_by.get_full_name(),
                    'original_recommendation': recommendation.recommendation,
                },
                action_url=f"/dashboard/agent/applications/{recommendation.booking.id}"
            )
        )
        
        # Notify student
        notifications.append(
            NotificationService.create_notification(
                recipient=recommendation.booking.student,
                notification_type='decision_overridden',
                title=f"Application Status Updated: {recommendation.property.name}",
                message=f"Your application for {recommendation.property.name} has been reviewed by the landlord.",
                property_obj=recommendation.property,
                recommendation=recommendation,
                metadata={
                    'booking_id': str(recommendation.booking.id),
                },
                action_url=f"/dashboard/student/bookings/{recommendation.booking.id}"
            )
        )
        
        return notifications
    
    @staticmethod
    def notify_override_period_expiring(recommendation) -> AgentNotification:
        """
        Notify landlord when override period is about to expire (1 hour remaining).
        Validates: Requirements 9.8
        """
        return NotificationService.create_notification(
            recipient=recommendation.property.landlord,
            notification_type='override_period_expiring',
            title=f"Override Period Expiring: {recommendation.property.name}",
            message=f"The override period for the application at {recommendation.property.name} expires in 1 hour. Review the agent's recommendation if you wish to override it.",
            property_obj=recommendation.property,
            recommendation=recommendation,
            metadata={
                'agent_id': str(recommendation.agent.id),
                'agent_name': recommendation.agent.get_full_name(),
                'recommendation': recommendation.recommendation,
                'override_deadline': recommendation.override_deadline.isoformat() if recommendation.override_deadline else None,
            },
            action_url=f"/dashboard/landlord/applications/{recommendation.booking.id}"
        )
    
    @staticmethod
    def notify_maintenance_reported(maintenance_request) -> List[AgentNotification]:
        """
        Notify agent or landlord when maintenance is reported.
        Validates: Requirements 4.1, 9.5
        """
        notifications = []
        
        # Determine who should receive the notification
        if maintenance_request.assigned_agent:
            # Agent assigned - notify agent
            notifications.append(
                NotificationService.create_notification(
                    recipient=maintenance_request.assigned_agent,
                    notification_type='maintenance_reported',
                    title=f"New Maintenance Request: {maintenance_request.listing.title}",
                    message=f"A new maintenance request has been reported for {maintenance_request.listing.title}. Please review and coordinate the repair.",
                    property_obj=maintenance_request.property if hasattr(maintenance_request, 'property') else None,
                    maintenance_request=maintenance_request,
                    metadata={
                        'tenant_id': str(maintenance_request.tenant.id),
                        'tenant_name': maintenance_request.tenant.get_full_name(),
                        'issue': maintenance_request.issue,
                    },
                    action_url=f"/dashboard/agent/maintenance/{maintenance_request.id}"
                )
            )
        else:
            # No agent - notify landlord
            notifications.append(
                NotificationService.create_notification(
                    recipient=maintenance_request.listing.landlord,
                    notification_type='maintenance_reported',
                    title=f"New Maintenance Request: {maintenance_request.listing.title}",
                    message=f"A new maintenance request has been reported for {maintenance_request.listing.title}.",
                    property_obj=maintenance_request.property if hasattr(maintenance_request, 'property') else None,
                    maintenance_request=maintenance_request,
                    metadata={
                        'tenant_id': str(maintenance_request.tenant.id),
                        'tenant_name': maintenance_request.tenant.get_full_name(),
                        'issue': maintenance_request.issue,
                    },
                    action_url=f"/dashboard/landlord/maintenance/{maintenance_request.id}"
                )
            )
        
        return notifications
    
    @staticmethod
    def notify_maintenance_updated(maintenance_request) -> AgentNotification:
        """
        Notify landlord when agent updates maintenance request.
        Validates: Requirements 4.8, 9.5
        """
        return NotificationService.create_notification(
            recipient=maintenance_request.listing.landlord,
            notification_type='maintenance_updated',
            title=f"Maintenance Update: {maintenance_request.listing.title}",
            message=f"The maintenance request for {maintenance_request.listing.title} has been updated by {maintenance_request.assigned_agent.get_full_name() if maintenance_request.assigned_agent else 'the agent'}.",
            property_obj=maintenance_request.property if hasattr(maintenance_request, 'property') else None,
            maintenance_request=maintenance_request,
            metadata={
                'agent_id': str(maintenance_request.assigned_agent.id) if maintenance_request.assigned_agent else None,
                'agent_name': maintenance_request.assigned_agent.get_full_name() if maintenance_request.assigned_agent else None,
                'status': maintenance_request.status,
            },
            action_url=f"/dashboard/landlord/maintenance/{maintenance_request.id}"
        )
    
    @staticmethod
    def notify_inspection_scheduled(inspection) -> AgentNotification:
        """
        Notify tenant when inspection is scheduled (24h advance notice).
        Validates: Requirements 5.2, 9.6
        """
        return NotificationService.create_notification(
            recipient=inspection.tenant,
            notification_type='inspection_scheduled',
            title=f"Inspection Scheduled: {inspection.property.name}",
            message=f"An inspection of your unit at {inspection.property.name} has been scheduled for {inspection.scheduled_date.strftime('%B %d, %Y at %I:%M %p')}.",
            property_obj=inspection.property,
            inspection=inspection,
            metadata={
                'agent_id': str(inspection.agent.id),
                'agent_name': inspection.agent.get_full_name(),
                'inspection_type': inspection.inspection_type,
                'scheduled_date': inspection.scheduled_date.isoformat(),
            },
            action_url=f"/dashboard/student/inspections/{inspection.id}"
        )
    
    @staticmethod
    def notify_inspection_completed(inspection) -> AgentNotification:
        """
        Notify landlord when inspection is completed.
        Validates: Requirements 5.7, 9.6
        """
        return NotificationService.create_notification(
            recipient=inspection.property.landlord,
            notification_type='inspection_completed',
            title=f"Inspection Completed: {inspection.property.name}",
            message=f"An inspection of {inspection.property.name} has been completed by {inspection.agent.get_full_name()}. Review the inspection report.",
            property_obj=inspection.property,
            inspection=inspection,
            metadata={
                'agent_id': str(inspection.agent.id),
                'agent_name': inspection.agent.get_full_name(),
                'inspection_type': inspection.inspection_type,
                'completed_date': inspection.completed_date.isoformat() if inspection.completed_date else None,
            },
            action_url=f"/dashboard/landlord/inspections/{inspection.id}"
        )
    
    @staticmethod
    def get_unread_count(user) -> int:
        """Get count of unread notifications for a user"""
        return AgentNotification.objects.filter(
            recipient=user,
            is_read=False
        ).count()
    
    @staticmethod
    def mark_all_as_read(user) -> int:
        """Mark all notifications as read for a user"""
        return AgentNotification.objects.filter(
            recipient=user,
            is_read=False
        ).update(
            is_read=True,
            read_at=timezone.now()
        )

"""
Management command to send override period reminder notifications.

This command checks for AgentRecommendations where:
1. is_final_decision = True (agent has full delegation)
2. override_deadline is within 1 hour from now
3. landlord_overridden = False (landlord hasn't overridden)
4. The associated booking is still pending
5. No reminder has been sent yet (tracked in details field)

For each recommendation approaching expiry, it sends a reminder notification
to the landlord with details about the pending decision and time remaining.

This command is designed to be run as a Celery periodic task every 15 minutes
to ensure timely delivery of reminders.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction
from datetime import timedelta
from agents.models import AgentRecommendation, AuditLog
from agents.notifications import NotificationService
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Send reminder notifications for override periods expiring within 1 hour'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what reminders would be sent without actually sending them',
        )
        parser.add_argument(
            '--reminder-window',
            type=int,
            default=60,
            help='Minutes before expiry to send reminder (default: 60)',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        reminder_window_minutes = options['reminder_window']
        
        if dry_run:
            self.stdout.write(
                self.style.WARNING('DRY RUN MODE - No reminders will be sent')
            )

        # Calculate the time window for reminders
        now = timezone.now()
        reminder_cutoff = now + timedelta(minutes=reminder_window_minutes)

        # Find recommendations that need reminders
        # We look for recommendations where:
        # 1. Override deadline is between now and reminder_cutoff
        # 2. No reminder has been sent yet
        # 3. Still pending and not overridden
        recommendations_needing_reminders = AgentRecommendation.objects.filter(
            is_final_decision=True,
            override_deadline__gt=now,
            override_deadline__lte=reminder_cutoff,
            landlord_overridden=False,
            booking__status='pending'
        ).select_related('booking', 'agent', 'property', 'booking__listing')

        if not recommendations_needing_reminders.exists():
            self.stdout.write(
                self.style.SUCCESS('No override period reminders needed.')
            )
            return

        reminder_count = 0
        error_count = 0

        for recommendation in recommendations_needing_reminders:
            try:
                # Check if reminder has already been sent
                # We check the audit log for a reminder entry for this recommendation
                reminder_already_sent = AuditLog.objects.filter(
                    action='override_reminder_sent',
                    details__recommendation_id=str(recommendation.id)
                ).exists()

                if reminder_already_sent:
                    continue

                with transaction.atomic():
                    if dry_run:
                        time_remaining = recommendation.override_deadline - now
                        hours = int(time_remaining.total_seconds() // 3600)
                        minutes = int((time_remaining.total_seconds() % 3600) // 60)
                        
                        self.stdout.write(
                            f'Would send reminder: {recommendation.booking} - '
                            f'{recommendation.recommendation} by {recommendation.agent.get_full_name()} '
                            f'(expires in {hours}h {minutes}m)'
                        )
                        reminder_count += 1
                        continue

                    # Calculate time remaining
                    time_remaining = recommendation.override_deadline - now
                    hours = int(time_remaining.total_seconds() // 3600)
                    minutes = int((time_remaining.total_seconds() % 3600) // 60)
                    
                    if hours > 0:
                        time_str = f"{hours} hour{'s' if hours != 1 else ''} and {minutes} minute{'s' if minutes != 1 else ''}"
                    else:
                        time_str = f"{minutes} minute{'s' if minutes != 1 else ''}"

                    # Prepare notification message
                    booking = recommendation.booking
                    listing = booking.listing
                    student_name = booking.student.get_full_name()
                    agent_name = recommendation.agent.get_full_name()
                    property_name = recommendation.property.name
                    
                    notification_title = 'Override Period Expiring Soon'
                    notification_message = (
                        f'REMINDER: The override period for {student_name}\'s application to '
                        f'{listing.title} in {property_name} expires in {time_str}. '
                        f'Agent {agent_name} has recommended to {recommendation.recommendation} this application. '
                        f'If you do not take action, the agent\'s decision will be finalized automatically.'
                    )

                    # Send notification to landlord
                    NotificationService.create_notification(
                        recipient=listing.landlord,
                        notification_type='override_period_expiring',
                        title=notification_title,
                        message=notification_message,
                        property_obj=recommendation.property,
                        recommendation=recommendation,
                        metadata={
                            'booking_id': str(booking.id),
                            'agent_id': str(recommendation.agent.id),
                            'agent_recommendation': recommendation.recommendation,
                            'override_deadline': recommendation.override_deadline.isoformat(),
                            'time_remaining_minutes': int(time_remaining.total_seconds() // 60),
                            'reminder_type': 'one_hour_warning',
                        },
                        action_url=f"/dashboard/landlord/applications/{booking.id}"
                    )

                    # Create audit log entry for the reminder
                    AuditLog.objects.create(
                        user=listing.landlord,  # The user who should receive the reminder
                        action='override_reminder_sent',
                        property=recommendation.property,
                        details={
                            'recommendation_id': str(recommendation.id),
                            'booking_id': str(booking.id),
                            'agent_id': str(recommendation.agent.id),
                            'agent_recommendation': recommendation.recommendation,
                            'override_deadline': recommendation.override_deadline.isoformat(),
                            'time_remaining_minutes': int(time_remaining.total_seconds() // 60),
                            'reminder_sent_at': now.isoformat(),
                        }
                    )

                    reminder_count += 1
                    self.stdout.write(
                        self.style.SUCCESS(
                            f'Sent reminder: {booking} - {recommendation.recommendation} '
                            f'by {agent_name} (expires in {time_str})'
                        )
                    )

            except Exception as e:
                error_count += 1
                logger.error(f'Error sending reminder for recommendation {recommendation.id}: {e}')
                self.stdout.write(
                    self.style.ERROR(
                        f'Error sending reminder for recommendation {recommendation.id}: {e}'
                    )
                )

        # Summary
        if dry_run:
            self.stdout.write(
                self.style.SUCCESS(
                    f'DRY RUN COMPLETE: Would send {reminder_count} override period reminders'
                )
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f'Sent {reminder_count} override period reminders'
                )
            )
            
        if error_count > 0:
            self.stdout.write(
                self.style.ERROR(f'Encountered {error_count} errors')
            )
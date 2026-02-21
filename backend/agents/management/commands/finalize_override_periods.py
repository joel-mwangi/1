"""
Management command to finalize expired override periods.

This command checks for AgentRecommendations where:
1. is_final_decision = True (agent has full delegation)
2. override_deadline has passed
3. landlord_overridden = False (landlord hasn't overridden)
4. The associated booking is still pending

For each expired override period, it finalizes the agent's decision by:
- Updating the booking status based on the agent's recommendation
- Logging the action in the audit log
- Sending notifications to relevant parties

This command is designed to be run as a Celery periodic task every hour.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction
from agents.models import AgentRecommendation, AuditLog
from listings.models import Booking
from agents.notifications import NotificationService
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Finalize expired override periods for agent recommendations'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be finalized without making changes',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        
        if dry_run:
            self.stdout.write(
                self.style.WARNING('DRY RUN MODE - No changes will be made')
            )

        # Find expired override periods
        now = timezone.now()
        expired_recommendations = AgentRecommendation.objects.filter(
            is_final_decision=True,
            override_deadline__lt=now,
            landlord_overridden=False,
            booking__status='pending'  # Only process pending bookings
        ).select_related('booking', 'agent', 'property')

        if not expired_recommendations.exists():
            self.stdout.write(
                self.style.SUCCESS('No expired override periods found.')
            )
            return

        finalized_count = 0
        error_count = 0

        for recommendation in expired_recommendations:
            try:
                with transaction.atomic():
                    if dry_run:
                        self.stdout.write(
                            f'Would finalize: {recommendation.booking} - '
                            f'{recommendation.recommendation} by {recommendation.agent.get_full_name()}'
                        )
                        finalized_count += 1
                        continue

                    # Finalize the booking based on agent's recommendation
                    booking = recommendation.booking
                    old_status = booking.status

                    if recommendation.recommendation == 'approve':
                        booking.status = 'approved'
                        booking.approved_at = now
                        action_type = 'application_approved'
                        notification_message = f'Your application for {booking.listing.title} has been automatically approved after the override period expired.'
                    else:  # reject
                        booking.status = 'rejected'
                        booking.rejected_at = now
                        action_type = 'application_rejected'
                        notification_message = f'Your application for {booking.listing.title} has been automatically rejected after the override period expired.'

                    booking.save()

                    # Create audit log entry
                    AuditLog.objects.create(
                        user=recommendation.agent,
                        action='override_period_expired',
                        property=recommendation.property,
                        details={
                            'booking_id': str(booking.id),
                            'recommendation_id': str(recommendation.id),
                            'agent_recommendation': recommendation.recommendation,
                            'old_booking_status': old_status,
                            'new_booking_status': booking.status,
                            'override_deadline': recommendation.override_deadline.isoformat(),
                            'finalized_at': now.isoformat(),
                        }
                    )

                    # Send notification to student
                    try:
                        NotificationService.create_notification(
                            recipient=booking.student,
                            notification_type='application_approved' if recommendation.recommendation == 'approve' else 'application_rejected',
                            title='Application Status Update',
                            message=notification_message,
                            property_obj=recommendation.property,
                            recommendation=recommendation,
                            metadata={
                                'booking_id': str(booking.id),
                                'finalized_automatically': True,
                                'override_deadline_expired': True,
                            },
                            action_url=f"/dashboard/student/bookings/{booking.id}"
                        )
                    except Exception as e:
                        logger.warning(f'Failed to send notification to student {booking.student.id}: {e}')

                    # Send notification to landlord
                    try:
                        NotificationService.create_notification(
                            recipient=booking.listing.landlord,
                            notification_type='override_period_expiring',
                            title='Override Period Expired',
                            message=f'The override period for {booking.student.get_full_name()}\'s application to {booking.listing.title} has expired. Agent recommendation ({recommendation.recommendation}) has been finalized.',
                            property_obj=recommendation.property,
                            recommendation=recommendation,
                            metadata={
                                'booking_id': str(booking.id),
                                'agent_recommendation': recommendation.recommendation,
                                'finalized_automatically': True,
                            },
                            action_url=f"/dashboard/landlord/applications/{booking.id}"
                        )
                    except Exception as e:
                        logger.warning(f'Failed to send notification to landlord {booking.listing.landlord.id}: {e}')

                    finalized_count += 1
                    self.stdout.write(
                        self.style.SUCCESS(
                            f'Finalized: {booking} - {recommendation.recommendation} '
                            f'by {recommendation.agent.get_full_name()}'
                        )
                    )

            except Exception as e:
                error_count += 1
                logger.error(f'Error finalizing recommendation {recommendation.id}: {e}')
                self.stdout.write(
                    self.style.ERROR(
                        f'Error finalizing recommendation {recommendation.id}: {e}'
                    )
                )

        # Summary
        if dry_run:
            self.stdout.write(
                self.style.SUCCESS(
                    f'DRY RUN COMPLETE: Would finalize {finalized_count} override periods'
                )
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f'Finalized {finalized_count} override periods'
                )
            )
            
        if error_count > 0:
            self.stdout.write(
                self.style.ERROR(f'Encountered {error_count} errors')
            )
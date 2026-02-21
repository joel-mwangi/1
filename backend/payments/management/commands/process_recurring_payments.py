"""
Management command to process recurring payments.
Run this daily via cron job.
"""

from django.core.management.base import BaseCommand
import logging
from payments.services import ensure_due_rent_payments_for_all_active_bookings

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Create monthly rent payments for active bookings'

    def handle(self, *args, **options):
        created_count = ensure_due_rent_payments_for_all_active_bookings()

        self.stdout.write(
            self.style.SUCCESS(f"Successfully created {created_count} rent payments")
        )

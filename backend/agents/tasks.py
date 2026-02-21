"""
Celery tasks for the agent delegation system.

This module contains Celery tasks that wrap Django management commands
for periodic execution of override period management tasks.
"""

from celery import shared_task
from django.core.management import call_command
import logging

logger = logging.getLogger(__name__)


@shared_task(bind=True, name='agents.tasks.finalize_override_periods')
def finalize_override_periods(self):
    """
    Celery task to finalize expired override periods.
    
    This task runs the finalize_override_periods management command
    to automatically finalize agent decisions after the 24-hour
    override period has expired.
    
    Scheduled to run every hour.
    """
    try:
        logger.info("Starting finalize_override_periods task")
        call_command('finalize_override_periods')
        logger.info("Completed finalize_override_periods task successfully")
        return "finalize_override_periods completed successfully"
    except Exception as exc:
        logger.error(f"Error in finalize_override_periods task: {exc}")
        # Retry the task up to 3 times with exponential backoff
        raise self.retry(exc=exc, countdown=60, max_retries=3)


@shared_task(bind=True, name='agents.tasks.send_override_reminders')
def send_override_reminders(self):
    """
    Celery task to send override period reminder notifications.
    
    This task runs the send_override_reminders management command
    to send reminder notifications to landlords when override
    periods are about to expire (within 1 hour).
    
    Scheduled to run every 15 minutes.
    """
    try:
        logger.info("Starting send_override_reminders task")
        call_command('send_override_reminders')
        logger.info("Completed send_override_reminders task successfully")
        return "send_override_reminders completed successfully"
    except Exception as exc:
        logger.error(f"Error in send_override_reminders task: {exc}")
        # Retry the task up to 3 times with exponential backoff
        raise self.retry(exc=exc, countdown=30, max_retries=3)


@shared_task(name='agents.tasks.test_task')
def test_task():
    """
    Simple test task to verify Celery is working correctly.
    
    This task can be used to test the Celery configuration
    and ensure tasks are being executed properly.
    """
    logger.info("Test task executed successfully")
    return "Test task completed"
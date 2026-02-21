"""
Celery configuration for homebase_backend project.

This module configures Celery for handling background tasks and periodic tasks
including override period management for the agent delegation system.
"""

import os
from celery import Celery
from django.conf import settings

# Set the default Django settings module for the 'celery' program.
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'homebase_backend.settings')

app = Celery('homebase_backend')

# Using a string here means the worker doesn't have to serialize
# the configuration object to child processes.
# - namespace='CELERY' means all celery-related configuration keys
#   should have a `CELERY_` prefix.
app.config_from_object('django.conf:settings', namespace='CELERY')

# Load task modules from all registered Django apps.
app.autodiscover_tasks()

# Configure periodic tasks for agent delegation system
app.conf.beat_schedule = {
    'finalize-override-periods': {
        'task': 'agents.tasks.finalize_override_periods',
        'schedule': 60.0 * 60.0,  # Run every hour (3600 seconds)
        'options': {
            'expires': 30.0 * 60.0,  # Task expires after 30 minutes if not executed
        }
    },
    'send-override-reminders': {
        'task': 'agents.tasks.send_override_reminders',
        'schedule': 15.0 * 60.0,  # Run every 15 minutes (900 seconds)
        'options': {
            'expires': 10.0 * 60.0,  # Task expires after 10 minutes if not executed
        }
    },
}

# Set timezone for beat scheduler
app.conf.timezone = 'UTC'

@app.task(bind=True)
def debug_task(self):
    """Debug task for testing Celery configuration"""
    return f'Request: {self.request!r}'
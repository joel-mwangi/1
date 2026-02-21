"""
Management command to set up Celery periodic tasks in the database.

This command creates the periodic tasks for override period management
in the django-celery-beat database tables. This is useful for initial
setup or when tasks need to be recreated.
"""

from django.core.management.base import BaseCommand
from django_celery_beat.models import PeriodicTask, IntervalSchedule
import json


class Command(BaseCommand):
    help = 'Set up Celery periodic tasks for agent delegation system'

    def add_arguments(self, parser):
        parser.add_argument(
            '--recreate',
            action='store_true',
            help='Delete existing tasks and recreate them',
        )

    def handle(self, *args, **options):
        recreate = options['recreate']

        if recreate:
            self.stdout.write('Deleting existing periodic tasks...')
            PeriodicTask.objects.filter(
                name__in=[
                    'Finalize Override Periods',
                    'Send Override Reminders'
                ]
            ).delete()

        # Create interval schedules
        hourly_schedule, created = IntervalSchedule.objects.get_or_create(
            every=1,
            period=IntervalSchedule.HOURS,
        )
        if created:
            self.stdout.write(
                self.style.SUCCESS('Created hourly interval schedule')
            )

        fifteen_minute_schedule, created = IntervalSchedule.objects.get_or_create(
            every=15,
            period=IntervalSchedule.MINUTES,
        )
        if created:
            self.stdout.write(
                self.style.SUCCESS('Created 15-minute interval schedule')
            )

        # Create periodic tasks
        finalize_task, created = PeriodicTask.objects.get_or_create(
            name='Finalize Override Periods',
            defaults={
                'task': 'agents.tasks.finalize_override_periods',
                'interval': hourly_schedule,
                'enabled': True,
                'description': 'Automatically finalize agent decisions after 24-hour override period expires',
            }
        )
        if created:
            self.stdout.write(
                self.style.SUCCESS('Created "Finalize Override Periods" periodic task')
            )
        else:
            self.stdout.write('Periodic task "Finalize Override Periods" already exists')

        reminder_task, created = PeriodicTask.objects.get_or_create(
            name='Send Override Reminders',
            defaults={
                'task': 'agents.tasks.send_override_reminders',
                'interval': fifteen_minute_schedule,
                'enabled': True,
                'description': 'Send reminder notifications 1 hour before override period expires',
            }
        )
        if created:
            self.stdout.write(
                self.style.SUCCESS('Created "Send Override Reminders" periodic task')
            )
        else:
            self.stdout.write('Periodic task "Send Override Reminders" already exists')

        self.stdout.write(
            self.style.SUCCESS(
                '\nCelery periodic tasks setup complete!\n\n'
                'To start the services:\n'
                '1. Start Redis server: redis-server\n'
                '2. Start Celery worker: celery -A homebase_backend worker --loglevel=info\n'
                '3. Start Celery beat: celery -A homebase_backend beat --loglevel=info --scheduler django_celery_beat.schedulers:DatabaseScheduler\n'
            )
        )
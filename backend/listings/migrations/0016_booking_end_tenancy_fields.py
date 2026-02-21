from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0015_booking_move_in_at"),
    ]

    operations = [
        migrations.AddField(
            model_name="booking",
            name="end_request_status",
            field=models.CharField(
                choices=[
                    ("none", "None"),
                    ("requested", "Requested"),
                    ("approved", "Approved"),
                    ("declined", "Declined"),
                ],
                default="none",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="booking",
            name="move_out_date",
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="booking",
            name="notice_submitted_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0014_maintenancerequest_scheduled_at"),
    ]

    operations = [
        migrations.AddField(
            model_name="booking",
            name="move_in_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]

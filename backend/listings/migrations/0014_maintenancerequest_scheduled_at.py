from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0013_listing_lease_term_default_month_to_month"),
    ]

    operations = [
        migrations.AddField(
            model_name="maintenancerequest",
            name="scheduled_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]

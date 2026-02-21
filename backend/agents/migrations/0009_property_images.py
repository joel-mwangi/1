from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("agents", "0008_auditlog"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="images",
            field=models.JSONField(blank=True, default=list),
        ),
    ]

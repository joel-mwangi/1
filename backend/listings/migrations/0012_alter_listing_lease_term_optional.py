from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0011_remove_listing_title"),
    ]

    operations = [
        migrations.AlterField(
            model_name="listing",
            name="lease_term",
            field=models.CharField(
                blank=True,
                choices=[
                    ("month-to-month", "Month to Month"),
                    ("6-months", "6 Months"),
                    ("12-months", "12 Months"),
                    ("24-months", "24 Months"),
                ],
                max_length=50,
                null=True,
            ),
        ),
    ]


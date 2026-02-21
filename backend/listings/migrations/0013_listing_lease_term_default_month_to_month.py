from django.db import migrations, models


def set_default_lease_term(apps, schema_editor):
    Listing = apps.get_model("listings", "Listing")
    Listing.objects.filter(lease_term__isnull=True).update(lease_term="month-to-month")
    Listing.objects.filter(lease_term="").update(lease_term="month-to-month")


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0012_alter_listing_lease_term_optional"),
    ]

    operations = [
        migrations.RunPython(set_default_lease_term, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="listing",
            name="lease_term",
            field=models.CharField(
                choices=[
                    ("month-to-month", "Month to Month"),
                    ("6-months", "6 Months"),
                    ("12-months", "12 Months"),
                    ("24-months", "24 Months"),
                ],
                default="month-to-month",
                max_length=50,
            ),
        ),
    ]


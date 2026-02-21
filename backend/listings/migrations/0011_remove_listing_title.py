from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0010_listing_unit_type"),
    ]

    operations = [
        migrations.RemoveField(
            model_name="listing",
            name="title",
        ),
    ]


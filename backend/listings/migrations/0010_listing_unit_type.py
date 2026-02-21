from django.db import migrations, models


def populate_unit_type(apps, schema_editor):
    Listing = apps.get_model("listings", "Listing")
    mapping = {
        "studio": "studio",
        "apartment": "apartment_1br",
        "house": "townhouse_unit",
        "room": "private_room",
        "duplex": "duplex",
    }

    for listing in Listing.objects.all():
        listing.unit_type = mapping.get(listing.property_type, "studio")
        listing.save(update_fields=["unit_type"])


def reverse_unit_type(apps, schema_editor):
    Listing = apps.get_model("listings", "Listing")
    reverse_mapping = {
        "studio": "studio",
        "apartment_1br": "apartment",
        "apartment_2br": "apartment",
        "apartment_3br_plus": "apartment",
        "private_room": "room",
        "shared_room": "room",
        "ensuite_room": "room",
        "duplex": "duplex",
        "townhouse_unit": "house",
    }

    for listing in Listing.objects.all():
        listing.property_type = reverse_mapping.get(listing.unit_type, "apartment")
        listing.save(update_fields=["property_type"])


class Migration(migrations.Migration):

    dependencies = [
        ("listings", "0009_maintenancerequest_agent_inspection_photos_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="listing",
            name="unit_type",
            field=models.CharField(
                choices=[
                    ("studio", "Studio"),
                    ("apartment_1br", "1BR Apartment"),
                    ("apartment_2br", "2BR Apartment"),
                    ("apartment_3br_plus", "3BR+ Apartment"),
                    ("private_room", "Private Room"),
                    ("shared_room", "Shared Room"),
                    ("ensuite_room", "Ensuite Room"),
                    ("duplex", "Duplex"),
                    ("townhouse_unit", "Townhouse Unit"),
                ],
                default="studio",
                max_length=50,
            ),
        ),
        migrations.RunPython(populate_unit_type, reverse_unit_type),
    ]

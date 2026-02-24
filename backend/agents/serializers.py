from rest_framework import serializers
from django.conf import settings
import os

from .models import Property, PropertyTour
from listings.models import Listing
from users.serializers import UserSerializer


class PropertySerializer(serializers.ModelSerializer):
    """Serializer for Property model"""
    landlord_name = serializers.CharField(source='landlord.get_full_name', read_only=True)
    landlord_email = serializers.EmailField(source='landlord.email', read_only=True)
    images = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    units_count = serializers.SerializerMethodField()
    occupied_units = serializers.SerializerMethodField()
    available_units = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            'id', 'landlord', 'landlord_name', 'landlord_email',
            'name', 'property_number', 'address', 'city', 'region',
            'property_type', 'total_units', 'units_count', 'occupied_units', 'available_units',
            'description', 'images', 'cover_image', 'is_active',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'landlord', 'landlord_name', 'landlord_email']

    def get_images(self, obj):
        request = self.context.get('request')
        images = obj.images or []
        if request:
            return [request.build_absolute_uri(image) for image in images]
        return images

    def get_cover_image(self, obj):
        images = self.get_images(obj)
        return images[0] if images else None

    def get_units_count(self, obj):
        return obj.units.count()

    def get_occupied_units(self, obj):
        # Occupied unit means the unit/listing is currently booked.
        return obj.units.filter(status='booked').count()

    def get_available_units(self, obj):
        return obj.units.filter(status='available').count()

    def create(self, validated_data):
        uploaded_images = self.context['request'].FILES.getlist('images[]')
        property_obj = super().create(validated_data)
        if uploaded_images:
            image_urls = self.save_images(uploaded_images, property_obj.id)
            property_obj.images = image_urls
            property_obj.save()
        return property_obj

    def update(self, instance, validated_data):
        uploaded_images = self.context['request'].FILES.getlist('images[]')
        current_images = instance.images or []
        property_obj = super().update(instance, validated_data)
        if uploaded_images:
            image_urls = self.save_images(uploaded_images, property_obj.id)
            current_images = current_images + image_urls
            property_obj.images = current_images
            property_obj.save()
        return property_obj

    def save_images(self, images_data, property_id):
        image_urls = []
        for image in images_data:
            upload_dir = os.path.join(settings.MEDIA_ROOT, 'property_images', str(property_id))
            os.makedirs(upload_dir, exist_ok=True)

            file_path = os.path.join(upload_dir, image.name)
            with open(file_path, 'wb+') as destination:
                for chunk in image.chunks():
                    destination.write(chunk)

            image_url = f"{settings.MEDIA_URL}property_images/{property_id}/{image.name}"
            image_urls.append(image_url)
        return image_urls


class PropertyTourSerializer(serializers.ModelSerializer):
    """Serializer for PropertyTour model with nested details"""
    class TourListingSummarySerializer(serializers.ModelSerializer):
        parent_property_name = serializers.CharField(source='parent_property.name', read_only=True)
        unit_type_display = serializers.CharField(source='get_unit_type_display', read_only=True)
        images = serializers.SerializerMethodField()
        cover_image = serializers.SerializerMethodField()

        def get_images(self, obj):
            request = self.context.get('request')
            images = obj.images or []
            absolute_images = []
            for image in images:
                if not image:
                    continue
                if image.startswith('http://') or image.startswith('https://'):
                    absolute_images.append(image)
                elif image.startswith('/media/'):
                    absolute_images.append(request.build_absolute_uri(image) if request else image)
                else:
                    media_path = f"/media/{image}"
                    absolute_images.append(request.build_absolute_uri(media_path) if request else media_path)
            return absolute_images

        def get_cover_image(self, obj):
            images = self.get_images(obj)
            return images[0] if images else None

        class Meta:
            model = Listing
            fields = [
                'id',
                'title',
                'unit_number',
                'unit_type',
                'unit_type_display',
                'images',
                'cover_image',
                'status',
                'parent_property',
                'parent_property_name',
            ]

    property_details = PropertySerializer(source='property', read_only=True)
    listing_details = TourListingSummarySerializer(source='listing', read_only=True)
    student_details = UserSerializer(source='student', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    interest_level_display = serializers.CharField(source='get_student_interest_level_display', read_only=True)

    class Meta:
        model = PropertyTour
        fields = [
            'id', 'property', 'property_details', 'listing', 'listing_details',
            'student', 'student_details',
            'requested_dates', 'scheduled_date', 'status', 'status_display',
            'tour_notes', 'student_interest_level', 'interest_level_display',
            'units_shown', 'created_at', 'completed_at'
        ]
        read_only_fields = ['id', 'student', 'created_at', 'completed_at']


class PropertyTourCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating PropertyTour requests (student)"""

    class Meta:
        model = PropertyTour
        fields = ['property', 'listing', 'requested_dates']

    def validate(self, data):
        requested_dates = data.get('requested_dates') or []
        if not requested_dates:
            raise serializers.ValidationError({'requested_dates': 'At least one preferred date is required'})
        return data


class PropertyTourScheduleSerializer(serializers.ModelSerializer):
    """Serializer for scheduling tours (landlord/admin)"""

    class Meta:
        model = PropertyTour
        fields = ['scheduled_date', 'status']


class PropertyTourCompleteSerializer(serializers.ModelSerializer):
    """Serializer for completing tours with notes (landlord/admin)"""

    class Meta:
        model = PropertyTour
        fields = ['status', 'tour_notes', 'student_interest_level', 'units_shown', 'completed_at']

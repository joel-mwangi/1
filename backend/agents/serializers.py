from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.conf import settings
import os
from .models import Property, PropertyAgent, PropertyTour, AgentRecommendation, PropertyInspection, AgentCommission
from .notifications import AgentNotification

User = get_user_model()


class PropertySerializer(serializers.ModelSerializer):
    """Serializer for Property model"""
    landlord_name = serializers.CharField(source='landlord.get_full_name', read_only=True)
    landlord_email = serializers.EmailField(source='landlord.email', read_only=True)
    images = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    
    class Meta:
        model = Property
        fields = [
            'id', 'landlord', 'landlord_name', 'landlord_email',
            'name', 'property_number', 'address', 'city', 'region',
            'property_type', 'total_units', 'description', 'images', 'cover_image', 'is_active',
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


class AgentUserSerializer(serializers.ModelSerializer):
    """Nested serializer for agent user details"""
    name = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = ['id', 'email', 'first_name', 'last_name', 'name', 'phone']
        read_only_fields = ['id', 'email', 'first_name', 'last_name', 'name', 'phone']
    
    def get_name(self, obj):
        return obj.get_full_name() or obj.email


class PropertyAgentSerializer(serializers.ModelSerializer):
    """Serializer for PropertyAgent model with nested details"""
    property_details = PropertySerializer(source='property', read_only=True)
    agent_details = AgentUserSerializer(source='agent', read_only=True)
    landlord_name = serializers.CharField(source='landlord.get_full_name', read_only=True)
    landlord_email = serializers.EmailField(source='landlord.email', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    
    class Meta:
        model = PropertyAgent
        fields = [
            'id', 'landlord', 'landlord_name', 'landlord_email',
            'agent', 'agent_details', 'property', 'property_details',
            'commission_rate', 'status', 'status_display',
            'assigned_at', 'accepted_at', 'deactivated_at',
            'can_manage_tours', 'can_review_applications', 'can_approve_applications',
            'can_coordinate_maintenance', 'can_conduct_inspections'
        ]
        read_only_fields = [
            'id', 'landlord', 'assigned_at', 'accepted_at', 'deactivated_at',
            'landlord_name', 'landlord_email', 'property_details', 'agent_details',
            'status_display'
        ]
    
    def validate_commission_rate(self, value):
        """Validate commission rate is between 0 and 100"""
        if value is not None and (value < 0 or value > 100):
            raise serializers.ValidationError("Commission rate must be between 0 and 100")
        return value
    
    def validate(self, data):
        """Validate permission configuration"""
        # Check if at least one permission is enabled when creating
        if self.instance is None:  # Creating new assignment
            permissions = [
                data.get('can_manage_tours', True),
                data.get('can_review_applications', True),
                data.get('can_approve_applications', False),
                data.get('can_coordinate_maintenance', True),
                data.get('can_conduct_inspections', True)
            ]
            if not any(permissions):
                raise serializers.ValidationError(
                    "At least one permission must be enabled"
                )
        
        # Validate agent role
        if 'agent' in data:
            agent = data['agent']
            if agent.role != 'agent':
                raise serializers.ValidationError(
                    {"agent": "Selected user must have agent role"}
                )
        
        # Validate property ownership (landlord must own the property)
        if 'property' in data and hasattr(self.context.get('request'), 'user'):
            property_obj = data['property']
            request_user = self.context['request'].user
            if property_obj.landlord != request_user:
                raise serializers.ValidationError(
                    {"property": "You can only assign agents to your own properties"}
                )
        
        return data


class PropertyAgentCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating PropertyAgent assignments"""
    
    class Meta:
        model = PropertyAgent
        fields = [
            'agent', 'property', 'commission_rate',
            'can_manage_tours', 'can_review_applications', 'can_approve_applications',
            'can_coordinate_maintenance', 'can_conduct_inspections'
        ]
    
    def validate_commission_rate(self, value):
        """Validate commission rate is between 0 and 100"""
        if value is not None and (value < 0 or value > 100):
            raise serializers.ValidationError("Commission rate must be between 0 and 100")
        return value
    
    def validate(self, data):
        """Validate permission configuration and agent role"""
        # Check if at least one permission is enabled
        permissions = [
            data.get('can_manage_tours', True),
            data.get('can_review_applications', True),
            data.get('can_approve_applications', False),
            data.get('can_coordinate_maintenance', True),
            data.get('can_conduct_inspections', True)
        ]
        if not any(permissions):
            raise serializers.ValidationError(
                "At least one permission must be enabled"
            )
        
        # Validate agent role
        agent = data.get('agent')
        if agent and agent.role != 'agent':
            raise serializers.ValidationError(
                {"agent": "Selected user must have agent role"}
            )
        
        # Validate property ownership
        property_obj = data.get('property')
        if property_obj and hasattr(self.context.get('request'), 'user'):
            request_user = self.context['request'].user
            if property_obj.landlord != request_user:
                raise serializers.ValidationError(
                    {"property": "You can only assign agents to your own properties"}
                )

        # Prevent duplicate open invitation for same property+agent pair
        if property_obj and agent:
            duplicate_open_invite = PropertyAgent.objects.filter(
                property=property_obj,
                agent=agent,
                status__in=['pending', 'active']
            ).exists()
            if duplicate_open_invite:
                raise serializers.ValidationError(
                    {"agent": "This agent already has an open assignment for this property"}
                )
        
        # Check for existing active assignment
        if property_obj:
            existing = PropertyAgent.objects.filter(
                property=property_obj,
                status='active'
            ).exists()
            if existing:
                raise serializers.ValidationError(
                    {"property": "This property already has an active agent assignment"}
                )
        
        return data


class PropertyAgentUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating PropertyAgent permissions and commission"""
    
    class Meta:
        model = PropertyAgent
        fields = [
            'commission_rate',
            'can_manage_tours', 'can_review_applications', 'can_approve_applications',
            'can_coordinate_maintenance', 'can_conduct_inspections'
        ]
    
    def validate_commission_rate(self, value):
        """Validate commission rate is between 0 and 100"""
        if value is not None and (value < 0 or value > 100):
            raise serializers.ValidationError("Commission rate must be between 0 and 100")
        return value



class PropertyTourSerializer(serializers.ModelSerializer):
    """Serializer for PropertyTour model with nested details"""
    property_details = PropertySerializer(source='property', read_only=True)
    student_details = AgentUserSerializer(source='student', read_only=True)
    agent_details = AgentUserSerializer(source='agent', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    interest_level_display = serializers.CharField(source='get_student_interest_level_display', read_only=True)
    
    class Meta:
        model = PropertyTour
        fields = [
            'id', 'property', 'property_details', 'listing',
            'student', 'student_details', 'agent', 'agent_details',
            'requested_dates', 'scheduled_date', 'status', 'status_display',
            'tour_notes', 'student_interest_level', 'interest_level_display',
            'units_shown', 'created_at', 'completed_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'completed_at', 'property_details',
            'student_details', 'agent_details', 'status_display',
            'interest_level_display'
        ]
    
    def validate_requested_dates(self, value):
        """Validate requested_dates is a list"""
        if not isinstance(value, list):
            raise serializers.ValidationError("requested_dates must be a list")
        if len(value) == 0:
            raise serializers.ValidationError("At least one preferred date must be provided")
        return value
    
    def validate_scheduled_date(self, value):
        """Validate scheduled_date is in the future"""
        if value:
            from django.utils import timezone
            if value < timezone.now():
                raise serializers.ValidationError("Tour date must be in the future")
        return value
    
    def validate_student_interest_level(self, value):
        """Validate interest level is between 1 and 3"""
        if value is not None and (value < 1 or value > 3):
            raise serializers.ValidationError("Interest level must be between 1 and 3")
        return value


class PropertyTourCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating PropertyTour requests (student)"""
    
    class Meta:
        model = PropertyTour
        fields = ['property', 'listing', 'requested_dates']
        extra_kwargs = {
            'property': {'required': False, 'allow_null': True},
        }
    
    def validate_requested_dates(self, value):
        """Validate requested_dates is a list"""
        if not isinstance(value, list):
            raise serializers.ValidationError("requested_dates must be a list")
        if len(value) == 0:
            raise serializers.ValidationError("At least one preferred date must be provided")
        return value
    
    def validate(self, data):
        """Validate property and listing relationship"""
        property_obj = data.get('property')
        listing = data.get('listing')

        # Allow property to be inferred from selected listing/unit
        if not property_obj and listing:
            property_obj = listing.parent_property
            if property_obj:
                data['property'] = property_obj

        if not property_obj:
            raise serializers.ValidationError(
                {"property": "Property is required. Select a unit tied to a property or provide property."}
            )
        
        # If listing is provided, ensure it belongs to the property
        if listing and property_obj:
            if listing.parent_property != property_obj:
                raise serializers.ValidationError(
                    {"listing": "The selected unit does not belong to this property"}
                )

        # Prevent duplicate open tour requests by the same student.
        request = self.context.get('request')
        student = getattr(request, 'user', None)
        if student and getattr(student, 'is_authenticated', False):
            duplicate_qs = PropertyTour.objects.filter(
                student=student,
                status__in=['pending', 'scheduled']
            )

            if listing:
                if duplicate_qs.filter(listing=listing).exists():
                    raise serializers.ValidationError(
                        {"listing": "You already have an active tour request for this unit."}
                    )
            elif duplicate_qs.filter(property=property_obj, listing__isnull=True).exists():
                raise serializers.ValidationError(
                    {"property": "You already have an active tour request for this property."}
                )
        
        return data


class PropertyTourScheduleSerializer(serializers.ModelSerializer):
    """Serializer for scheduling tours (agent)"""
    
    class Meta:
        model = PropertyTour
        fields = ['scheduled_date', 'units_shown']
    
    def validate_scheduled_date(self, value):
        """Validate scheduled_date is in the future"""
        if value:
            from django.utils import timezone
            if value < timezone.now():
                raise serializers.ValidationError("Tour date must be in the future")
        return value


class PropertyTourCompleteSerializer(serializers.ModelSerializer):
    """Serializer for completing tours with notes (agent)"""
    
    class Meta:
        model = PropertyTour
        fields = ['tour_notes', 'student_interest_level', 'units_shown']
    
    def validate_student_interest_level(self, value):
        """Validate interest level is between 1 and 3"""
        if value is not None and (value < 1 or value > 3):
            raise serializers.ValidationError("Interest level must be between 1 and 3")
        return value
    
    def validate(self, data):
        """Ensure required fields are provided"""
        if not data.get('tour_notes'):
            raise serializers.ValidationError(
                {"tour_notes": "Tour notes are required when completing a tour"}
            )
        return data



class AgentRecommendationSerializer(serializers.ModelSerializer):
    """Serializer for AgentRecommendation model with nested details"""
    agent_details = AgentUserSerializer(source='agent', read_only=True)
    property_details = PropertySerializer(source='property', read_only=True)
    booking_details = serializers.SerializerMethodField()
    recommendation_display = serializers.CharField(source='get_recommendation_display', read_only=True)
    
    class Meta:
        model = AgentRecommendation
        fields = [
            'id', 'booking', 'booking_details', 'agent', 'agent_details',
            'property', 'property_details', 'rating', 'recommendation',
            'recommendation_display', 'notes', 'is_final_decision',
            'override_deadline', 'landlord_overridden', 'created_at',
            'landlord_reviewed_at'
        ]
        read_only_fields = [
            'id', 'agent', 'agent_details', 'property_details', 'booking_details',
            'is_final_decision', 'override_deadline', 'landlord_overridden',
            'created_at', 'landlord_reviewed_at', 'recommendation_display'
        ]
    
    def get_booking_details(self, obj):
        """Get booking details including student info"""
        from listings.serializers import BookingSerializer
        return BookingSerializer(obj.booking).data
    
    def validate_rating(self, value):
        """Validate rating is between 1 and 5"""
        if value < 1 or value > 5:
            raise serializers.ValidationError("Rating must be between 1 and 5")
        return value
    
    def validate(self, data):
        """Validate recommendation data"""
        # Ensure notes are provided
        if not data.get('notes'):
            raise serializers.ValidationError(
                {"notes": "Detailed notes are required for the recommendation"}
            )
        
        return data


class AgentRecommendationCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating agent recommendations"""
    
    class Meta:
        model = AgentRecommendation
        fields = ['booking', 'rating', 'recommendation', 'notes']
    
    def validate_rating(self, value):
        """Validate rating is between 1 and 5"""
        if value < 1 or value > 5:
            raise serializers.ValidationError("Rating must be between 1 and 5")
        return value
    
    def validate_booking(self, value):
        """Validate booking exists and is in pending status"""
        if value.status != 'pending':
            raise serializers.ValidationError(
                "Can only create recommendations for pending applications"
            )
        
        # Check if recommendation already exists
        if hasattr(value, 'agent_recommendation'):
            raise serializers.ValidationError(
                "A recommendation already exists for this application"
            )
        
        return value
    
    def validate(self, data):
        """Validate recommendation data and agent permissions"""
        # Ensure notes are provided
        if not data.get('notes'):
            raise serializers.ValidationError(
                {"notes": "Detailed notes are required for the recommendation"}
            )
        
        # Validate agent has permission to review applications
        request = self.context.get('request')
        if request and hasattr(request, 'user'):
            booking = data.get('booking')
            if booking:
                # Get the property from the listing (listing units link via parent_property)
                listing = booking.listing
                property_obj = getattr(listing, 'parent_property', None)
                if not property_obj:
                    raise serializers.ValidationError(
                        {"booking": "Selected booking is not linked to a parent property."}
                    )

                # Check if agent is assigned to this property
                try:
                    assignment = PropertyAgent.objects.get(
                        agent=request.user,
                        property=property_obj,
                        status='active'
                    )
                    
                    # Check if agent has review permission
                    if not assignment.can_review_applications:
                        raise serializers.ValidationError(
                            "You do not have permission to review applications for this property"
                        )
                    
                    # Store assignment for use in create method
                    data['_assignment'] = assignment
                    
                except PropertyAgent.DoesNotExist:
                    raise serializers.ValidationError(
                        "You are not assigned to manage this property"
                    )
        
        return data
    
    def create(self, validated_data):
        """Create recommendation with override period calculation"""
        from django.utils import timezone
        from datetime import timedelta
        
        # Remove internal data
        assignment = validated_data.pop('_assignment', None)
        
        # Set agent from request
        request = self.context.get('request')
        validated_data['agent'] = request.user
        
        # Set property from booking's listing (listing units link via parent_property)
        booking = validated_data['booking']
        listing = booking.listing
        validated_data['property'] = getattr(listing, 'parent_property', None)
        if not validated_data['property']:
            raise serializers.ValidationError(
                {"booking": "Cannot create recommendation because this booking has no parent property."}
            )
        
        # Check if agent has full delegation (can approve applications)
        if assignment and assignment.can_approve_applications:
            # If recommendation is approve, set as final decision with override period
            if validated_data['recommendation'] == 'approve':
                validated_data['is_final_decision'] = True
                # Set override deadline to 24 hours from now
                validated_data['override_deadline'] = timezone.now() + timedelta(hours=24)
                
                # Update booking status to approved
                booking.status = 'approved'
                booking.save()
                
                # Calculate and create commission if applicable
                from agents.services import calculate_and_create_commission
                calculate_and_create_commission(booking)
        
        # Create the recommendation
        recommendation = super().create(validated_data)
        
        return recommendation



class PropertyInspectionSerializer(serializers.ModelSerializer):
    """Serializer for PropertyInspection model with nested details"""
    property_details = PropertySerializer(source='property', read_only=True)
    agent_details = AgentUserSerializer(source='agent', read_only=True)
    tenant_details = AgentUserSerializer(source='tenant', read_only=True)
    inspection_type_display = serializers.CharField(source='get_inspection_type_display', read_only=True)
    inspection_scope_display = serializers.CharField(source='get_inspection_scope_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    
    class Meta:
        model = PropertyInspection
        fields = [
            'id', 'property', 'property_details', 'listing', 'agent', 'agent_details',
            'tenant', 'tenant_details', 'inspection_type', 'inspection_type_display',
            'inspection_scope', 'inspection_scope_display', 'scheduled_date',
            'completed_date', 'status', 'status_display', 'checklist_data',
            'issues_found', 'photos', 'units_inspected', 'landlord_reviewed',
            'landlord_notes', 'created_at'
        ]
        read_only_fields = [
            'id', 'created_at', 'completed_date', 'property_details',
            'agent_details', 'tenant_details', 'inspection_type_display',
            'inspection_scope_display', 'status_display'
        ]
    
    def validate_scheduled_date(self, value):
        """Validate scheduled_date is at least 24 hours in the future"""
        from django.utils import timezone
        from datetime import timedelta
        
        if value:
            min_schedule_time = timezone.now() + timedelta(hours=24)
            if value < min_schedule_time:
                raise serializers.ValidationError(
                    "Inspections must be scheduled at least 24 hours in advance"
                )
        return value


class PropertyInspectionCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating/scheduling property inspections (agent)"""
    
    class Meta:
        model = PropertyInspection
        fields = [
            'property', 'listing', 'tenant', 'inspection_type',
            'inspection_scope', 'scheduled_date'
        ]
    
    def validate_scheduled_date(self, value):
        """Validate scheduled_date is at least 24 hours in the future"""
        from django.utils import timezone
        from datetime import timedelta
        
        min_schedule_time = timezone.now() + timedelta(hours=24)
        if value < min_schedule_time:
            raise serializers.ValidationError(
                "Inspections must be scheduled at least 24 hours in advance"
            )
        return value
    
    def validate(self, data):
        """Validate inspection data and agent permissions"""
        property_obj = data.get('property')
        listing = data.get('listing')
        inspection_scope = data.get('inspection_scope')
        
        # Validate listing belongs to property if both are provided
        if listing and property_obj:
            if getattr(listing, 'parent_property', None) != property_obj:
                raise serializers.ValidationError(
                    {"listing": "The selected unit does not belong to this property"}
                )
        
        # Validate scope matches listing selection
        if inspection_scope == 'single_unit' and not listing:
            raise serializers.ValidationError(
                {"listing": "A unit must be selected for single unit inspections"}
            )
        
        # Validate agent has permission
        request = self.context.get('request')
        if request and hasattr(request, 'user') and property_obj:
            try:
                assignment = PropertyAgent.objects.get(
                    agent=request.user,
                    property=property_obj,
                    status='active'
                )
                
                if not assignment.can_conduct_inspections:
                    raise serializers.ValidationError(
                        "You do not have permission to conduct inspections for this property"
                    )
                
            except PropertyAgent.DoesNotExist:
                raise serializers.ValidationError(
                    "You are not assigned to manage this property"
                )
        
        return data
    
    def create(self, validated_data):
        """Create inspection and set agent from request"""
        request = self.context.get('request')
        validated_data['agent'] = request.user
        validated_data['status'] = 'scheduled'
        
        # Initialize empty checklist based on inspection type
        inspection_type = validated_data.get('inspection_type')
        validated_data['checklist_data'] = self._get_checklist_template(inspection_type)
        
        inspection = super().create(validated_data)
        
        # TODO: Send notification to tenant (24h advance notice)
        # This would be implemented in the notification system
        
        return inspection
    
    def _get_checklist_template(self, inspection_type):
        """Get checklist template based on inspection type"""
        checklists = {
            'move_in': {
                'walls_and_paint': {'status': 'pending', 'notes': ''},
                'floors': {'status': 'pending', 'notes': ''},
                'windows_and_doors': {'status': 'pending', 'notes': ''},
                'plumbing': {'status': 'pending', 'notes': ''},
                'electrical': {'status': 'pending', 'notes': ''},
                'appliances': {'status': 'pending', 'notes': ''},
                'heating_cooling': {'status': 'pending', 'notes': ''},
                'smoke_detectors': {'status': 'pending', 'notes': ''},
            },
            'routine': {
                'general_cleanliness': {'status': 'pending', 'notes': ''},
                'walls_and_paint': {'status': 'pending', 'notes': ''},
                'plumbing_leaks': {'status': 'pending', 'notes': ''},
                'electrical_issues': {'status': 'pending', 'notes': ''},
                'appliance_condition': {'status': 'pending', 'notes': ''},
                'smoke_detectors': {'status': 'pending', 'notes': ''},
                'pest_issues': {'status': 'pending', 'notes': ''},
            },
            'move_out': {
                'walls_and_paint': {'status': 'pending', 'notes': ''},
                'floors': {'status': 'pending', 'notes': ''},
                'windows_and_doors': {'status': 'pending', 'notes': ''},
                'plumbing': {'status': 'pending', 'notes': ''},
                'electrical': {'status': 'pending', 'notes': ''},
                'appliances': {'status': 'pending', 'notes': ''},
                'cleanliness': {'status': 'pending', 'notes': ''},
                'keys_returned': {'status': 'pending', 'notes': ''},
                'damages': {'status': 'pending', 'notes': ''},
            },
            'maintenance': {
                'reported_issue': {'status': 'pending', 'notes': ''},
                'related_areas': {'status': 'pending', 'notes': ''},
                'safety_concerns': {'status': 'pending', 'notes': ''},
                'additional_issues': {'status': 'pending', 'notes': ''},
            },
            'property_wide': {
                'common_areas': {'status': 'pending', 'notes': ''},
                'exterior': {'status': 'pending', 'notes': ''},
                'parking_areas': {'status': 'pending', 'notes': ''},
                'landscaping': {'status': 'pending', 'notes': ''},
                'security_systems': {'status': 'pending', 'notes': ''},
                'fire_safety': {'status': 'pending', 'notes': ''},
                'building_structure': {'status': 'pending', 'notes': ''},
            }
        }
        
        return checklists.get(inspection_type, {})


class PropertyInspectionUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating inspection progress (agent)"""
    
    class Meta:
        model = PropertyInspection
        fields = ['status', 'checklist_data', 'issues_found', 'photos', 'units_inspected']
    
    def validate_status(self, value):
        """Validate status transitions"""
        if self.instance:
            current_status = self.instance.status
            
            # Define valid transitions
            valid_transitions = {
                'scheduled': ['in_progress', 'cancelled'],
                'in_progress': ['completed', 'cancelled'],
                'completed': [],  # Cannot change from completed
                'cancelled': []   # Cannot change from cancelled
            }
            
            if value != current_status:
                if value not in valid_transitions.get(current_status, []):
                    raise serializers.ValidationError(
                        f"Cannot transition from {current_status} to {value}"
                    )
        
        return value


class PropertyInspectionCompleteSerializer(serializers.ModelSerializer):
    """Serializer for completing inspections with full checklist (agent)"""
    
    class Meta:
        model = PropertyInspection
        fields = ['checklist_data', 'issues_found', 'photos', 'units_inspected']
    
    def validate_checklist_data(self, value):
        """Validate checklist is complete"""
        if not value:
            raise serializers.ValidationError("Checklist data is required")
        
        # Check that all items have a status
        for item_key, item_data in value.items():
            if not isinstance(item_data, dict):
                raise serializers.ValidationError(
                    f"Invalid checklist format for item: {item_key}"
                )
            if 'status' not in item_data:
                raise serializers.ValidationError(
                    f"Status is required for checklist item: {item_key}"
                )
            if item_data['status'] not in ['pass', 'fail', 'needs_attention', 'pending']:
                raise serializers.ValidationError(
                    f"Invalid status for checklist item: {item_key}"
                )
        
        return value
    
    def update(self, instance, validated_data):
        """Update inspection and mark as completed"""
        from django.utils import timezone
        
        # Update fields
        instance.checklist_data = validated_data.get('checklist_data', instance.checklist_data)
        instance.issues_found = validated_data.get('issues_found', instance.issues_found)
        instance.photos = validated_data.get('photos', instance.photos)
        instance.units_inspected = validated_data.get('units_inspected', instance.units_inspected)
        
        # Mark as completed
        instance.status = 'completed'
        instance.completed_date = timezone.now()
        
        instance.save()
        
        # TODO: Send notification to landlord with inspection report
        # This would be implemented in the notification system
        
        return instance


class PropertyInspectionReviewSerializer(serializers.ModelSerializer):
    """Serializer for landlord review of inspection"""
    
    class Meta:
        model = PropertyInspection
        fields = ['landlord_reviewed', 'landlord_notes']
    
    def validate(self, data):
        """Ensure inspection is completed before review"""
        if self.instance and self.instance.status != 'completed':
            raise serializers.ValidationError(
                "Can only review completed inspections"
            )
        return data


class AgentNotificationSerializer(serializers.ModelSerializer):
    """Serializer for AgentNotification model"""
    notification_type_display = serializers.CharField(source='get_notification_type_display', read_only=True)
    recipient_name = serializers.CharField(source='recipient.get_full_name', read_only=True)
    recipient_email = serializers.EmailField(source='recipient.email', read_only=True)
    property_name = serializers.CharField(source='property.name', read_only=True)
    
    class Meta:
        model = AgentNotification
        fields = [
            'id', 'recipient', 'recipient_name', 'recipient_email',
            'notification_type', 'notification_type_display',
            'title', 'message', 'property', 'property_name',
            'metadata', 'action_url', 'is_read', 'read_at', 'created_at'
        ]
        read_only_fields = [
            'id', 'recipient', 'recipient_name', 'recipient_email',
            'notification_type', 'notification_type_display', 'title',
            'message', 'property', 'property_name', 'metadata',
            'action_url', 'read_at', 'created_at'
        ]


class AgentCommissionSerializer(serializers.ModelSerializer):
    """Serializer for AgentCommission model with nested details"""
    agent_details = AgentUserSerializer(source='agent', read_only=True)
    property_details = PropertySerializer(source='property', read_only=True)
    booking_details = serializers.SerializerMethodField()
    
    class Meta:
        model = AgentCommission
        fields = [
            'id', 'agent', 'agent_details', 'booking', 'booking_details',
            'property_agent', 'property', 'property_details',
            'amount', 'commission_rate', 'status',
            'created_at', 'paid_at'
        ]
        read_only_fields = [
            'id', 'agent_details', 'booking_details', 'property_details',
            'created_at', 'paid_at'
        ]
    
    def get_booking_details(self, obj):
        """Get basic booking details"""
        booking = obj.booking
        total_amount = (booking.monthly_rent or 0) + (booking.security_deposit or 0)
        return {
            'id': str(booking.id),
            'student_name': booking.student.get_full_name() or booking.student.email,
            'student_email': booking.student.email,
            'listing_title': booking.listing.title,
            'start_date': booking.start_date,
            'end_date': booking.end_date,
            'total_amount': total_amount,
            'status': booking.status
        }


class AgentCommissionSummarySerializer(serializers.Serializer):
    """Serializer for commission summary statistics"""
    total_commissions = serializers.DecimalField(max_digits=10, decimal_places=2)
    pending_commissions = serializers.DecimalField(max_digits=10, decimal_places=2)
    paid_commissions = serializers.DecimalField(max_digits=10, decimal_places=2)
    commission_count = serializers.IntegerField()
    properties_count = serializers.IntegerField()
    average_commission = serializers.DecimalField(max_digits=10, decimal_places=2)

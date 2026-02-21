"""Serializers for payment models."""

from rest_framework import serializers
from .models import Payment, Escrow


class PaymentSerializer(serializers.ModelSerializer):
    """Serializer for Payment model."""

    payer_email = serializers.EmailField(source='payer.email', read_only=True)
    payee_email = serializers.EmailField(source='payee.email', read_only=True)
    student = serializers.SerializerMethodField()
    listing = serializers.SerializerMethodField()
    billing_period_label = serializers.SerializerMethodField()

    def get_student(self, obj):
        """Get student information for the payment"""
        if obj.payer:
            return {
                'id': obj.payer.id,
                'name': f"{obj.payer.first_name} {obj.payer.last_name}".strip() or obj.payer.email.split('@')[0],
                'email': obj.payer.email
            }
        return None

    def get_listing(self, obj):
        """Get listing information for the payment"""
        listing_obj = obj.listing or (obj.booking.listing if obj.booking and obj.booking.listing else None)
        if listing_obj:
            return {
                'id': listing_obj.id,
                'title': listing_obj.title,
                'address': listing_obj.address
            }
        return None

    def get_billing_period_label(self, obj):
        if obj.payment_type != 'rent' or not obj.billing_year or not obj.billing_month:
            return None
        import calendar

        month_name = calendar.month_name[obj.billing_month]
        return f"{month_name} {obj.billing_year}"

    class Meta:
        model = Payment
        fields = [
            'id', 'payer', 'payer_email', 'payee', 'payee_email',
            'amount', 'status', 'payment_type', 'created_at', 'updated_at',
            'reference', 'listing', 'booking', 'due_date', 'paid_at',
            'billing_year', 'billing_month', 'billing_period_label',
            'payment_method', 'mpesa_receipt_number', 'mpesa_checkout_request_id',
            'mpesa_response_code', 'mpesa_response_description', 'phone_number',
            'student', 'listing'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'payer']


class EscrowSerializer(serializers.ModelSerializer):
    """Serializer for Escrow model."""
    
    payment_details = PaymentSerializer(source='payment', read_only=True)
    
    class Meta:
        model = Escrow
        fields = ['id', 'payment', 'payment_details', 'amount', 'released', 'released_at']
        read_only_fields = ['id', 'released_at']

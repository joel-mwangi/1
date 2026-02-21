from django.db import models
from django.conf import settings
from django.utils import timezone
from datetime import timedelta
from listings.models import Listing, Booking


class Payment(models.Model):
    """Model for payment transactions."""

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('completed', 'Completed'),
        ('failed', 'Failed'),
        ('cancelled', 'Cancelled'),
    ]

    PAYMENT_TYPE_CHOICES = [
        ('initial', 'Initial Payment (Deposit + First Month)'),
        ('rent', 'Monthly Rent'),
        ('deposit', 'Security Deposit'),
        ('fee', 'Fee'),
    ]

    payer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='payments_made')
    payee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='payments_received')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    payment_type = models.CharField(max_length=20, choices=PAYMENT_TYPE_CHOICES)
    reference = models.CharField(max_length=100, unique=True)
    listing = models.ForeignKey(Listing, on_delete=models.SET_NULL, null=True, blank=True)
    booking = models.ForeignKey(Booking, on_delete=models.SET_NULL, null=True, blank=True)
    billing_year = models.IntegerField(null=True, blank=True)
    billing_month = models.PositiveSmallIntegerField(null=True, blank=True)
    due_date = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    payment_method = models.CharField(max_length=50, blank=True)

    # M-Pesa specific fields
    mpesa_receipt_number = models.CharField(max_length=20, blank=True, null=True)
    mpesa_checkout_request_id = models.CharField(max_length=50, blank=True, null=True)
    mpesa_response_code = models.CharField(max_length=10, blank=True, null=True)
    mpesa_response_description = models.TextField(blank=True, null=True)
    phone_number = models.CharField(max_length=15, blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Payment {self.id}: {self.payer.get_full_name()} -> {self.payee.get_full_name()}: {self.amount}"

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["booking", "payment_type", "billing_year", "billing_month"],
                condition=models.Q(
                    payment_type="rent",
                    booking__isnull=False,
                    billing_year__isnull=False,
                    billing_month__isnull=False,
                ),
                name="unique_rent_payment_per_booking_period",
            )
        ]


class Escrow(models.Model):
    """Model for escrow payments."""

    payment = models.OneToOneField(Payment, on_delete=models.CASCADE)
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    released = models.BooleanField(default=False)
    released_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Escrow for Payment {self.payment.id}"

    def release_escrow(self):
        """Release the escrow funds."""
        if not self.released:
            self.released = True
            self.released_at = timezone.now()
            self.save()
            return True
        return False

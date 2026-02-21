from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Sum, Q
from django.utils import timezone
from datetime import datetime, timedelta
import logging
from .models import Payment, Escrow
from .serializers import PaymentSerializer, EscrowSerializer
from .services import ensure_due_rent_payments_for_student
from listings.models import Listing, Booking
from profiles.models import Profile

logger = logging.getLogger(__name__)


class PaymentViewSet(viewsets.ModelViewSet):
    queryset = Payment.objects.all()
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return Payment.objects.filter(Q(payer=user) | Q(payee=user))

    @action(detail=False, methods=['get'])
    def student(self, request):
        """Get payments for student (where student is payer)"""
        if request.user.role != 'student':
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        # On-demand recurring invoice generation without cron dependency.
        ensure_due_rent_payments_for_student(request.user)

        payments = Payment.objects.filter(payer=request.user).order_by(
            '-billing_year',
            '-billing_month',
            '-created_at',
        )
        serializer = PaymentSerializer(payments, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def student_pay_rent(self, request):
        """Student initiates rent payment via M-Pesa"""
        if request.user.role != 'student':
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        profile, _ = Profile.objects.get_or_create(user=request.user)
        if not profile.verified:
            return Response(
                {'error': 'Your student credentials must be approved before making payments.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        payment_id = request.data.get('payment_id')
        listing_id = request.data.get('listing_id')
        phone_number = request.data.get('phone_number')

        if not payment_id and not listing_id:
            return Response({'error': 'Payment ID or Listing ID is required'}, status=status.HTTP_400_BAD_REQUEST)

        if not phone_number:
            return Response({'error': 'Phone number is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if payment_id:
                payment = Payment.objects.get(id=payment_id, payer=request.user, status='pending')
            else:
                booking = Booking.objects.get(student=request.user, listing_id=listing_id, status='approved')
                
                existing_payment = Payment.objects.filter(
                    payer=request.user, booking=booking, payment_type='initial', status='pending'
                ).first()
                
                if existing_payment:
                    payment = existing_payment
                else:
                    # Initial payment:
                    # - month-to-month: deposit + first month
                    # - fixed term: deposit + full lease months upfront
                    initial_months = booking.listing.get_initial_rent_months()
                    total_initial_amount = booking.security_deposit + (booking.monthly_rent * initial_months)
                    payment = Payment.objects.create(
                        payer=request.user,
                        payee=booking.listing.landlord,
                        amount=total_initial_amount,
                        status='pending',
                        payment_type='initial',
                        listing=booking.listing,
                        booking=booking,
                        due_date=timezone.now(),
                        reference=f"initial_{booking.id}_{timezone.now().strftime('%Y%m%d%H%M%S')}"
                    )

            # Format phone number
            if not phone_number.startswith('254'):
                if phone_number.startswith('0'):
                    phone_number = '254' + phone_number[1:]
                else:
                    phone_number = '254' + phone_number

            # Initiate M-Pesa payment
            from .mpesa_service import mpesa_service
            listing_obj = payment.listing or (payment.booking.listing if payment.booking and payment.booking.listing else None)
            listing_title = listing_obj.title if listing_obj else 'your booking'
            stk_response = mpesa_service.initiate_stk_push(
                phone_number=phone_number,
                amount=int(payment.amount),
                account_reference=f"Rent_{payment.id}",
                transaction_desc=f"Rent payment for {listing_title}"
            )

            if 'error' in stk_response:
                payment.status = 'failed'
                payment.save()
                return Response({
                    'error': 'Failed to initiate M-Pesa payment',
                    'details': stk_response['error']
                }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

            # Update payment with M-Pesa details
            payment.payment_method = 'mpesa'
            payment.phone_number = phone_number
            payment.mpesa_checkout_request_id = stk_response.get('CheckoutRequestID')
            payment.save()

            serializer = PaymentSerializer(payment)
            return Response({
                'payment': serializer.data,
                'mpesa_response': {
                    'checkout_request_id': stk_response.get('CheckoutRequestID'),
                    'response_code': stk_response.get('ResponseCode'),
                    'response_description': stk_response.get('ResponseDescription'),
                    'customer_message': stk_response.get('CustomerMessage')
                }
            })

        except (Booking.DoesNotExist, Payment.DoesNotExist):
            return Response({'error': 'Payment or booking not found'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=['post'])
    def retry_payment(self, request, pk=None):
        """Retry a failed payment"""
        payment = self.get_object()
        
        # Check if user is the payer
        if payment.payer != request.user:
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)
        
        # Check if payment can be retried
        if payment.status not in ['failed', 'cancelled']:
            return Response({'error': 'Only failed or cancelled payments can be retried'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        phone_number = request.data.get('phone_number')
        if not phone_number:
            return Response({'error': 'Phone number is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            # Format phone number
            if not phone_number.startswith('254'):
                if phone_number.startswith('0'):
                    phone_number = '254' + phone_number[1:]
                else:
                    phone_number = '254' + phone_number
            
            # Reset payment status to pending
            payment.status = 'pending'
            payment.phone_number = phone_number
            payment.mpesa_response_code = None
            payment.mpesa_response_description = None
            payment.mpesa_receipt_number = None
            payment.mpesa_checkout_request_id = None
            payment.save()
            
            # Initiate M-Pesa payment
            from .mpesa_service import mpesa_service
            stk_response = mpesa_service.initiate_stk_push(
                phone_number=phone_number,
                amount=int(payment.amount),
                account_reference=f"Retry_{payment.id}",
                transaction_desc=f"Retry payment for {payment.listing.title if payment.listing else 'rent'}"
            )
            
            if 'error' in stk_response:
                payment.status = 'failed'
                payment.save()
                return Response({
                    'error': 'Failed to initiate M-Pesa payment',
                    'details': stk_response['error']
                }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
            # Update payment with new M-Pesa details
            payment.payment_method = 'mpesa'
            payment.mpesa_checkout_request_id = stk_response.get('CheckoutRequestID')
            payment.save()
            
            serializer = PaymentSerializer(payment)
            return Response({
                'message': 'Payment retry initiated successfully',
                'payment': serializer.data,
                'mpesa_response': {
                    'checkout_request_id': stk_response.get('CheckoutRequestID'),
                    'response_code': stk_response.get('ResponseCode'),
                    'response_description': stk_response.get('ResponseDescription'),
                    'customer_message': stk_response.get('CustomerMessage')
                }
            })
            
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['get'])
    def financials(self, request):
        """Get financial summary for landlords"""
        if request.user.role != 'landlord':
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        total_revenue = Payment.objects.filter(payee=request.user, status='completed').aggregate(total=Sum('amount'))['total'] or 0
        pending_payments = Payment.objects.filter(payee=request.user, status='pending').aggregate(total=Sum('amount'))['total'] or 0

        return Response({
            'totalRevenue': total_revenue,
            'pendingPayments': pending_payments,
        })

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approve a pending payment (landlord payee or admin)."""
        payment = self.get_object()

        if not (request.user == payment.payee or request.user.role == 'admin'):
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        if payment.status != 'pending':
            return Response({'error': 'Only pending payments can be approved'}, status=status.HTTP_400_BAD_REQUEST)

        payment.status = 'completed'
        payment.paid_at = timezone.now()
        payment.save(update_fields=['status', 'paid_at', 'updated_at'])

        # Keep booking/listing state aligned with successful initial payment.
        if payment.payment_type == 'initial' and payment.booking:
            booking = payment.booking
            booking.status = 'active'
            booking.save(update_fields=['status'])

            if booking.listing:
                booking.listing.status = 'booked'
                booking.listing.save(update_fields=['status'])

            security_deposit = getattr(booking, 'security_deposit', 0) or 0
            if security_deposit > 0:
                Escrow.objects.get_or_create(
                    payment=payment,
                    defaults={'amount': security_deposit},
                )

        serializer = self.get_serializer(payment)
        return Response({'message': 'Payment approved successfully', 'payment': serializer.data})

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Reject a pending payment (landlord payee or admin)."""
        payment = self.get_object()

        if not (request.user == payment.payee or request.user.role == 'admin'):
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)

        if payment.status != 'pending':
            return Response({'error': 'Only pending payments can be rejected'}, status=status.HTTP_400_BAD_REQUEST)

        payment.status = 'failed'
        reason = request.data.get('reason')
        if reason:
            payment.mpesa_response_description = reason
            payment.save(update_fields=['status', 'mpesa_response_description', 'updated_at'])
        else:
            payment.save(update_fields=['status', 'updated_at'])

        serializer = self.get_serializer(payment)
        return Response({'message': 'Payment rejected successfully', 'payment': serializer.data})


class EscrowViewSet(viewsets.ModelViewSet):
    queryset = Escrow.objects.all()
    serializer_class = EscrowSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return Escrow.objects.filter(Q(payment__payer=user) | Q(payment__payee=user))

    @action(detail=True, methods=['post'])
    def release(self, request, pk=None):
        """Release escrow funds (landlord or admin only)"""
        escrow = self.get_object()
        
        if not (request.user == escrow.payment.payee or request.user.role == 'admin'):
            return Response({'error': 'Not authorized'}, status=status.HTTP_403_FORBIDDEN)
        
        if escrow.release_escrow():
            serializer = self.get_serializer(escrow)
            return Response({'message': 'Escrow released successfully', 'escrow': serializer.data})
        else:
            return Response({'error': 'Escrow already released'}, status=status.HTTP_400_BAD_REQUEST)

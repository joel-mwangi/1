import json
import logging
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from django.utils import timezone
from .models import Payment, Escrow

logger = logging.getLogger(__name__)


@csrf_exempt
@require_POST
def mpesa_stk_callback(request):
    """Handle M-Pesa STK Push callback."""
    try:
        data = json.loads(request.body)
        logger.info(f"M-Pesa STK Callback received: {data}")

        # Extract callback data
        stk_callback = data.get('Body', {}).get('stkCallback', {})
        checkout_request_id = stk_callback.get('CheckoutRequestID')
        result_code = stk_callback.get('ResultCode')
        result_desc = stk_callback.get('ResultDesc')

        if not checkout_request_id:
            logger.error("Missing CheckoutRequestID in callback")
            return JsonResponse({'ResultCode': 1, 'ResultDesc': 'Missing CheckoutRequestID'})

        # Find payment by checkout request ID
        try:
            payment = Payment.objects.get(mpesa_checkout_request_id=checkout_request_id)
        except Payment.DoesNotExist:
            logger.error(f"Payment not found for CheckoutRequestID: {checkout_request_id}")
            return JsonResponse({'ResultCode': 1, 'ResultDesc': 'Payment not found'})

        # Update payment based on result
        if result_code == 0:
            # Success
            payment.status = 'completed'
            payment.paid_at = timezone.now()
            payment.mpesa_response_code = str(result_code)
            payment.mpesa_response_description = result_desc

            # Extract additional metadata if available
            callback_metadata = stk_callback.get('CallbackMetadata', {}).get('Item', [])
            for item in callback_metadata:
                name = item.get('Name')
                value = item.get('Value')
                if name == 'MpesaReceiptNumber':
                    payment.mpesa_receipt_number = value

            payment.save()

            # Handle initial payment completion
            if payment.payment_type == 'initial' and payment.booking:
                booking = payment.booking
                booking.status = 'active'
                booking.save()

                # Update listing status to booked
                booking.listing.status = 'booked'
                booking.listing.save()

                # Create escrow for security deposit
                if hasattr(booking, 'security_deposit') and booking.security_deposit > 0:
                    Escrow.objects.create(
                        payment=payment,
                        amount=booking.security_deposit
                    )

                logger.info(f"Booking {booking.id} activated with escrow setup")

            logger.info(f"Payment {payment.id} marked as completed")

        else:
            # Failed
            payment.status = 'failed'
            payment.mpesa_response_code = str(result_code)
            payment.mpesa_response_description = result_desc
            payment.save()
            logger.info(f"Payment {payment.id} marked as failed: {result_desc}")

        return JsonResponse({'ResultCode': 0, 'ResultDesc': 'Callback processed successfully'})

    except json.JSONDecodeError:
        logger.error("Invalid JSON in callback")
        return JsonResponse({'ResultCode': 1, 'ResultDesc': 'Invalid JSON'})
    except Exception as e:
        logger.error(f"Error processing STK callback: {str(e)}")
        return JsonResponse({'ResultCode': 1, 'ResultDesc': 'Internal server error'})

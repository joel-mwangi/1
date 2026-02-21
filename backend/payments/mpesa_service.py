"""
M-Pesa payment service for handling STK Push, C2B, B2C transactions.
"""

import base64
import json
import requests
from datetime import datetime, timedelta
from decimal import Decimal
import logging
import os
from django.conf import settings
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.backends import default_backend

logger = logging.getLogger(__name__)


class MpesaService:
    """M-Pesa API service class."""

    def __init__(self):
        # Read from environment variables with fallbacks
        self.consumer_key = os.getenv('MPESA_CONSUMER_KEY', '')
        self.consumer_secret = os.getenv('MPESA_CONSUMER_SECRET', '')
        self.passkey = os.getenv('MPESA_PASSKEY', '')
        self.shortcode = os.getenv('MPESA_SHORTCODE', '')
        self.environment = os.getenv('MPESA_ENVIRONMENT', 'sandbox')
        
        # Set base URL based on environment
        if self.environment == 'production':
            self.base_url = 'https://api.safaricom.co.ke'
        else:
            self.base_url = 'https://sandbox.safaricom.co.ke'
        
        # Override base URL if explicitly set
        if os.getenv('MPESA_BASE_URL'):
            self.base_url = os.getenv('MPESA_BASE_URL')

        # Validate required credentials
        required_fields = [self.consumer_key, self.consumer_secret, self.passkey, self.shortcode]
        if not all(required_fields):
            missing_fields = []
            if not self.consumer_key:
                missing_fields.append('MPESA_CONSUMER_KEY')
            if not self.consumer_secret:
                missing_fields.append('MPESA_CONSUMER_SECRET')
            if not self.passkey:
                missing_fields.append('MPESA_PASSKEY')
            if not self.shortcode:
                missing_fields.append('MPESA_SHORTCODE')
            
            logger.error(f"Missing M-Pesa credentials: {', '.join(missing_fields)}")
            raise ValueError(f"Missing required M-Pesa environment variables: {', '.join(missing_fields)}")

        self.access_token = None
        self.token_expires_at = None
        
        logger.info(f"M-Pesa service initialized for {self.environment} environment")

    def get_access_token(self):
        """Get OAuth access token."""
        if self.access_token and self.token_expires_at and datetime.now() < self.token_expires_at:
            return self.access_token

        try:
            auth = base64.b64encode(f"{self.consumer_key}:{self.consumer_secret}".encode()).decode()
            headers = {
                'Authorization': f'Basic {auth}',
                'Content-Type': 'application/json'
            }

            response = requests.get(
                f"{self.base_url}/oauth/v1/generate?grant_type=client_credentials",
                headers=headers,
                timeout=30
            )

            if response.status_code == 200:
                data = response.json()
                self.access_token = data['access_token']
                # Token expires in 3599 seconds (1 hour)
                self.token_expires_at = datetime.now().replace(second=0, microsecond=0) + timedelta(seconds=3599)
                return self.access_token
            else:
                logger.error(f"Failed to get access token: {response.status_code} - {response.text}")
                return None

        except Exception as e:
            logger.error(f"Error getting access token: {str(e)}")
            return None

    def generate_password(self, timestamp):
        """Generate password for STK Push."""
        data = f"{self.shortcode}{self.passkey}{timestamp}"
        return base64.b64encode(data.encode()).decode()

    def initiate_stk_push(self, phone_number, amount, account_reference, transaction_desc):
        """
        Initiate STK Push payment.

        Args:
            phone_number: Customer phone number (254XXXXXXXXX)
            amount: Amount to charge
            account_reference: Account reference
            transaction_desc: Transaction description

        Returns:
            dict: Response from M-Pesa API
        """
        access_token = self.get_access_token()
        if not access_token:
            return {'error': 'Failed to get access token'}

        # Validate phone number format
        if not self._validate_phone_number(phone_number):
            return {'error': 'Invalid phone number format. Use 254XXXXXXXXX'}

        # Validate amount
        if amount < 1 or amount > 300000:  # KES 1 to 300,000
            return {'error': 'Amount must be between KES 1 and 300,000'}

        timestamp = datetime.now().strftime('%Y%m%d%H%M%S')
        password = self.generate_password(timestamp)

        payload = {
            "BusinessShortCode": self.shortcode,
            "Password": password,
            "Timestamp": timestamp,
            "TransactionType": "CustomerPayBillOnline",
            "Amount": int(amount),
            "PartyA": phone_number,
            "PartyB": self.shortcode,
            "PhoneNumber": phone_number,
            "CallBackURL": os.getenv('MPESA_CALLBACK_URL', ''),
            "AccountReference": account_reference,
            "TransactionDesc": transaction_desc
        }

        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }

        try:
            response = requests.post(
                f"{self.base_url}/mpesa/stkpush/v1/processrequest",
                json=payload,
                headers=headers,
                timeout=30
            )

            if response.status_code == 200:
                data = response.json()
                logger.info(f"STK Push initiated: {data}")
                
                # Check if request was successful
                if data.get('ResponseCode') == '0':
                    return data
                else:
                    return {
                        'error': data.get('errorMessage', 'STK Push failed'),
                        'response_code': data.get('ResponseCode'),
                        'details': data
                    }
            else:
                logger.error(f"STK Push failed: {response.status_code} - {response.text}")
                return {'error': f'HTTP {response.status_code}', 'details': response.text}

        except requests.exceptions.Timeout:
            logger.error("STK Push request timed out")
            return {'error': 'Request timed out'}
        except requests.exceptions.RequestException as e:
            logger.error(f"STK Push request failed: {str(e)}")
            return {'error': f'Request failed: {str(e)}'}
        except Exception as e:
            logger.error(f"Error initiating STK Push: {str(e)}")
            return {'error': str(e)}

    def _validate_phone_number(self, phone_number):
        """Validate phone number format."""
        import re
        # Kenyan phone number pattern: 254XXXXXXXXX (12 digits total)
        pattern = r'^254[17]\d{8}$'
        return bool(re.match(pattern, str(phone_number)))

    def query_stk_push_status(self, checkout_request_id):
        """
        Query STK Push payment status.

        Args:
            checkout_request_id: Checkout request ID from STK Push

        Returns:
            dict: Transaction status
        """
        access_token = self.get_access_token()
        if not access_token:
            return {'error': 'Failed to get access token'}

        timestamp = datetime.now().strftime('%Y%m%d%H%M%S')
        password = self.generate_password(timestamp)

        payload = {
            "BusinessShortCode": self.shortcode,
            "Password": password,
            "Timestamp": timestamp,
            "CheckoutRequestID": checkout_request_id
        }

        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }

        try:
            response = requests.post(
                f"{self.base_url}/mpesa/stkpushquery/v1/query",
                json=payload,
                headers=headers,
                timeout=30
            )

            if response.status_code == 200:
                data = response.json()
                logger.info(f"STK Query result: {data}")
                return data
            else:
                logger.error(f"STK Query failed: {response.status_code} - {response.text}")
                return {'error': f'HTTP {response.status_code}', 'details': response.text}

        except Exception as e:
            logger.error(f"Error querying STK status: {str(e)}")
            return {'error': str(e)}

    def initiate_b2c_payment(self, phone_number, amount, remarks, occassion):
        """
        Initiate B2C (Business to Customer) payment.

        Args:
            phone_number: Recipient phone number
            amount: Amount to send
            remarks: Payment remarks
            occassion: Payment occasion

        Returns:
            dict: Response from M-Pesa API
        """
        access_token = self.get_access_token()
        if not access_token:
            return {'error': 'Failed to get access token'}

        # Validate amount limits (KES 50 - 70,000)
        if amount < 50 or amount > 70000:
            return {'error': 'Amount outside B2C limits (KES 50 - 70,000)'}

        payload = {
            "InitiatorName": os.getenv('MPESA_INITIATOR_NAME', ''),
            "SecurityCredential": self.get_security_credential(),
            "CommandID": "BusinessPayment",
            "Amount": int(amount),
            "PartyA": self.shortcode,
            "PartyB": phone_number,
            "Remarks": remarks,
            "QueueTimeOutURL": os.getenv('MPESA_B2C_TIMEOUT_URL', ''),
            "ResultURL": os.getenv('MPESA_B2C_RESULT_URL', ''),
            "Occassion": occassion
        }

        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }

        try:
            response = requests.post(
                f"{self.base_url}/mpesa/b2c/v1/paymentrequest",
                json=payload,
                headers=headers,
                timeout=30
            )

            if response.status_code == 200:
                data = response.json()
                logger.info(f"B2C Payment initiated: {data}")
                return data
            else:
                logger.error(f"B2C Payment failed: {response.status_code} - {response.text}")
                return {'error': f'HTTP {response.status_code}', 'details': response.text}

        except Exception as e:
            logger.error(f"Error initiating B2C payment: {str(e)}")
            return {'error': str(e)}

    def get_security_credential(self):
        """Generate security credential for B2C/C2B."""
        # Get from environment variable
        credential = os.getenv('MPESA_SECURITY_CREDENTIAL', '')
        if not credential:
            logger.warning("MPESA_SECURITY_CREDENTIAL not configured")
        return credential

    def reverse_transaction(self, transaction_id, amount, receiver_party, remarks):
        """
        Reverse a transaction.

        Args:
            transaction_id: Original transaction ID
            amount: Amount to reverse
            receiver_party: Receiver party
            remarks: Reversal remarks

        Returns:
            dict: Response from M-Pesa API
        """
        access_token = self.get_access_token()
        if not access_token:
            return {'error': 'Failed to get access token'}

        payload = {
            "Initiator": os.getenv('MPESA_INITIATOR_NAME', ''),
            "SecurityCredential": self.get_security_credential(),
            "CommandID": "TransactionReversal",
            "TransactionID": transaction_id,
            "Amount": int(amount),
            "ReceiverParty": receiver_party,
            "RecieverIdentifierType": "4",  # MSISDN
            "Remarks": remarks,
            "QueueTimeOutURL": os.getenv('MPESA_REVERSAL_TIMEOUT_URL', ''),
            "ResultURL": os.getenv('MPESA_REVERSAL_RESULT_URL', ''),
            "Occasion": "Transaction Reversal"
        }

        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }

        try:
            response = requests.post(
                f"{self.base_url}/mpesa/reversal/v1/request",
                json=payload,
                headers=headers,
                timeout=30
            )

            if response.status_code == 200:
                data = response.json()
                logger.info(f"Transaction reversal initiated: {data}")
                return data
            else:
                logger.error(f"Transaction reversal failed: {response.status_code} - {response.text}")
                return {'error': f'HTTP {response.status_code}', 'details': response.text}

        except Exception as e:
            logger.error(f"Error reversing transaction: {str(e)}")
            return {'error': str(e)}


    def validate_configuration(self):
        """
        Validate M-Pesa configuration and return status.
        
        Returns:
            dict: Configuration status and any issues
        """
        issues = []
        warnings = []
        
        # Check required credentials
        if not self.consumer_key:
            issues.append("MPESA_CONSUMER_KEY is missing")
        elif len(self.consumer_key) < 10:
            warnings.append("MPESA_CONSUMER_KEY seems too short")
            
        if not self.consumer_secret:
            issues.append("MPESA_CONSUMER_SECRET is missing")
        elif len(self.consumer_secret) < 10:
            warnings.append("MPESA_CONSUMER_SECRET seems too short")
            
        if not self.passkey:
            issues.append("MPESA_PASSKEY is missing")
        elif len(self.passkey) < 10:
            warnings.append("MPESA_PASSKEY seems too short")
            
        if not self.shortcode:
            issues.append("MPESA_SHORTCODE is missing")
        elif not self.shortcode.isdigit():
            issues.append("MPESA_SHORTCODE must be numeric")
            
        # Check callback URLs for production
        if self.environment == 'production':
            callback_url = os.getenv('MPESA_CALLBACK_URL', '')
            if not callback_url:
                issues.append("MPESA_CALLBACK_URL is required for production")
            elif not callback_url.startswith('https://'):
                issues.append("MPESA_CALLBACK_URL must use HTTPS in production")
                
        # Check optional but recommended settings
        if not os.getenv('MPESA_INITIATOR_NAME'):
            warnings.append("MPESA_INITIATOR_NAME not set (required for B2C)")
            
        if not os.getenv('MPESA_SECURITY_CREDENTIAL'):
            warnings.append("MPESA_SECURITY_CREDENTIAL not set (required for B2C)")
        
        return {
            'valid': len(issues) == 0,
            'environment': self.environment,
            'issues': issues,
            'warnings': warnings,
            'shortcode': self.shortcode,
            'base_url': self.base_url
        }

    def test_connection(self):
        """
        Test connection to M-Pesa API by getting access token.
        
        Returns:
            dict: Connection test results
        """
        try:
            token = self.get_access_token()
            if token:
                return {
                    'success': True,
                    'message': 'Successfully connected to M-Pesa API',
                    'environment': self.environment
                }
            else:
                return {
                    'success': False,
                    'message': 'Failed to get access token',
                    'environment': self.environment
                }
        except Exception as e:
            return {
                'success': False,
                'message': f'Connection test failed: {str(e)}',
                'environment': self.environment
            }


# Global instance
mpesa_service = MpesaService()

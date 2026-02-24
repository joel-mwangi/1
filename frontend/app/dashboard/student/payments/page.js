'use client';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { studentSidebarItems } from '../page';
import { CreditCard, CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react';
import { toast } from 'react-toastify';

export default function StudentPayments() {
  const { data: session } = useSession();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payingPayment, setPayingPayment] = useState(null);
  const [retryingPayment, setRetryingPayment] = useState(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [waitingForPayment, setWaitingForPayment] = useState(null);
  const [paymentTimer, setPaymentTimer] = useState(null);

  useEffect(() => {
    if (session) {
      fetchPayments();
    }
  }, [session]);

  useEffect(() => {
    // Cleanup timer on unmount
    return () => {
      if (paymentTimer) {
        clearInterval(paymentTimer);
      }
    };
  }, [paymentTimer]);

  const fetchPayments = async () => {
    console.log('fetchPayments called');
    console.log('Session:', session);
    console.log('API URL:', process.env.NEXT_PUBLIC_API_URL);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/student/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      console.log('Fetch payments response status:', response.status);
      
      if (!response.ok) {
        setError('Failed to fetch payments');
        return;
      }
      const data = await response.json();
      console.log('Payments data:', data);
      setPayments(data);
    } catch (error) {
      console.error('Error fetching payments:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePayNow = async (payment) => {
    console.log('handlePayNow called with payment:', payment);
    console.log('Phone number:', phoneNumber);
    console.log('Session:', session);

    if (!phoneNumber.trim()) {
      toast.error('Please enter your phone number');
      return;
    }

    if (!session?.accessToken) {
      toast.error('Authentication error. Please log in again.');
      return;
    }

    setPaymentLoading(true);
    try {
      // Use different endpoints for new payments vs retries
      const isRetry = retryingPayment !== null;
      const apiUrl = isRetry 
        ? `${process.env.NEXT_PUBLIC_API_URL}/api/payments/${payment.id}/retry_payment/`
        : `${process.env.NEXT_PUBLIC_API_URL}/api/payments/student_pay_rent/`;
      
      console.log('Making API request to:', apiUrl);
      
      const requestBody = isRetry 
        ? { phone_number: phoneNumber }
        : { payment_id: payment.id, phone_number: phoneNumber };
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(requestBody),
      });

      console.log('Response status:', response.status);
      console.log('Response headers:', response.headers);

      const data = await response.json();
      console.log('Response data:', data);

      if (!response.ok) {
        toast.error(data.error || 'Payment initiation failed');
        return;
      }

      // STK Push initiated successfully - show waiting state
      toast.success('Payment request sent to your phone! Please complete the payment on your M-Pesa app.');
      setPayingPayment(null);
      setRetryingPayment(null);
      setPhoneNumber('');
      
      // Set waiting state and start polling for payment status
      setWaitingForPayment(payment.id);
      startPaymentStatusPolling(payment.id);
      
      // Refresh payments to show updated status
      fetchPayments();
    } catch (error) {
      console.error('Error initiating payment:', error);
      toast.error(`Payment failed: ${error.message}`);
    } finally {
      setPaymentLoading(false);
    }
  };

  const startPaymentStatusPolling = (paymentId) => {
    // Clear any existing timer
    if (paymentTimer) {
      clearInterval(paymentTimer);
    }

    // Poll every 5 seconds for up to 2 minutes (24 attempts)
    let attempts = 0;
    const maxAttempts = 24;
    
    const timer = setInterval(async () => {
      attempts++;
      
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/${paymentId}/`, {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
          },
        });
        
        if (response.ok) {
          const paymentData = await response.json();
          
          // If payment is no longer pending, stop polling
          if (paymentData.status !== 'pending') {
            clearInterval(timer);
            setWaitingForPayment(null);
            setPaymentTimer(null);
            
            // Refresh the full payments list
            fetchPayments();
            
            // Show success/failure message
            if (paymentData.status === 'completed') {
              toast.success('Payment completed successfully!');
            } else if (paymentData.status === 'failed') {
              toast.error('Payment failed. You can try again.');
            }
          }
        }
      } catch (error) {
        console.error('Error polling payment status:', error);
      }
      
      // Stop polling after max attempts
      if (attempts >= maxAttempts) {
        clearInterval(timer);
        setWaitingForPayment(null);
        setPaymentTimer(null);
        toast.info('Payment status check timed out. Please refresh the page to see the latest status.');
      }
    }, 5000);
    
    setPaymentTimer(timer);
  };

  const cancelWaitingForPayment = () => {
    if (paymentTimer) {
      clearInterval(paymentTimer);
      setPaymentTimer(null);
    }
    setWaitingForPayment(null);
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'pending':
        return <Clock className="w-5 h-5 text-yellow-600" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-600" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-600" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'failed':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getPaymentPropertyLabel = (payment) => {
    if (!payment) return 'N/A';
    return (
      payment.listing?.title ||
      payment.listing?.name ||
      payment.property?.name ||
      payment.property_name ||
      payment.listing_title ||
      'N/A'
    );
  };

  const getPaymentTypeLabel = (payment) => {
    if (!payment) return 'Payment';
    if (payment.payment_type === 'initial') return 'Initial Payment (Security Deposit + First Month)';
    if (payment.payment_type === 'rent') {
      const period = payment.billing_period_label
        || (payment.billing_month && payment.billing_year
          ? `${payment.billing_month}/${payment.billing_year}`
          : null);
      return period ? `Monthly Rent (${period})` : 'Monthly Rent';
    }
    if (payment.payment_type === 'deposit') return 'Security Deposit';
    return payment.payment_type;
  };

  if (loading) {
    return (
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="text-center p-8">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading payments...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div className="p-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">My Payments</h1>
          <p className="text-gray-600">Manage your rent payments and view payment history</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-lg">
            <p className="text-red-800 font-medium">Error</p>
            <p className="text-red-600 text-sm mt-1">{error}</p>
          </div>
        )}

        {/* Payment Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Paid</p>
                <p className="text-2xl font-bold text-green-600">
                  KSh {payments.filter(p => p.status === 'completed').reduce((sum, p) => sum + parseFloat(p.amount), 0).toLocaleString()}
                </p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending Payments</p>
                <p className="text-2xl font-bold text-yellow-600">
                  {payments.filter(p => p.status === 'pending').length}
                </p>
              </div>
              <Clock className="w-8 h-8 text-yellow-600" />
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Failed Payments</p>
                <p className="text-2xl font-bold text-red-600">
                  {payments.filter(p => p.status === 'failed').length}
                </p>
              </div>
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
          </div>
        </div>

        {/* Payments List */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-100">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Payment History</h2>
          </div>

          {payments.length === 0 ? (
            <div className="p-12 text-center">
              <CreditCard className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No payments yet</h3>
              <p className="text-gray-600">Your payment history will appear here once you make payments</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {payments.map((payment) => (
                <div key={payment.id} className="p-6 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4">
                      {getStatusIcon(payment.status)}
                      <div>
                        <h3 className="font-medium text-gray-900">
                          {getPaymentTypeLabel(payment)}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {payment.listing ? payment.listing.title : 'N/A'} - {payment.listing ? payment.listing.address : 'N/A'}
                        </p>
                        {payment.payment_type === 'initial' && (
                          <p className="text-xs text-gray-500 mt-1">
                            Includes: Security Deposit + First Month Rent
                          </p>
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(payment.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-4">
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">KSh {parseFloat(payment.amount).toLocaleString()}</p>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(payment.status)}`}>
                          {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                        </span>
                      </div>

                      {waitingForPayment === payment.id ? (
                        <div className="flex items-center space-x-3 px-4 py-2 bg-blue-50 text-blue-700 rounded-lg border border-blue-200">
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">Waiting for payment...</span>
                            <span className="text-xs text-blue-600">Complete payment on your phone</span>
                          </div>
                          <button
                            onClick={cancelWaitingForPayment}
                            className="text-xs text-blue-600 hover:text-blue-800 underline"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          {payment.status === 'pending' && (
                            <button
                              onClick={() => setPayingPayment(payment)}
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                            >
                              Pay Now
                            </button>
                          )}

                          {payment.status === 'failed' && (
                            <button
                              onClick={() => setRetryingPayment(payment)}
                              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                            >
                              Retry Payment
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Payment Modal */}
        {(payingPayment || retryingPayment) && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {payingPayment ? 'Complete Payment' : 'Retry Payment'}
              </h3>
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">
                  Amount: <span className="font-semibold">KSh {parseFloat((payingPayment || retryingPayment).amount).toLocaleString()}</span>
                </p>
                {(payingPayment || retryingPayment).payment_type === 'initial' && (
                  <div className="text-sm text-gray-600 mb-2 bg-blue-50 p-3 rounded-lg">
                    <p className="font-medium text-blue-800 mb-1">Payment Breakdown:</p>
                    <p>• Security Deposit: KSh {(parseFloat((payingPayment || retryingPayment).amount) / 2).toLocaleString()}</p>
                    <p>• First Month Rent: KSh {(parseFloat((payingPayment || retryingPayment).amount) / 2).toLocaleString()}</p>
                  </div>
                )}
                <p className="text-sm text-gray-600 mb-4">
                  Property: {getPaymentPropertyLabel(payingPayment || retryingPayment)}
                </p>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  M-Pesa Phone Number
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="254XXXXXXXXX"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => {
                    setPayingPayment(null);
                    setRetryingPayment(null);
                    setPhoneNumber('');
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  disabled={paymentLoading}
                >
                  Cancel
                </button>
                <button
                  onClick={() => handlePayNow(payingPayment || retryingPayment)}
                  disabled={paymentLoading}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {paymentLoading ? 'Processing...' : (payingPayment ? 'Pay Now' : 'Retry Payment')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}


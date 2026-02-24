'use client';

import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { studentSidebarItems } from '../../page';
import Link from 'next/link';

export default function BookingDetail() {
  const { data: session } = useSession();
  const { id } = useParams();
  const router = useRouter();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [paymentError, setPaymentError] = useState('');

  useEffect(() => {
    if (session && id) {
      fetchBooking();
    }
  }, [session, id]);

  const fetchBooking = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/bookings/${id}/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) {
        setError('Failed to fetch booking details');
        return;
      }
      const data = await response.json();
      setBooking(data);
    } catch (error) {
      console.error('Error fetching booking:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!confirm('Are you sure you want to cancel this booking?')) return;

    setCancelLoading(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/bookings/${id}/update_status/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ status: 'cancelled' }),
      });
      if (!response.ok) {
        setError('Failed to cancel booking');
        return;
      }
      setBooking({ ...booking, status: 'cancelled' });
    } catch (error) {
      console.error('Error canceling booking:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setCancelLoading(false);
    }
  };

  const handlePayment = async () => {
    if (!phoneNumber.trim()) {
      setPaymentError('Please enter your phone number');
      return;
    }

    setPaymentLoading(true);
    setPaymentError('');
    setPaymentStatus('');

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/student_pay_rent/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          listing_id: booking.listing?.id,
          phone_number: phoneNumber,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setPaymentError(data.error || 'Payment failed');
        return;
      }

      setPaymentStatus('Payment initiated successfully! Please check your phone for the M-Pesa prompt.');
      setPhoneNumber(''); // Clear the input

    } catch (error) {
      console.error('Error processing payment:', error);
      setPaymentError(error.message);
    } finally {
      setPaymentLoading(false);
    }
  };

  if (loading) return <div className="text-center p-4">Loading...</div>;

  if (error) {
    return (
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="p-6">
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200">
            {error}
          </div>
          <Link href="/dashboard/student/bookings" className="text-blue-600 hover:underline mt-4 inline-block">
            ← Back to Bookings
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  if (!booking) return null;

  const listing = booking.listing || {};
  const bookingImage = listing.image || (Array.isArray(listing.images) && listing.images.length > 0 ? listing.images[0] : null);
  const bookingTitle = listing.title || 'Booked Unit';
  const bookingAddress = listing.address || 'Address not available';
  const detailRowClass = 'flex items-start justify-between gap-4 py-2 border-b border-gray-100 last:border-b-0';
  const detailLabelClass = 'text-sm font-bold text-gray-800';
  const detailValueClass = 'text-sm text-gray-700 text-right';

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div className="p-6">
        <div className="mb-6">
          <Link href="/dashboard/student/bookings" className="text-blue-600 hover:underline">
            ← Back to Bookings
          </Link>
        </div>

        <div className="bg-white rounded-xl shadow overflow-hidden border border-gray-100">
          <div className="p-6">
            <div className="flex flex-col md:flex-row md:items-start gap-6">
              <img
                src={bookingImage || "/placeholder.png"}
                alt={bookingTitle}
                className="h-40 w-full md:w-40 md:h-40 rounded-lg object-cover"
              />
              <div className="flex-1">
                <div className="flex items-start justify-between mb-3 gap-3">
                  <h1 className="text-2xl font-semibold">{bookingTitle}</h1>
                  <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                    booking.status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : booking.status === 'approved'
                      ? 'bg-blue-100 text-blue-800'
                      : booking.status === 'pending'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {booking.status_display}
                  </span>
                </div>
                <p className="text-gray-600 font-medium mb-2">{bookingAddress}</p>
                <p className="text-sm text-gray-700 mb-5">
                  <span className="font-bold text-gray-800">Unit No:</span> {listing.unit_number || 'N/A'}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                    <h3 className="font-bold text-gray-900 mb-3">Booking Details</h3>
                    <div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Lease Period</span>
                        <span className={detailValueClass}>{booking.start_date ? new Date(booking.start_date).toLocaleDateString() : 'TBD'} - {booking.end_date ? new Date(booking.end_date).toLocaleDateString() : 'TBD'}</span>
                      </div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Monthly Rent</span>
                        <span className={detailValueClass}>KSh {booking.monthly_rent?.toLocaleString() || booking.monthly_rent}</span>
                      </div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Security Deposit</span>
                        <span className={detailValueClass}>KSh {booking.security_deposit?.toLocaleString() || booking.security_deposit}</span>
                      </div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Created</span>
                        <span className={detailValueClass}>{new Date(booking.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                    <h3 className="font-bold text-gray-900 mb-3">Property Details</h3>
                    <div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Type</span>
                        <span className={detailValueClass}>{listing.unit_type_display || listing.property_type_display || 'N/A'}</span>
                      </div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Bedrooms</span>
                        <span className={detailValueClass}>{listing.bedrooms ?? 'N/A'}</span>
                      </div>
                      <div className={detailRowClass}>
                        <span className={detailLabelClass}>Bathrooms</span>
                        <span className={detailValueClass}>{listing.bathrooms ?? 'N/A'}</span>
                      </div>
                      {listing.square_feet && (
                        <div className={detailRowClass}>
                          <span className={detailLabelClass}>Square Feet</span>
                          <span className={detailValueClass}>{listing.square_feet}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {booking.notes && (
                  <div className="mt-6">
                    <h3 className="font-bold text-gray-900 mb-2">Notes</h3>
                    <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 p-3 rounded-lg">{booking.notes}</p>
                  </div>
                )}

                {(booking.status === 'approved' || booking.status === 'active') && (
                  <div className="mt-6 border-t pt-6">
                    <h3 className="font-medium mb-4">Make Payment</h3>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <p className="text-sm text-blue-800 mb-3">
                        Pay to confirm and secure this booking.
                      </p>
                      <div className="space-y-3">
                        <div>
                          <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                            M-Pesa Phone Number
                          </label>
                          <input
                            type="tel"
                            id="phone"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="0712345678"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            disabled={paymentLoading}
                          />
                        </div>
                        {paymentError && (
                          <p className="text-sm text-red-600">{paymentError}</p>
                        )}
                        {paymentStatus && (
                          <p className="text-sm text-green-600">{paymentStatus}</p>
                        )}
                        <button
                          onClick={handlePayment}
                          disabled={paymentLoading}
                          className="w-full px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {paymentLoading ? 'Processing Payment...' : 'Pay Now with M-Pesa'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-6 flex space-x-4">
                  {booking.status === 'pending' && (
                    <button
                      onClick={handleCancelBooking}
                      disabled={cancelLoading}
                      className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                    >
                      {cancelLoading ? 'Canceling...' : 'Cancel Booking'}
                    </button>
                  )}
                  <Link
                    href={`/dashboard/student/payments`}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    View Payments
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}


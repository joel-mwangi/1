'use client';

import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { studentSidebarItems } from '../page';
import Link from 'next/link';
import { Calendar, MapPin, DollarSign, Home } from 'lucide-react';

export default function StudentBookings() {
  const { data: session } = useSession();
  const router = useRouter();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (session) {
      fetchBookings();
    }
  }, [session]);

  const fetchBookings = async () => {
    try {
      // Fetch bookings
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/student/applications/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) {
        setError('Failed to fetch bookings');
        return;
      }
      const data = await response.json();
      setBookings(data);
    } catch (error) {
      console.error('Error fetching bookings:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleEndTenancy = async (bookingId) => {
    const confirmed = confirm('End this tenancy at the end of next month?');
    if (!confirmed) return;

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/bookings/${bookingId}/end_tenancy/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Failed to submit end tenancy request.');
        return;
      }

      fetchBookings();
    } catch (fetchError) {
      setError(fetchError.message || 'Failed to submit end tenancy request.');
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      active: 'bg-green-100 text-green-800 border-green-200',
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      completed: 'bg-blue-100 text-blue-800 border-blue-200',
      cancelled: 'bg-red-100 text-red-800 border-red-200',
    };
    return colors[status] || 'bg-gray-100 text-gray-800 border-gray-200';
  };

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div>
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">My Bookings</h1>
          <p className="text-gray-600">Manage your accommodation bookings</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-lg">
            <p className="text-red-800 font-medium">Error</p>
            <p className="text-red-600 text-sm mt-1">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-xl shadow-lg p-6 border border-gray-100 animate-pulse">
                <div className="flex gap-6">
                  <div className="w-32 h-32 bg-gray-200 rounded-lg"></div>
                  <div className="flex-1">
                    <div className="h-6 bg-gray-200 rounded w-1/3 mb-3"></div>
                    <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
                    <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white rounded-xl shadow-lg p-12 text-center border border-gray-100">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Calendar className="w-8 h-8 text-blue-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No bookings yet</h3>
            <p className="text-gray-600 mb-6">Start your housing search to find your perfect accommodation</p>
            <Link
              href="/dashboard/student/search"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-md hover:shadow-lg font-medium"
            >
              <Home className="w-5 h-5" />
              Find Accommodation
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {bookings.map((booking) => {
              const listing = booking.listing || {};
              return (
                <div key={booking.id} className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-xl transition-all duration-300">
                  <div className="p-6">
                    <div className="flex flex-col md:flex-row gap-6">
                      {/* Property Image */}
                      <div className="relative w-full md:w-32 h-48 md:h-32 rounded-lg overflow-hidden flex-shrink-0">
                        <img
                          src={listing.image || "/placeholder.png"}
                          alt={listing.title || 'Booked Unit'}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      {/* Booking Details */}
                      <div className="flex-1">
                        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 mb-3">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <h2 className="text-xl font-semibold text-gray-900">{listing.title || 'Booked Unit'}</h2>
                            </div>
                            <div className="flex items-center gap-2 text-gray-600">
                              <MapPin className="w-4 h-4" />
                              <p className="text-sm">{listing.address || 'Address not available'}</p>
                            </div>
                            <div className="text-sm text-gray-600 mt-1">
                              <span className="font-medium">Unit No:</span> {listing.unit_number || 'N/A'}
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(booking.status)}`}>
                            {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                          <div className="flex items-center gap-2 text-gray-600">
                            <Calendar className="w-4 h-4 text-blue-600" />
                            <div>
                              <p className="text-xs text-gray-500">Lease Period</p>
                              <p className="text-sm font-medium">
                                {booking.start_date ? new Date(booking.start_date).toLocaleDateString() : 'TBD'} - {booking.end_date ? new Date(booking.end_date).toLocaleDateString() : 'TBD'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-gray-600">
                            <DollarSign className="w-4 h-4 text-green-600" />
                            <div>
                              <p className="text-xs text-gray-500">Monthly Rent</p>
                              <p className="text-sm font-medium">KSh {booking.monthlyRent?.toLocaleString() || booking.monthly_rent}</p>
                            </div>
                          </div>
                        </div>

                        {(booking.moveOutDate || booking.endRequestStatus) && (
                          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                            <p>
                              <span className="font-semibold">End request:</span>{' '}
                              {booking.endRequestStatus || 'none'}
                            </p>
                            {booking.moveOutDate && (
                              <p>
                                <span className="font-semibold">Planned move-out:</span>{' '}
                                {new Date(booking.moveOutDate).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex gap-3">
                          <Link
                            href={`/dashboard/student/bookings/${booking.id}`}
                            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 text-sm font-medium shadow-sm hover:shadow-md"
                          >
                            View Details
                          </Link>
                          {booking.status === 'approved' && (
                            <Link
                              href={`/dashboard/student/payments?booking=${booking.id}`}
                              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium"
                            >
                              Make Payment
                            </Link>
                          )}
                          {booking.status === 'active' && ['none', 'declined', undefined, null].includes(booking.endRequestStatus) && (
                            <button
                              onClick={() => handleEndTenancy(booking.id)}
                              className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors text-sm font-medium"
                            >
                              End My Tenancy
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}


'use client';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { studentSidebarItems } from '../../page';
import Link from 'next/link';
import TourRequestButton from '@/components/student/TourRequestButton';
import { toast } from 'react-toastify';

export default function ListingDetail() {
  const { data: session } = useSession();
  const { id } = useParams();
  const router = useRouter();
  const [listing, setListing] = useState(null);

  const [error, setError] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [moveInAt, setMoveInAt] = useState('');

  useEffect(() => {
    if (session && id) {
      fetchListing();
    }
  }, [session, id]);

  const fetchListing = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/${id}/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) {
        setError('Failed to fetch listing details');
        return;
      }
      const data = await response.json();
      setListing(data);
    } catch (error) {
      console.error('Error fetching listing:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleApply = async () => {
    if (!moveInAt) {
      toast.error('Please select your move-in date and time.');
      return;
    }

    setBookingLoading(true);
    try {
      if (!session?.accessToken) {
        toast.error('No access token found. Please log in again.');
        return;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/bookings/create_booking/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          listing: id,
          move_in_at: new Date(moveInAt).toISOString(),
          notes: 'Application submitted via student dashboard',
        }),
      });
      
      if (!response.ok) {
        let errorMessage = `Failed to submit application: ${response.status} ${response.statusText}`;
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.detail || errorMessage;
        }
        toast.error(errorMessage);
        return;
      }
      
      toast.success('Application submitted successfully!');
      router.push('/dashboard/student/bookings');
    } catch (error) {
      toast.error(error.message || 'Failed to submit application.');
    } finally {
      setBookingLoading(false);
    }
  };



  if (error) {
    return (
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="p-6">
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200">
            {error}
          </div>
          <Link href="/dashboard/student/search" className="text-blue-600 hover:underline mt-4 inline-block">
            ← Back to Search
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  if (!listing) return null;

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div className="p-6">
        <div className="mb-6">
          <Link href="/dashboard/student/search" className="text-blue-600 hover:underline">
            ← Back to Search
          </Link>
        </div>

        <div className="bg-white rounded-lg shadow overflow-hidden">
          {/* Image Gallery */}
          <div className="relative">
            <img
              src={listing.images?.[0] || "/placeholder.png"}
              alt={listing.title}
              className="w-full h-96 object-cover"
            />
            <div className="absolute top-4 right-4">
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-sm ${
                  listing.status === 'available'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-800'
                }`}>
                  {listing.status_display}
                </span>
                {listing.verified === false && (
                  <span className="px-3 py-1 rounded-full text-sm bg-red-100 text-red-800">
                    Unverified
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold mb-2">{listing.title}</h1>
                <p className="text-gray-600 text-lg">{listing.address}</p>
                <div className="mt-4">
                  <span className="text-3xl font-bold text-blue-600">KSh {listing.price.toLocaleString()}</span>
                  <span className="text-gray-500 ml-1">/month</span>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <div className="rounded-lg border border-gray-200 p-3 bg-gray-50">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Planned Move-In Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={moveInAt}
                    onChange={(e) => setMoveInAt(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    required
                  />
                </div>
                <button
                  onClick={handleApply}
                  disabled={bookingLoading || listing.status !== 'available' || !moveInAt}
                  className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {bookingLoading ? 'Applying...' : 'Apply Now'}
                </button>
                {listing.verified === false && (
                  <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    This listing is pending verification. You can still apply, but verify status before making any payments.
                  </div>
                )}
                <TourRequestButton listing={listing} session={session} />
              </div>
            </div>

            {/* Property Details */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{listing.bedrooms}</div>
                <div className="text-gray-600">Bedrooms</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{listing.bathrooms}</div>
                <div className="text-gray-600">Bathrooms</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{listing.square_feet || 'N/A'}</div>
                <div className="text-gray-600">Sq Ft</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{listing.unit_type_display || listing.property_type_display}</div>
                <div className="text-gray-600">Unit Type</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{listing.lease_term_display || 'Flexible'}</div>
                <div className="text-gray-600">Lease Term</div>
              </div>
            </div>

            {/* Description */}
            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-3">Description</h2>
              <p className="text-gray-700 leading-relaxed">{listing.description}</p>
            </div>

            {/* Amenities */}
            {listing.amenities && listing.amenities.length > 0 && (
              <div className="mb-6">
                <h2 className="text-xl font-semibold mb-3">Amenities</h2>
                <div className="flex flex-wrap gap-2">
                  {listing.amenities.map((amenity, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm"
                    >
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Landlord Info */}
            <div className="border-t pt-6">
              <h2 className="text-xl font-semibold mb-3">Property Manager</h2>
              <div className="flex items-center">
                <div className="w-12 h-12 bg-gray-300 rounded-full flex items-center justify-center">
                  <span className="text-gray-600 font-semibold">
                    {listing.landlord.first_name?.[0] || listing.landlord.email?.[0]?.toUpperCase()}
                  </span>
                </div>
                <div className="ml-4">
                  <p className="font-medium">{listing.landlord.get_full_name || listing.landlord.email}</p>
                  <p className="text-gray-600">Property Owner</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}


'use client';
import { useState } from 'react';
import TourScheduler from './TourScheduler';
import TourCompletionForm from './TourCompletionForm';

export default function TourRequestCard({ tour, onUpdate, session }) {
  const [showScheduler, setShowScheduler] = useState(false);
  const [showCompletionForm, setShowCompletionForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const student = tour.student_details || tour.student || {};

  const unitImage =
    tour.listing?.image ||
    (Array.isArray(tour.listing?.images) && tour.listing.images.length > 0 ? tour.listing.images[0] : null);
  const propertyImage =
    tour.property_details?.cover_image ||
    (Array.isArray(tour.property_details?.images) && tour.property_details.images.length > 0
      ? tour.property_details.images[0]
      : null);
  const thumbnail = unitImage || propertyImage;

  const handleAccept = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/tours/${tour.id}/accept/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to accept tour');
      }

      // Show scheduler after accepting
      setShowScheduler(true);
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error accepting tour:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDecline = async () => {
    if (!confirm('Are you sure you want to decline this tour request?')) {
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/tours/${tour.id}/`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to decline tour');
      }

      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error declining tour:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleProposeTime = () => {
    setShowScheduler(true);
  };

  const formatRequestedDates = (dates) => {
    if (!dates || dates.length === 0) return 'No dates specified';
    
    return dates.map(date => {
      try {
        return new Date(date).toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      } catch (e) {
        return date;
      }
    }).join(', ');
  };

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="mb-3 w-20 h-20 rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
              {thumbnail ? (
                <img
                  src={thumbnail}
                  alt={tour.listing?.title || tour.property?.name || tour.property_details?.name || 'Tour Property'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400">🏠</div>
              )}
            </div>
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-lg font-semibold text-gray-900">
                {tour.property?.name || tour.property_details?.name || 'Property Tour'}
              </h3>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                tour.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                tour.status === 'scheduled' ? 'bg-blue-100 text-blue-800' :
                tour.status === 'completed' ? 'bg-green-100 text-green-800' :
                tour.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                'bg-gray-100 text-gray-800'
              }`}>
                {tour.status.charAt(0).toUpperCase() + tour.status.slice(1)}
              </span>
            </div>

            {/* Property Address */}
            {tour.property?.address && (
              <p className="text-gray-600 text-sm mb-3">
                📍 {tour.property.address}, {tour.property.city}
              </p>
            )}

            {/* Student Information */}
            <div className="mb-3 p-3 bg-gray-50 rounded-lg">
              <p className="text-sm font-medium text-gray-700 mb-1">Student Information</p>
              <p className="text-sm text-gray-900">
                {`${student.first_name || ''} ${student.last_name || ''}`.trim() || student.name || student.email || 'N/A'}
              </p>
              <p className="text-sm text-gray-600">{student.email || 'N/A'}</p>
              {student.phone && (
                <p className="text-sm text-gray-600">📞 {student.phone}</p>
              )}
            </div>

            {/* Specific Unit of Interest */}
            {tour.listing && (
              <div className="mb-3">
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Unit of Interest:</span>{' '}
                  {tour.listing.unit_number || tour.listing.title}
                </p>
              </div>
            )}

            {/* Requested Dates */}
            {tour.requested_dates && tour.requested_dates.length > 0 && (
              <div className="mb-3">
                <p className="text-sm font-medium text-gray-700 mb-1">Requested Dates:</p>
                <div className="text-sm text-gray-600 space-y-1">
                  {tour.requested_dates.map((date, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="text-blue-600">•</span>
                      {formatRequestedDates([date])}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Scheduled Date */}
            {tour.scheduled_date && (
              <div className="mb-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <p className="text-sm font-medium text-blue-900 mb-1">Scheduled For:</p>
                <p className="text-sm text-blue-800">
                  📅 {new Date(tour.scheduled_date).toLocaleString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>
            )}

            {/* Tour Notes (for completed tours) */}
            {tour.status === 'completed' && tour.tour_notes && (
              <div className="mb-3 p-3 bg-green-50 rounded-lg border border-green-200">
                <p className="text-sm font-medium text-green-900 mb-1">Tour Notes:</p>
                <p className="text-sm text-green-800">{tour.tour_notes}</p>
                {tour.student_interest_level && (
                  <p className="text-sm text-green-800 mt-2">
                    <span className="font-medium">Interest Level:</span>{' '}
                    {tour.student_interest_level === 1 ? 'Low' :
                     tour.student_interest_level === 2 ? 'Medium' :
                     tour.student_interest_level === 3 ? 'High' : 'N/A'}
                  </p>
                )}
                {tour.units_shown && tour.units_shown.length > 0 && (
                  <p className="text-sm text-green-800 mt-1">
                    <span className="font-medium">Units Shown:</span> {tour.units_shown.length}
                  </p>
                )}
              </div>
            )}

            {/* Created Date */}
            <p className="text-xs text-gray-500 mt-2">
              Requested: {new Date(tour.created_at).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        {tour.status === 'pending' && (
          <div className="flex gap-3 mt-4">
            <button
              onClick={handleAccept}
              disabled={loading}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Processing...' : 'Accept & Schedule'}
            </button>
            <button
              onClick={handleProposeTime}
              disabled={loading}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Propose Time
            </button>
            <button
              onClick={handleDecline}
              disabled={loading}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Decline
            </button>
          </div>
        )}

        {tour.status === 'scheduled' && (
          <div className="flex gap-3 mt-4">
            <button
              onClick={() => setShowCompletionForm(true)}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              Complete Tour
            </button>
            <button
              onClick={() => setShowScheduler(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Reschedule
            </button>
          </div>
        )}
      </div>

      {/* Tour Scheduler Modal */}
      {showScheduler && (
        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <TourScheduler
            tour={tour}
            session={session}
            onScheduled={() => {
              setShowScheduler(false);
              if (onUpdate) onUpdate();
            }}
            onClose={() => setShowScheduler(false)}
          />
        </div>
      )}

      {/* Tour Completion Form */}
      {showCompletionForm && (
        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <TourCompletionForm
            tour={tour}
            session={session}
            onCompleted={() => {
              setShowCompletionForm(false);
              if (onUpdate) onUpdate();
            }}
            onClose={() => setShowCompletionForm(false)}
          />
        </div>
      )}
    </div>
  );
}

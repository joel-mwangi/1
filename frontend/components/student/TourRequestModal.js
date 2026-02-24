'use client';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';

export default function TourRequestModal({ listing, session, onClose, onSuccess }) {
  const [selectedDates, setSelectedDates] = useState(['', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const getFriendlyTourError = (status, errorData) => {
    if (status === 403) {
      return 'You need a student account to request a property tour.';
    }
    const fieldMessage = errorData?.listing?.[0] || errorData?.property?.[0];
    if (fieldMessage && String(fieldMessage).toLowerCase().includes('already have an active tour request')) {
      return 'You already requested a tour for this place. Check My Tours for status updates.';
    }
    return fieldMessage || errorData?.detail || errorData?.error || 'Failed to request tour';
  };

  const getPropertyIdFromListing = (listingData) => {
    if (!listingData) return null;
    if (listingData.parent_property && typeof listingData.parent_property !== 'object') {
      return listingData.parent_property;
    }
    if (listingData.parent_property?.id) {
      return listingData.parent_property.id;
    }
    if (listingData.property && typeof listingData.property !== 'object') {
      return listingData.property;
    }
    if (listingData.property?.id) {
      return listingData.property.id;
    }
    return null;
  };

  const handleDateChange = (index, value) => {
    const newDates = [...selectedDates];
    newDates[index] = value;
    setSelectedDates(newDates);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Filter out empty dates
    const requestedDates = selectedDates.filter(date => date.trim() !== '');

    if (requestedDates.length === 0) {
      const message = 'Please select at least one preferred date';
      setError(message);
      toast.info(message);
      return;
    }

    // Validate all dates are in the future
    const now = new Date();
    for (const date of requestedDates) {
      if (new Date(date) <= now) {
        const message = 'All dates must be in the future';
        setError(message);
        toast.info(message);
        return;
      }
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/landlord/tours/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            property: getPropertyIdFromListing(listing),
            listing: listing.id,
            requested_dates: requestedDates,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        const message = getFriendlyTourError(response.status, errorData);
        setError(message);
        toast.error(message);
        return;
      }

      toast.success('Tour request submitted successfully.');
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } catch (error) {
      console.error('Error requesting tour:', error);
      const message = getFriendlyErrorMessage(error, 'Failed to request tour.');
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  // Get minimum datetime (current time + 24 hours)
  const getMinDateTime = () => {
    const now = new Date();
    now.setHours(now.getHours() + 24);
    return now.toISOString().slice(0, 16);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Request Property Tour</h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Property Info */}
          <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-sm font-medium text-blue-900">{listing.title}</p>
            <p className="text-sm text-blue-800">{listing.address}</p>
            {listing.property?.name && (
              <p className="text-xs text-blue-700 mt-1">
                Property: {listing.property.name}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Your Preferred Dates and Times
              </label>
              <p className="text-xs text-gray-500 mb-3">
                Choose up to 3 preferred dates. The property manager will confirm one of these times or propose an alternative.
              </p>

              {/* Date Inputs */}
              <div className="space-y-3">
                {[0, 1, 2].map((index) => (
                  <div key={index}>
                    <label className="block text-xs text-gray-600 mb-1">
                      Option {index + 1} {index === 0 && '*'}
                    </label>
                    <input
                      type="datetime-local"
                      value={selectedDates[index]}
                      onChange={(e) => handleDateChange(index, e.target.value)}
                      min={getMinDateTime()}
                      required={index === 0}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                ))}
              </div>

              <p className="mt-2 text-xs text-gray-500">
                Tours must be scheduled at least 24 hours in advance
              </p>
            </div>

            {/* Additional Information */}
            <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs text-gray-700">
                <strong>What to expect:</strong>
              </p>
              <ul className="text-xs text-gray-600 mt-1 space-y-1 list-disc list-inside">
                <li>The property manager will review your request</li>
                <li>You'll receive a confirmation with the scheduled time</li>
                <li>The tour typically lasts 30-45 minutes</li>
                <li>You can view the unit and ask questions</li>
              </ul>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
                {error}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Requesting...' : 'Request Tour'}
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}


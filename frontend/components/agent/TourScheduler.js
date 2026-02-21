'use client';
import { useState, useEffect } from 'react';

export default function TourScheduler({ tour, session, onScheduled, onClose }) {
  const [scheduledDate, setScheduledDate] = useState('');
  const [selectedUnits, setSelectedUnits] = useState([]);
  const [availableUnits, setAvailableUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (tour.property?.id) {
      fetchAvailableUnits();
    }
  }, [tour.property?.id]);

  const fetchAvailableUnits = async () => {
    setLoadingUnits(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/properties/${tour.property.id}/units/`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch units');
      const data = await response.json();
      setAvailableUnits(data);
      
      // Pre-select the unit of interest if specified
      if (tour.listing?.id) {
        setSelectedUnits([tour.listing.id]);
      }
    } catch (error) {
      console.error('Error fetching units:', error);
      // Don't show error, just continue without units
      setAvailableUnits([]);
    } finally {
      setLoadingUnits(false);
    }
  };

  const handleUnitToggle = (unitId) => {
    setSelectedUnits(prev => {
      if (prev.includes(unitId)) {
        return prev.filter(id => id !== unitId);
      } else {
        return [...prev, unitId];
      }
    });
  };

  const handleSchedule = async (e) => {
    e.preventDefault();
    
    if (!scheduledDate) {
      setError('Please select a date and time');
      return;
    }

    // Validate date is in the future
    const selectedDateTime = new Date(scheduledDate);
    if (selectedDateTime <= new Date()) {
      setError('Tour date must be in the future');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/tours/${tour.id}/schedule/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            scheduled_date: scheduledDate,
            units_shown: selectedUnits,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to schedule tour');
      }

      if (onScheduled) onScheduled();
      if (onClose) onClose();
    } catch (error) {
      console.error('Error scheduling tour:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Get minimum datetime (current time + 1 hour)
  const getMinDateTime = () => {
    const now = new Date();
    now.setHours(now.getHours() + 1);
    return now.toISOString().slice(0, 16);
  };

  return (
    <div className="bg-white rounded-lg">
      <div className="p-6">
        <h3 className="text-lg font-semibold mb-4">Schedule Tour</h3>

        <form onSubmit={handleSchedule} className="space-y-4">
          {/* Date and Time Picker */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Date and Time *
            </label>
            <input
              type="datetime-local"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              min={getMinDateTime()}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="mt-1 text-xs text-gray-500">
              Tour must be scheduled at least 1 hour in advance
            </p>
          </div>

          {/* Student's Requested Dates (for reference) */}
          {tour.requested_dates && tour.requested_dates.length > 0 && (
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-sm font-medium text-blue-900 mb-2">
                Student's Preferred Dates:
              </p>
              <div className="space-y-1">
                {tour.requested_dates.map((date, index) => (
                  <div key={index} className="text-sm text-blue-800 flex items-center gap-2">
                    <span>•</span>
                    <span>{new Date(date).toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => setScheduledDate(new Date(date).toISOString().slice(0, 16))}
                      className="ml-auto text-xs text-blue-600 hover:underline"
                    >
                      Use this
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Units to Show */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Units to Show (Optional)
            </label>
            {loadingUnits ? (
              <div className="text-sm text-gray-500">Loading units...</div>
            ) : availableUnits.length > 0 ? (
              <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-3">
                {availableUnits.map(unit => (
                  <label
                    key={unit.id}
                    className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedUnits.includes(unit.id)}
                      onChange={() => handleUnitToggle(unit.id)}
                      className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">
                        {unit.unit_number || unit.title}
                      </p>
                      <p className="text-xs text-gray-500">
                        {unit.bedrooms} bed, {unit.bathrooms} bath - ${unit.price}/mo
                      </p>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        unit.status === 'available'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {unit.status}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No units available to select</p>
            )}
            {selectedUnits.length > 0 && (
              <p className="mt-2 text-xs text-gray-600">
                {selectedUnits.length} unit(s) selected
              </p>
            )}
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
              disabled={loading || !scheduledDate}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Scheduling...' : 'Schedule Tour'}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

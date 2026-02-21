'use client';
import { useState, useEffect } from 'react';

export default function TourCompletionForm({ tour, session, onCompleted, onClose }) {
  const [tourNotes, setTourNotes] = useState('');
  const [interestLevel, setInterestLevel] = useState('');
  const [selectedUnits, setSelectedUnits] = useState([]);
  const [availableUnits, setAvailableUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (tour.property?.id) {
      fetchAvailableUnits();
    }
    // Pre-populate with existing data if available
    if (tour.units_shown && tour.units_shown.length > 0) {
      setSelectedUnits(tour.units_shown);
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
    } catch (error) {
      console.error('Error fetching units:', error);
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

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!tourNotes.trim()) {
      setError('Please provide tour notes');
      return;
    }

    if (!interestLevel) {
      setError('Please select student interest level');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/tours/${tour.id}/complete/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tour_notes: tourNotes,
            student_interest_level: parseInt(interestLevel),
            units_shown: selectedUnits,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to complete tour');
      }

      if (onCompleted) onCompleted();
      if (onClose) onClose();
    } catch (error) {
      console.error('Error completing tour:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg">
      <div className="p-6">
        <h3 className="text-lg font-semibold mb-4">Complete Tour</h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Tour Information */}
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-sm font-medium text-blue-900 mb-1">Tour Details</p>
            <p className="text-sm text-blue-800">
              Property: {tour.property?.name}
            </p>
            <p className="text-sm text-blue-800">
              Student: {tour.student?.first_name} {tour.student?.last_name}
            </p>
            {tour.scheduled_date && (
              <p className="text-sm text-blue-800">
                Date: {new Date(tour.scheduled_date).toLocaleString()}
              </p>
            )}
          </div>

          {/* Tour Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Tour Notes *
            </label>
            <textarea
              value={tourNotes}
              onChange={(e) => setTourNotes(e.target.value)}
              required
              rows={5}
              placeholder="Describe the tour, student's reactions, questions asked, concerns raised, etc."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            />
            <p className="mt-1 text-xs text-gray-500">
              These notes will be visible to the landlord
            </p>
          </div>

          {/* Student Interest Level */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Student Interest Level *
            </label>
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setInterestLevel('1')}
                className={`p-3 rounded-lg border-2 transition-all ${
                  interestLevel === '1'
                    ? 'border-red-500 bg-red-50 text-red-700'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="text-2xl mb-1">😐</div>
                <div className="text-sm font-medium">Low</div>
                <div className="text-xs text-gray-500">Not interested</div>
              </button>
              <button
                type="button"
                onClick={() => setInterestLevel('2')}
                className={`p-3 rounded-lg border-2 transition-all ${
                  interestLevel === '2'
                    ? 'border-yellow-500 bg-yellow-50 text-yellow-700'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="text-2xl mb-1">🙂</div>
                <div className="text-sm font-medium">Medium</div>
                <div className="text-xs text-gray-500">Somewhat interested</div>
              </button>
              <button
                type="button"
                onClick={() => setInterestLevel('3')}
                className={`p-3 rounded-lg border-2 transition-all ${
                  interestLevel === '3'
                    ? 'border-green-500 bg-green-50 text-green-700'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="text-2xl mb-1">😍</div>
                <div className="text-sm font-medium">High</div>
                <div className="text-xs text-gray-500">Very interested</div>
              </button>
            </div>
          </div>

          {/* Units Shown */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Units Shown During Tour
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
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No units available</p>
            )}
            {selectedUnits.length > 0 && (
              <p className="mt-2 text-xs text-gray-600">
                {selectedUnits.length} unit(s) shown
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
              disabled={loading || !tourNotes.trim() || !interestLevel}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Completing...' : 'Complete Tour'}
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

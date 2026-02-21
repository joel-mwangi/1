'use client';
import { useState } from 'react';

export default function InspectionReport({ inspection, session, onClose, onUpdate, isLandlord = false }) {
  const [landlordNotes, setLandlordNotes] = useState(inspection.landlord_notes || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLandlordReview = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/inspections/${inspection.id}/review/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            landlord_reviewed: true,
            landlord_notes: landlordNotes,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.detail || 'Failed to submit review');
      }

      const data = await response.json();
      
      if (onUpdate) {
        onUpdate(data.inspection || data);
      }
    } catch (error) {
      console.error('Error submitting review:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pass':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'fail':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'needs_attention':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pass':
        return (
          <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
        );
      case 'fail':
        return (
          <svg className="w-5 h-5 text-red-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
          </svg>
        );
      case 'needs_attention':
        return (
          <svg className="w-5 h-5 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        );
      default:
        return null;
    }
  };

  const formatItemKey = (key) => {
    return key
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const checklistData = inspection.checklist_data || {};
  const passedItems = Object.values(checklistData).filter(item => item.status === 'pass').length;
  const failedItems = Object.values(checklistData).filter(item => item.status === 'fail').length;
  const needsAttentionItems = Object.values(checklistData).filter(item => item.status === 'needs_attention').length;
  const totalItems = Object.keys(checklistData).length;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 p-6 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Inspection Report</h2>
              <p className="text-sm text-gray-600 mt-1">
                {inspection.property_details?.name} - {inspection.inspection_type_display}
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-6">
          {/* Inspection Details */}
          <div className="mb-6 bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Inspection Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Property</p>
                <p className="font-medium text-gray-900">{inspection.property_details?.name}</p>
              </div>
              <div>
                <p className="text-gray-600">Inspection Type</p>
                <p className="font-medium text-gray-900">{inspection.inspection_type_display}</p>
              </div>
              <div>
                <p className="text-gray-600">Inspection Scope</p>
                <p className="font-medium text-gray-900">{inspection.inspection_scope_display}</p>
              </div>
              <div>
                <p className="text-gray-600">Conducted By</p>
                <p className="font-medium text-gray-900">
                  {inspection.agent_details?.first_name} {inspection.agent_details?.last_name}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Scheduled Date</p>
                <p className="font-medium text-gray-900">
                  {new Date(inspection.scheduled_date).toLocaleString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Completed Date</p>
                <p className="font-medium text-gray-900">
                  {inspection.completed_date
                    ? new Date(inspection.completed_date).toLocaleString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : 'Not completed'}
                </p>
              </div>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Checklist Summary</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <p className="text-sm text-gray-600 mb-1">Total Items</p>
                <p className="text-2xl font-bold text-gray-900">{totalItems}</p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-sm text-green-600 mb-1">Passed</p>
                <p className="text-2xl font-bold text-green-900">{passedItems}</p>
              </div>
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-600 mb-1">Failed</p>
                <p className="text-2xl font-bold text-red-900">{failedItems}</p>
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <p className="text-sm text-yellow-600 mb-1">Needs Attention</p>
                <p className="text-2xl font-bold text-yellow-900">{needsAttentionItems}</p>
              </div>
            </div>
          </div>

          {/* Checklist Results */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Checklist Results</h3>
            <div className="space-y-3">
              {Object.entries(checklistData).map(([itemKey, itemData]) => (
                <div key={itemKey} className={`border rounded-lg p-4 ${getStatusColor(itemData.status)}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-1">
                      {getStatusIcon(itemData.status)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium text-gray-900">{formatItemKey(itemKey)}</h4>
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-white border">
                          {itemData.status === 'pass' ? 'Pass' :
                           itemData.status === 'fail' ? 'Fail' :
                           itemData.status === 'needs_attention' ? 'Needs Attention' :
                           'Pending'}
                        </span>
                      </div>
                      {itemData.notes && (
                        <p className="text-sm text-gray-700">{itemData.notes}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Issues Found */}
          {inspection.issues_found && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Issues Found</h3>
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-gray-900 whitespace-pre-wrap">{inspection.issues_found}</p>
              </div>
            </div>
          )}

          {/* Inspection Photos */}
          {inspection.photos && inspection.photos.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Inspection Photos</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {inspection.photos.map((photo, index) => (
                  <div key={index} className="relative group">
                    <img
                      src={photo}
                      alt={`Inspection photo ${index + 1}`}
                      className="w-full h-32 object-cover rounded-lg border border-gray-300 cursor-pointer hover:opacity-90 transition-opacity"
                      onClick={() => window.open(photo, '_blank')}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Units Inspected */}
          {inspection.units_inspected && inspection.units_inspected.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Units Inspected</h3>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <p className="text-gray-900">{inspection.units_inspected.length} unit(s) inspected</p>
              </div>
            </div>
          )}

          {/* Landlord Review Section */}
          {isLandlord && inspection.status === 'completed' && (
            <div className="mb-6 border-t border-gray-200 pt-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Landlord Review</h3>
              
              {error && (
                <div className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
                  {error}
                </div>
              )}

              {inspection.landlord_reviewed ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    <p className="font-medium text-green-900">Reviewed</p>
                  </div>
                  {inspection.landlord_notes && (
                    <p className="text-gray-900 mt-2">{inspection.landlord_notes}</p>
                  )}
                </div>
              ) : (
                <div>
                  <label htmlFor="landlord_notes" className="block text-sm font-medium text-gray-700 mb-2">
                    Review Notes
                  </label>
                  <textarea
                    id="landlord_notes"
                    value={landlordNotes}
                    onChange={(e) => setLandlordNotes(e.target.value)}
                    placeholder="Add your review notes..."
                    rows={4}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent mb-4"
                  />
                  <button
                    onClick={handleLandlordReview}
                    disabled={loading}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {loading ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Close Button */}
          <div className="flex justify-end pt-4 border-t border-gray-200">
            <button
              onClick={onClose}
              className="px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

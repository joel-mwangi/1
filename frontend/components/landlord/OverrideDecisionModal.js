"use client";
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { X, AlertTriangle, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function OverrideDecisionModal({ recommendation, onClose, onSuccess }) {
  const { data: session } = useSession();
  const [overrideDecision, setOverrideDecision] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState('');

  // Calculate time remaining until override deadline
  useEffect(() => {
    if (!recommendation?.override_deadline) return;

    const updateTimeRemaining = () => {
      const deadline = new Date(recommendation.override_deadline);
      const now = new Date();
      const diff = deadline - now;

      if (diff <= 0) {
        setTimeRemaining('Expired');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (hours > 0) {
        setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
      } else if (minutes > 0) {
        setTimeRemaining(`${minutes}m ${seconds}s`);
      } else {
        setTimeRemaining(`${seconds}s`);
      }
    };

    updateTimeRemaining();
    const interval = setInterval(updateTimeRemaining, 1000);

    return () => clearInterval(interval);
  }, [recommendation]);

  const handleOverrideClick = (decision) => {
    setOverrideDecision(decision);
    setShowConfirmation(true);
    setError('');
  };

  const handleConfirmOverride = async () => {
    if (!overrideDecision) return;

    try {
      setSubmitting(true);
      setError('');

      const res = await fetch(
        `${API_BASE_URL}/api/agents/recommendations/${recommendation.id}/override/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            decision: overrideDecision
          }),
        }
      );

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to override decision');
      }

      // Success
      onSuccess();
    } catch (err) {
      console.error('Error overriding decision:', err);
      setError(err.message || 'Failed to override decision');
      setShowConfirmation(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelConfirmation = () => {
    setShowConfirmation(false);
    setOverrideDecision('');
    setError('');
  };

  // Check if override period has expired
  const isExpired = recommendation?.override_deadline && 
    new Date(recommendation.override_deadline) <= new Date();

  // Check if already overridden
  const isAlreadyOverridden = recommendation?.landlord_overridden;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Override Agent Decision</h2>
            <p className="mt-1 text-sm text-gray-500">
              Review and override the agent's recommendation
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            </div>
          )}

          {/* Override Period Status */}
          {recommendation?.is_final_decision && (
            <div className={`rounded-lg p-4 border ${
              isExpired 
                ? 'bg-red-50 border-red-200' 
                : isAlreadyOverridden
                ? 'bg-gray-50 border-gray-200'
                : 'bg-yellow-50 border-yellow-200'
            }`}>
              <div className="flex items-start space-x-3">
                <Clock className={`h-5 w-5 flex-shrink-0 mt-0.5 ${
                  isExpired 
                    ? 'text-red-600' 
                    : isAlreadyOverridden
                    ? 'text-gray-600'
                    : 'text-yellow-600'
                }`} />
                <div className="flex-1">
                  <h3 className={`text-sm font-semibold ${
                    isExpired 
                      ? 'text-red-900' 
                      : isAlreadyOverridden
                      ? 'text-gray-900'
                      : 'text-yellow-900'
                  }`}>
                    {isExpired 
                      ? 'Override Period Expired' 
                      : isAlreadyOverridden
                      ? 'Decision Already Overridden'
                      : 'Override Period Active'}
                  </h3>
                  <p className={`text-sm mt-1 ${
                    isExpired 
                      ? 'text-red-700' 
                      : isAlreadyOverridden
                      ? 'text-gray-700'
                      : 'text-yellow-700'
                  }`}>
                    {isExpired 
                      ? 'The 24-hour override period has expired. This decision is now final.' 
                      : isAlreadyOverridden
                      ? `You overrode this decision on ${new Date(recommendation.landlord_reviewed_at).toLocaleString()}.`
                      : `You have ${timeRemaining} remaining to override this decision.`}
                  </p>
                  {!isExpired && !isAlreadyOverridden && (
                    <p className="text-xs text-yellow-600 mt-2">
                      Deadline: {new Date(recommendation.override_deadline).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Recommendation Details */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Agent's Recommendation</h3>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Agent:</span>
                <span className="text-sm font-medium text-gray-900">
                  {recommendation?.agent_details?.name || recommendation?.agent_details?.email || 'Unknown'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Property:</span>
                <span className="text-sm font-medium text-gray-900">
                  {recommendation?.property_details?.name || 'Unknown'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Recommendation:</span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  recommendation?.recommendation === 'approve'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}>
                  {recommendation?.recommendation === 'approve' ? (
                    <>
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Approve
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3 w-3 mr-1" />
                      Reject
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Rating:</span>
                <span className="text-sm font-medium text-gray-900">
                  {recommendation?.rating}/5
                </span>
              </div>

              {recommendation?.notes && (
                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-600 mb-1">Notes:</p>
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">
                    {recommendation.notes}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-gray-200">
                <p className="text-sm text-gray-600 mb-1">Submitted:</p>
                <p className="text-sm text-gray-900">
                  {new Date(recommendation?.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Confirmation Dialog */}
          {showConfirmation ? (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-orange-900 mb-2">
                    Confirm Override
                  </h3>
                  <p className="text-sm text-orange-700 mb-4">
                    Are you sure you want to override the agent's recommendation and{' '}
                    <span className="font-semibold">
                      {overrideDecision === 'approve' ? 'approve' : 'reject'}
                    </span>{' '}
                    this application? This action cannot be undone.
                  </p>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={handleCancelConfirmation}
                      disabled={submitting}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleConfirmOverride}
                      disabled={submitting}
                      className="px-4 py-2 text-sm font-medium text-white bg-orange-600 border border-transparent rounded-lg hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                    >
                      {submitting ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          <span>Overriding...</span>
                        </>
                      ) : (
                        <span>Confirm Override</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Override Actions */
            !isExpired && !isAlreadyOverridden && recommendation?.is_final_decision && (
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-3">
                  Override Decision
                </h3>
                <p className="text-sm text-gray-600 mb-4">
                  Select your decision to override the agent's recommendation:
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    onClick={() => handleOverrideClick('approve')}
                    disabled={submitting}
                    className="p-4 border-2 border-green-300 rounded-lg hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-green-100 rounded-lg">
                        <CheckCircle className="h-6 w-6 text-green-600" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold text-gray-900">Approve Application</p>
                        <p className="text-xs text-gray-600">Override to approve this student</p>
                      </div>
                    </div>
                  </button>

                  <button
                    onClick={() => handleOverrideClick('reject')}
                    disabled={submitting}
                    className="p-4 border-2 border-red-300 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-red-100 rounded-lg">
                        <XCircle className="h-6 w-6 text-red-600" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold text-gray-900">Reject Application</p>
                        <p className="text-xs text-gray-600">Override to reject this student</p>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )
          )}

          {/* Info Message for Non-Final Decisions */}
          {!recommendation?.is_final_decision && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-blue-800">
                  This is a recommendation-only decision. The agent does not have full delegation 
                  permissions, so you need to manually approve or reject the application through 
                  the normal booking management process.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

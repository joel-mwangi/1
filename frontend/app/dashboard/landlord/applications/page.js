'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { landlordSidebarItems } from '../page';
import OverrideDecisionModal from '@/components/landlord/OverrideDecisionModal';
import { CheckCircle, XCircle, Star, User, AlertCircle } from 'lucide-react';

export default function ApplicationsPage() {
  const { data: session, status } = useSession();
  const [applications, setApplications] = useState([]);
  const [recommendations, setRecommendations] = useState({});
  const [error, setError] = useState('');
  const [selectedRecommendation, setSelectedRecommendation] = useState(null);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [tenancyDecisionDates, setTenancyDecisionDates] = useState({});

  useEffect(() => {
    if (status === 'authenticated') {
      fetchApplications();
      fetchRecommendations();
    }
  }, [status]);

  const fetchApplications = async () => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/applications/`,
        {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch applications');
      }

      const data = await response.json();
      setApplications(data);
    } catch (error) {
      console.error('Error fetching applications:', error);
      setError(error.message);
    }
  };

  const fetchRecommendations = async () => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/recommendations/`,
        {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        // Create a map of booking_id -> recommendation
        const recMap = {};
        data.forEach(rec => {
          if (rec.booking) {
            recMap[rec.booking] = rec;
          }
        });
        setRecommendations(recMap);
      }
    } catch (error) {
      console.error('Error fetching recommendations:', error);
    }
  };

  const handleApplicationAction = async (
    applicationId,
    action,
    reason = ''
  ) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/applications/${applicationId}/`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({ action, reason }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to update application');
      }

      fetchApplications(); // refresh list
    } catch (error) {
      console.error('Error updating application:', error);
      setError(error.message);
    }
  };

  const handleTenancyDecision = async (bookingId, decision) => {
    try {
      const payload = { decision };
      const selectedDate = tenancyDecisionDates[bookingId];
      if (decision === 'approve' && selectedDate) {
        payload.move_out_date = selectedDate;
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/bookings/${bookingId}/review_end_tenancy/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to review tenancy end request');
      }

      fetchApplications();
    } catch (decisionError) {
      console.error('Error reviewing tenancy end request:', decisionError);
      setError(decisionError.message);
    }
  };

  if (!session) {
    return <div className="text-center p-4">Unauthorized</div>;
  }

  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">
          Rental Applications
        </h1>

        {error && (
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 mb-4">
            {error}
          </div>
        )}

        <div className="bg-white rounded-lg shadow">
            {applications.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                No applications received yet
              </div>
            ) : (
              <div className="divide-y">
                {applications.map((application) => (
                <div
                  key={application.id}
                  className="p-6 hover:bg-gray-50"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-start space-x-4">
                      <img
                        src={
                          application.student.avatar ||
                          '/default-avatar.png'
                        }
                        alt={application.student.name}
                        className="w-12 h-12 rounded-full"
                      />
                      <div>
                        <h3 className="font-semibold">
                          {application.student.name}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {application.student.email}
                        </p>
                        <p className="text-sm text-gray-600">
                          {application.student.university}
                        </p>

                        <div className="mt-2">
                          <span className="text-sm font-medium">
                            Applied for:{' '}
                          </span>
                          <span className="text-sm text-gray-600">
                            {application.listing.title}
                          </span>
                        </div>

                        <div className="mt-1">
                          <span className="text-sm font-medium">
                            Applied on:{' '}
                          </span>
                          <span className="text-sm text-gray-600">
                            {new Date(
                              application.created_at
                            ).toLocaleDateString()}
                          </span>
                        </div>

                        <div className="mt-1">
                          <span className="text-sm font-medium">
                            Planned move-in:{' '}
                          </span>
                          <span className="text-sm text-gray-600">
                            {application.move_in_at
                              ? new Date(application.move_in_at).toLocaleString()
                              : 'Not provided'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col space-y-2">
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          application.status === 'pending'
                            ? 'bg-yellow-100 text-yellow-800'
                            : application.status === 'approved'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {application.status}
                      </span>

                      {application.status === 'pending' && (
                        <div className="flex space-x-2">
                          <button
                            onClick={() =>
                              handleApplicationAction(
                                application.id,
                                'approve'
                              )
                            }
                            className="px-3 py-1 bg-green-500 text-white rounded text-sm hover:bg-green-600"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              handleApplicationAction(
                                application.id,
                                'reject'
                              )
                            }
                            className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {application.end_request_status && application.end_request_status !== 'none' && (
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            application.end_request_status === 'requested'
                              ? 'bg-amber-100 text-amber-800'
                              : application.end_request_status === 'approved'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          Tenancy End: {application.end_request_status}
                        </span>
                      )}
                    </div>
                  </div>

                  {application.message && (
                    <div className="mt-4 p-3 bg-gray-50 rounded">
                      <p className="text-sm text-gray-700">
                        {application.message}
                      </p>
                    </div>
                  )}

                  {application.end_request_status && application.end_request_status !== 'none' && (
                    <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded">
                      <p className="text-sm text-amber-800">
                        <span className="font-semibold">Requested move-out:</span>{' '}
                        {application.move_out_date
                          ? new Date(application.move_out_date).toLocaleDateString()
                          : 'Not set'}
                      </p>
                      {application.notice_submitted_at && (
                        <p className="text-xs text-amber-700 mt-1">
                          Notice submitted: {new Date(application.notice_submitted_at).toLocaleString()}
                        </p>
                      )}

                      {application.end_request_status === 'requested' && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            type="date"
                            value={tenancyDecisionDates[application.id] || ''}
                            onChange={(event) =>
                              setTenancyDecisionDates((prev) => ({
                                ...prev,
                                [application.id]: event.target.value,
                              }))
                            }
                            className="px-2 py-1 border border-amber-300 rounded text-sm"
                          />
                          <button
                            onClick={() => handleTenancyDecision(application.id, 'approve')}
                            className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700"
                          >
                            Approve End
                          </button>
                          <button
                            onClick={() => handleTenancyDecision(application.id, 'decline')}
                            className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
                          >
                            Decline End
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Agent Recommendation */}
                  {recommendations[application.id] && (
                    <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className="p-2 bg-blue-100 rounded-lg">
                            <User className="w-5 h-5 text-blue-600" />
                          </div>
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-blue-900 mb-1">
                              Agent Recommendation
                            </h4>
                            <div className="space-y-2">
                              <div className="flex items-center space-x-2">
                                <span className="text-xs text-blue-700">Agent:</span>
                                <span className="text-xs font-medium text-blue-900">
                                  {recommendations[application.id].agent_details?.name || 
                                   recommendations[application.id].agent_details?.email}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <span className="text-xs text-blue-700">Recommendation:</span>
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                  recommendations[application.id].recommendation === 'approve'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                                }`}>
                                  {recommendations[application.id].recommendation === 'approve' ? (
                                    <>
                                      <CheckCircle className="w-3 h-3 mr-1" />
                                      Approve
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="w-3 h-3 mr-1" />
                                      Reject
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <span className="text-xs text-blue-700">Rating:</span>
                                <div className="flex items-center">
                                  {[...Array(5)].map((_, i) => (
                                    <Star
                                      key={i}
                                      className={`w-3 h-3 ${
                                        i < recommendations[application.id].rating
                                          ? 'text-yellow-400 fill-yellow-400'
                                          : 'text-gray-300'
                                      }`}
                                    />
                                  ))}
                                  <span className="ml-1 text-xs font-medium text-blue-900">
                                    {recommendations[application.id].rating}/5
                                  </span>
                                </div>
                              </div>
                              {recommendations[application.id].notes && (
                                <div className="mt-2 pt-2 border-t border-blue-200">
                                  <p className="text-xs text-blue-700 mb-1">Notes:</p>
                                  <p className="text-xs text-blue-900 whitespace-pre-wrap">
                                    {recommendations[application.id].notes}
                                  </p>
                                </div>
                              )}
                              {recommendations[application.id].is_final_decision && (
                                <div className="mt-2 pt-2 border-t border-blue-200">
                                  <div className="flex items-center space-x-2">
                                    <AlertCircle className="w-4 h-4 text-orange-600" />
                                    <span className="text-xs font-medium text-orange-700">
                                      Full Delegation - 24h Override Period
                                    </span>
                                  </div>
                                  {recommendations[application.id].override_deadline && (
                                    <p className="text-xs text-orange-600 mt-1">
                                      Override by: {new Date(recommendations[application.id].override_deadline).toLocaleString()}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        {recommendations[application.id].is_final_decision && 
                         !recommendations[application.id].landlord_overridden && (
                          <button
                            onClick={() => {
                              setSelectedRecommendation(recommendations[application.id]);
                              setShowOverrideModal(true);
                            }}
                            className="ml-4 px-3 py-1.5 bg-orange-500 text-white rounded text-xs hover:bg-orange-600 whitespace-nowrap"
                          >
                            Override
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Override Decision Modal */}
      {showOverrideModal && selectedRecommendation && (
        <OverrideDecisionModal
          recommendation={selectedRecommendation}
          onClose={() => {
            setShowOverrideModal(false);
            setSelectedRecommendation(null);
          }}
          onSuccess={() => {
            setShowOverrideModal(false);
            setSelectedRecommendation(null);
            fetchApplications();
            fetchRecommendations();
          }}
        />
      )}
    </DashboardLayout>
  );
}

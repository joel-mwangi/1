'use client';

import { toast } from 'react-toastify';
import { getApiErrorMessage, getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { landlordSidebarItems } from '../page';
import ApplicationsFilters from '@/components/landlord/ApplicationsFilters';
import ApplicationCard from '@/components/landlord/ApplicationCard';

export default function ApplicationsPage() {
  const { data: session, status } = useSession();
  const [applications, setApplications] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyActions, setBusyActions] = useState({});
  const [tenancyDecisionDates, setTenancyDecisionDates] = useState({});
  const [selectedApplicationId, setSelectedApplicationId] = useState(null);
  const [filters, setFilters] = useState({
    status: 'all',
    search: '',
    tenancyEnd: 'all',
  });

  useEffect(() => {
    if (status === 'authenticated' && session?.accessToken) {
      fetchApplications();
    }
  }, [status, session]);

  const filteredApplications = useMemo(() => {
    const searchTerm = filters.search.trim().toLowerCase();
    return applications.filter((application) => {
      const matchesStatus = filters.status === 'all' || application.status === filters.status;
      const endStatus = application.end_request_status || 'none';
      const matchesTenancyEnd =
        filters.tenancyEnd === 'all' || endStatus === filters.tenancyEnd;
      if (!searchTerm) return matchesStatus && matchesTenancyEnd;

      const searchText = [
        application.student?.name,
        application.student?.email,
        application.student?.university,
        application.listing?.title,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return matchesStatus && matchesTenancyEnd && searchText.includes(searchTerm);
    });
  }, [applications, filters]);

  const isDefaultView =
    filters.status === 'all' &&
    filters.search.trim() === '' &&
    filters.tenancyEnd === 'all';

  const defaultRentalApplications = useMemo(
    () => applications.filter((application) => (application.end_request_status || 'none') === 'none'),
    [applications]
  );

  const defaultTenancyApplications = useMemo(
    () => applications.filter((application) => (application.end_request_status || 'none') !== 'none'),
    [applications]
  );

  const selectedApplication = useMemo(
    () => applications.find((application) => String(application.id) === String(selectedApplicationId)) || null,
    [applications, selectedApplicationId]
  );

  const setBusy = (key, value) => {
    setBusyActions((prev) => ({ ...prev, [key]: value }));
  };

  const fetchApplications = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/applications/`,
        {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Failed to fetch applications.'));
      }

      const data = await response.json();
      setApplications(data);
    } catch (error) {
      console.error('Error fetching applications:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleApplicationAction = async (applicationId, action, reason = '') => {
    const actionKey = `${applicationId}-${action}`;
    try {
      setBusy(actionKey, true);
      setError('');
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
        throw new Error(await getApiErrorMessage(response, 'Failed to update application.'));
      }

      await fetchApplications();
      toast.success(`Application ${action}d successfully.`);
    } catch (error) {
      console.error('Error updating application:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(actionKey, false);
    }
  };

  const handleTenancyDecision = async (bookingId, decision) => {
    const actionKey = `${bookingId}-tenancy-${decision}`;
    try {
      setBusy(actionKey, true);
      setError('');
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

      await fetchApplications();
      toast.success(`Tenancy end ${decision}d successfully.`);
    } catch (decisionError) {
      console.error('Error reviewing tenancy end request:', decisionError);
      setError(getFriendlyErrorMessage(decisionError, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(decisionError, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(actionKey, false);
    }
  };

  if (!session) {
    return <div className="text-center p-4">Unauthorized</div>;
  }

  const handleTenancyDecisionDateChange = (applicationId, value) => {
    setTenancyDecisionDates((prev) => ({
      ...prev,
      [applicationId]: value,
    }));
  };

  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">
          Rental Applications
        </h1>

        <ApplicationsFilters filters={filters} onFiltersChange={setFilters} />

        {error && (
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 mb-4">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-500">
            Loading applications...
          </div>
        ) : isDefaultView ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Rental Applications</h2>
              {defaultRentalApplications.length === 0 ? (
                <div className="p-6 text-center text-gray-500 border border-dashed border-gray-200 rounded">
                  No rental applications.
                </div>
              ) : (
                <div className="space-y-4">
                  {defaultRentalApplications.map((application) => (
                    <ApplicationCard
                      key={application.id}
                      application={application}
                      busyActions={busyActions}
                      tenancyDecisionDate={tenancyDecisionDates[application.id]}
                      onTenancyDecisionDateChange={handleTenancyDecisionDateChange}
                      onApplicationAction={handleApplicationAction}
                      onTenancyDecision={handleTenancyDecision}
                      onOpenDetails={setSelectedApplicationId}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Tenancy End Requests</h2>
              {defaultTenancyApplications.length === 0 ? (
                <div className="p-6 text-center text-gray-500 border border-dashed border-gray-200 rounded">
                  No tenancy end requests.
                </div>
              ) : (
                <div className="space-y-4">
                  {defaultTenancyApplications.map((application) => (
                    <ApplicationCard
                      key={application.id}
                      application={application}
                      busyActions={busyActions}
                      tenancyDecisionDate={tenancyDecisionDates[application.id]}
                      onTenancyDecisionDateChange={handleTenancyDecisionDateChange}
                      onApplicationAction={handleApplicationAction}
                      onTenancyDecision={handleTenancyDecision}
                      onOpenDetails={setSelectedApplicationId}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : filteredApplications.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-500">
            No applications found for selected filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredApplications.map((application) => (
                <ApplicationCard
                  key={application.id}
                  application={application}
                  busyActions={busyActions}
                  tenancyDecisionDate={tenancyDecisionDates[application.id]}
                  onTenancyDecisionDateChange={handleTenancyDecisionDateChange}
                  onApplicationAction={handleApplicationAction}
                  onTenancyDecision={handleTenancyDecision}
                  onOpenDetails={setSelectedApplicationId}
                />
              ))}
            </div>
          )}

        {selectedApplication && (
          <div className="fixed inset-0 z-40">
            <div className="absolute inset-0 bg-black/30" onClick={() => setSelectedApplicationId(null)} />
            <div className="absolute right-0 top-0 h-full w-full sm:w-[30rem] bg-white shadow-xl border-l border-gray-200 overflow-y-auto">
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedApplication.student?.avatar || '/default-avatar.png'}
                      alt={selectedApplication.student?.name || 'Student'}
                      className="w-10 h-10 rounded-full object-cover border border-gray-200"
                    />
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900">Application Details</h2>
                      <p className="text-sm text-gray-600">{selectedApplication.student?.name}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedApplicationId(null)}
                    className="px-2 py-1 text-sm text-gray-600 hover:text-gray-900"
                  >
                    Close
                  </button>
                </div>

                <img
                  src={
                    selectedApplication.listing?.cover_image ||
                    (Array.isArray(selectedApplication.listing?.images) && selectedApplication.listing.images.length > 0
                      ? selectedApplication.listing.images[0]
                      : null) ||
                    selectedApplication.listing?.property_cover_image ||
                    '/placeholder.png'
                  }
                  alt={selectedApplication.listing?.title || 'Listing'}
                  className="w-full h-44 rounded-lg object-cover border border-gray-200"
                />

                <div className="border border-gray-200 rounded-lg p-3 space-y-2 text-sm">
                  <p>
                    <span className="font-medium text-gray-800">Student:</span> {selectedApplication.student?.name}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Email:</span> {selectedApplication.student?.email}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">University:</span>{' '}
                    {selectedApplication.student?.university || 'N/A'}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Property:</span>{' '}
                    {selectedApplication.listing?.property_name || 'N/A'}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Unit:</span>{' '}
                    {selectedApplication.listing?.unit_number || selectedApplication.listing?.unit_type_display || 'N/A'}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Listing:</span>{' '}
                    {selectedApplication.listing?.title || 'N/A'}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Status:</span> {selectedApplication.status}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Applied on:</span>{' '}
                    {new Date(selectedApplication.created_at).toLocaleString()}
                  </p>
                  <p>
                    <span className="font-medium text-gray-800">Planned move-in:</span>{' '}
                    {selectedApplication.move_in_at
                      ? new Date(selectedApplication.move_in_at).toLocaleString()
                      : 'Not provided'}
                  </p>
                </div>

                {selectedApplication.message && (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
                    {selectedApplication.message}
                  </div>
                )}

                {selectedApplication.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApplicationAction(selectedApplication.id, 'approve')}
                      disabled={!!busyActions[`${selectedApplication.id}-approve`]}
                      className="px-3 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-60"
                    >
                      {busyActions[`${selectedApplication.id}-approve`] ? 'Saving...' : 'Approve'}
                    </button>
                    <button
                      onClick={() => handleApplicationAction(selectedApplication.id, 'reject')}
                      disabled={!!busyActions[`${selectedApplication.id}-reject`]}
                      className="px-3 py-1.5 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:opacity-60"
                    >
                      {busyActions[`${selectedApplication.id}-reject`] ? 'Saving...' : 'Reject'}
                    </button>
                  </div>
                )}

                {selectedApplication.end_request_status && selectedApplication.end_request_status !== 'none' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded">
                    <p className="text-sm text-amber-800">
                      <span className="font-semibold">Tenancy End:</span> {selectedApplication.end_request_status}
                    </p>
                    <p className="text-sm text-amber-800 mt-1">
                      <span className="font-semibold">Requested move-out:</span>{' '}
                      {selectedApplication.move_out_date
                        ? new Date(selectedApplication.move_out_date).toLocaleDateString()
                        : 'Not set'}
                    </p>
                    {selectedApplication.end_request_status === 'requested' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={tenancyDecisionDates[selectedApplication.id] || ''}
                          onChange={(event) => handleTenancyDecisionDateChange(selectedApplication.id, event.target.value)}
                          className="px-2 py-1 border border-amber-300 rounded text-sm"
                        />
                        <button
                          onClick={() => handleTenancyDecision(selectedApplication.id, 'approve')}
                          disabled={!!busyActions[`${selectedApplication.id}-tenancy-approve`]}
                          className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-60"
                        >
                          {busyActions[`${selectedApplication.id}-tenancy-approve`] ? 'Saving...' : 'Approve End'}
                        </button>
                        <button
                          onClick={() => handleTenancyDecision(selectedApplication.id, 'decline')}
                          disabled={!!busyActions[`${selectedApplication.id}-tenancy-decline`]}
                          className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:opacity-60"
                        >
                          {busyActions[`${selectedApplication.id}-tenancy-decline`] ? 'Saving...' : 'Decline End'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

    </DashboardLayout>
  );
}


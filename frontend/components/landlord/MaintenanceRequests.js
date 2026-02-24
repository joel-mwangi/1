"use client";

import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { Wrench, Clock, CheckCircle, AlertTriangle, Calendar } from 'lucide-react';
import { toast } from 'react-toastify';

const priorityColors = {
  low: 'bg-blue-100 text-blue-800 border-blue-300',
  medium: 'bg-amber-100 text-amber-800 border-amber-300',
  high: 'bg-red-100 text-red-800 border-red-300',
  urgent: 'bg-red-200 text-red-900 border-red-400',
};

const statusColumns = [
  { key: 'pending', label: 'New Requests' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed / Closed' },
];

const getStatusColor = (status) => {
  switch (status) {
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'in_progress':
      return 'bg-blue-100 text-blue-800 border-blue-300';
    case 'pending':
      return 'bg-amber-100 text-amber-800 border-amber-300';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-300';
  }
};

const getStatusIcon = (status) => {
  switch (status) {
    case 'completed':
      return <CheckCircle className="w-4 h-4" />;
    case 'in_progress':
      return <Wrench className="w-4 h-4" />;
    case 'pending':
      return <Clock className="w-4 h-4" />;
    default:
      return <Clock className="w-4 h-4" />;
  }
};

const hoursSince = (dateValue) => {
  if (!dateValue) return 0;
  const created = new Date(dateValue).getTime();
  const now = Date.now();
  return Math.max(0, Math.round((now - created) / (1000 * 60 * 60)));
};

const isOverdue = (request) => {
  const ageHours = hoursSince(request.created_at || request.createdAt);
  if (request.status === 'pending') return ageHours > 72;
  if (request.status === 'in_progress') return ageHours > 168;
  return false;
};

const getUnitName = (request) => request.listing?.unit_number || request.listing?.title || 'Unit';

const getPropertyName = (request) => request.listing?.address || request.listing?.title || 'Property';

const getTenantName = (request) =>
  request.tenant?.name || request.tenant?.first_name || request.tenant?.email || 'Tenant';

const getTenantAvatar = (request) => request.tenant?.avatar || '/default-avatar.png';

const getUnitImage = (request) =>
  request.listing?.image ||
  (Array.isArray(request.listing?.images) && request.listing.images.length > 0
    ? request.listing.images[0]
    : null) ||
  '/placeholder.png';

export default function MaintenanceRequests() {
  const { data: session } = useSession();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleRequestId, setScheduleRequestId] = useState(null);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [busyActions, setBusyActions] = useState({});

  useEffect(() => {
    if (session?.accessToken) {
      fetchRequests();
    }
  }, [session]);

  const filteredRequests = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesStatus = filter === 'all' || request.status === filter;
      const matchesPriority = priorityFilter === 'all' || request.priority === priorityFilter;
      if (!searchTerm) return matchesStatus && matchesPriority;

      const haystack = [
        request.title,
        request.description,
        getTenantName(request),
        request.tenant?.email,
        getUnitName(request),
        getPropertyName(request),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return matchesStatus && matchesPriority && haystack.includes(searchTerm);
    });
  }, [requests, filter, priorityFilter, search]);

  const groupedColumns = useMemo(() => {
    return statusColumns.map((column) => {
      const list = filteredRequests
        .filter((request) => request.status === column.key)
        .sort((a, b) => {
          const aUrgent = a.priority === 'urgent' || a.priority === 'high' ? 1 : 0;
          const bUrgent = b.priority === 'urgent' || b.priority === 'high' ? 1 : 0;
          if (aUrgent !== bUrgent) return bUrgent - aUrgent;
          return new Date(b.created_at || b.createdAt) - new Date(a.created_at || a.createdAt);
        });
      return { ...column, requests: list };
    });
  }, [filteredRequests]);

  const selectedRequest = useMemo(
    () => requests.find((request) => String(request.id) === String(selectedRequestId)) || null,
    [requests, selectedRequestId]
  );

  const setBusy = (key, value) => {
    setBusyActions((prev) => ({ ...prev, [key]: value }));
  };

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/?status=all&ordering=-created_at`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) throw new Error('Failed to fetch maintenance requests');
      const data = await response.json();

      if (Array.isArray(data)) {
        setRequests(data);
      } else if (Array.isArray(data.results)) {
        setRequests(data.results);
      } else {
        setRequests([]);
      }
    } catch (err) {
      const message = err.message || 'Failed to fetch maintenance requests';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const updateRequestStatus = async (requestId, status, scheduledAt = null) => {
    const actionKey = `${requestId}-${status}`;
    try {
      setBusy(actionKey, true);
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/${requestId}/update_status/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status,
          ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
        }),
      });

      if (!response.ok) throw new Error('Failed to update request status');
      await fetchRequests();
      toast.success('Maintenance request updated.');
    } catch (err) {
      const message = err.message || 'Failed to update request status';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(actionKey, false);
    }
  };

  const openStartWorkModal = (requestId) => {
    setScheduleRequestId(requestId);
    setScheduleDateTime('');
    setScheduleModalOpen(true);
  };

  const submitStartWork = async () => {
    if (!scheduleRequestId) return;
    if (!scheduleDateTime) {
      const message = 'Please set date and time before starting maintenance.';
      setError(message);
      toast.info(message);
      return;
    }
    const scheduledAtIso = new Date(scheduleDateTime).toISOString();
    await updateRequestStatus(scheduleRequestId, 'in_progress', scheduledAtIso);
    setScheduleModalOpen(false);
    setScheduleRequestId(null);
    setScheduleDateTime('');
  };

  const approvePayment = async (requestId) => {
    const actionKey = `${requestId}-approve-payment`;
    if (!confirm('Approve maintenance payment?')) return;

    try {
      setBusy(actionKey, true);
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/${requestId}/approve-payment/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) throw new Error('Failed to approve payment');
      toast.success('Payment approved successfully.');
      await fetchRequests();
    } catch (err) {
      const message = err.message || 'Failed to approve payment';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(actionKey, false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wrench className="w-6 h-6 text-orange-600" />
          Maintenance Requests
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="pending">New Requests</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tenant, unit, property"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm min-w-56"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-xl border border-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      {filteredRequests.length === 0 ? (
        <div className="bg-white rounded-xl shadow border border-gray-200 p-12 text-center">
          <Wrench className="w-10 h-10 text-gray-400 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-gray-900">No maintenance requests found</h3>
          <p className="text-gray-500 mt-1">Try adjusting your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {groupedColumns.map((column) => (
            <div key={column.key} className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-900">{column.label}</h3>
                <span className="text-xs text-gray-500">{column.requests.length}</span>
              </div>

              <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
                {column.requests.length === 0 ? (
                  <p className="text-xs text-gray-500">No requests</p>
                ) : (
                  column.requests.map((request) => {
                    const overdue = isOverdue(request);
                    const createdAt = request.created_at || request.createdAt;

                    return (
                      <button
                        key={request.id}
                        type="button"
                        onClick={() => setSelectedRequestId(request.id)}
                        className="w-full text-left border border-gray-200 rounded-lg p-3 hover:border-gray-300 hover:bg-gray-50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-gray-900 truncate">{request.title}</p>
                          {overdue && (
                            <span className="px-2 py-0.5 text-[10px] rounded-full bg-red-100 text-red-800 border border-red-200">
                              Overdue
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <img
                            src={getUnitImage(request)}
                            alt={getUnitName(request)}
                            className="w-10 h-10 rounded object-cover border border-gray-200"
                          />
                          <img
                            src={getTenantAvatar(request)}
                            alt={getTenantName(request)}
                            className="w-6 h-6 rounded-full object-cover border border-gray-200"
                          />
                          <p className="text-xs text-gray-700 truncate">{getTenantName(request)}</p>
                        </div>

                        <p className="mt-1 text-xs text-gray-600 truncate">Property: {getPropertyName(request)}</p>
                        <p className="text-xs text-gray-600 truncate">Unit: {getUnitName(request)}</p>

                        <div className="mt-2 flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 text-[11px] rounded-full border ${priorityColors[request.priority] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
                            {request.priority}
                          </span>
                          <span className={`px-2 py-0.5 text-[11px] rounded-full border inline-flex items-center gap-1 ${getStatusColor(request.status)}`}>
                            {getStatusIcon(request.status)}
                            {request.status.replace('_', ' ')}
                          </span>
                        </div>

                        <p className="mt-2 text-[11px] text-gray-500">
                          Submitted: {createdAt ? new Date(createdAt).toLocaleDateString() : 'N/A'}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedRequest && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/30" onClick={() => setSelectedRequestId(null)} />
          <div className="absolute right-0 top-0 h-full w-full sm:w-[30rem] bg-white shadow-xl border-l border-gray-200 overflow-y-auto">
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Maintenance Details</h2>
                  <p className="text-sm text-gray-600">{selectedRequest.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRequestId(null)}
                  className="px-2 py-1 text-sm text-gray-600 hover:text-gray-900"
                >
                  Close
                </button>
              </div>

              <div className="border border-gray-200 rounded-lg p-3 space-y-2 text-sm">
                <img
                  src={getUnitImage(selectedRequest)}
                  alt={getUnitName(selectedRequest)}
                  className="w-full h-44 rounded-lg object-cover border border-gray-200 mb-2"
                />
                <p>
                  <span className="font-medium text-gray-800">Tenant:</span> {getTenantName(selectedRequest)}
                </p>
                <p>
                  <span className="font-medium text-gray-800">Property:</span> {getPropertyName(selectedRequest)}
                </p>
                <p>
                  <span className="font-medium text-gray-800">Unit:</span> {getUnitName(selectedRequest)}
                </p>
                <p>
                  <span className="font-medium text-gray-800">Priority:</span> {selectedRequest.priority}
                </p>
                <p>
                  <span className="font-medium text-gray-800">Status:</span> {selectedRequest.status_display || selectedRequest.status}
                </p>
                <p>
                  <span className="font-medium text-gray-800">Submitted:</span>{' '}
                  {selectedRequest.created_at ? new Date(selectedRequest.created_at).toLocaleString() : 'N/A'}
                </p>
                {selectedRequest.scheduled_at && (
                  <p>
                    <span className="font-medium text-gray-800">Scheduled:</span>{' '}
                    {new Date(selectedRequest.scheduled_at).toLocaleString()}
                  </p>
                )}
                {selectedRequest.completed_date && (
                  <p>
                    <span className="font-medium text-gray-800">Completed:</span>{' '}
                    {new Date(selectedRequest.completed_date).toLocaleString()}
                  </p>
                )}
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
                {selectedRequest.description}
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-900 mb-2">Timeline</p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2 text-gray-700">
                    <Calendar className="w-4 h-4 text-gray-500" />
                    Created: {selectedRequest.created_at ? new Date(selectedRequest.created_at).toLocaleString() : 'N/A'}
                  </li>
                  {selectedRequest.scheduled_at && (
                    <li className="flex items-center gap-2 text-blue-700">
                      <Calendar className="w-4 h-4" />
                      Scheduled: {new Date(selectedRequest.scheduled_at).toLocaleString()}
                    </li>
                  )}
                  {selectedRequest.completed_date && (
                    <li className="flex items-center gap-2 text-emerald-700">
                      <CheckCircle className="w-4 h-4" />
                      Completed: {new Date(selectedRequest.completed_date).toLocaleString()}
                    </li>
                  )}
                </ul>
              </div>

              <div className="pt-2 border-t border-gray-200 space-y-2">
                {selectedRequest.status === 'pending' && (
                  <button
                    onClick={() => openStartWorkModal(selectedRequest.id)}
                    disabled={!!busyActions[`${selectedRequest.id}-in_progress`]}
                    className="w-full px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busyActions[`${selectedRequest.id}-in_progress`] ? 'Saving...' : 'Start Work'}
                  </button>
                )}

                {selectedRequest.status === 'in_progress' && (
                  <button
                    onClick={() => updateRequestStatus(selectedRequest.id, 'completed')}
                    disabled={!!busyActions[`${selectedRequest.id}-completed`]}
                    className="w-full px-3 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyActions[`${selectedRequest.id}-completed`] ? 'Saving...' : 'Mark Completed'}
                  </button>
                )}

                {!selectedRequest.landlord_payment_approved && (
                  <button
                    onClick={() => approvePayment(selectedRequest.id)}
                    disabled={!!busyActions[`${selectedRequest.id}-approve-payment`]}
                    className="w-full px-3 py-2 bg-amber-600 text-white rounded hover:bg-amber-700 disabled:opacity-60"
                  >
                    {busyActions[`${selectedRequest.id}-approve-payment`] ? 'Saving...' : 'Approve Cost'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Schedule Maintenance Visit</h3>
            <p className="text-sm text-gray-600 mb-4">
              Select when maintenance work will be done so the tenant gets accurate timing.
            </p>
            <input
              type="datetime-local"
              value={scheduleDateTime}
              onChange={(event) => setScheduleDateTime(event.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 mb-4"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setScheduleModalOpen(false);
                  setScheduleRequestId(null);
                  setScheduleDateTime('');
                }}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={submitStartWork}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Start Work
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Wrench, Clock, CheckCircle, AlertTriangle, User, MapPin, Calendar, ArrowRight, DollarSign, Image as ImageIcon, Phone } from 'lucide-react';
import { toast } from 'react-toastify';

const priorityColors = {
  low: "bg-gradient-to-r from-blue-100 to-blue-200 text-blue-800 border-blue-300",
  medium: "bg-gradient-to-r from-amber-100 to-amber-200 text-amber-800 border-amber-300",
  high: "bg-gradient-to-r from-red-100 to-red-200 text-red-800 border-red-300"
};

export default function MaintenanceRequests() {
  const router = useRouter();
  const { data: session } = useSession();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all"); // all, pending, in_progress, completed
  const [sortBy, setSortBy] = useState("date"); // date, priority, property
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleRequestId, setScheduleRequestId] = useState(null);
  const [scheduleDateTime, setScheduleDateTime] = useState("");

  useEffect(() => {
    if (session) {
      fetchRequests();
    }
  }, [filter, sortBy, session]);

  const fetchRequests = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/?status=${filter}&ordering=${sortBy === 'date' ? '-created_at' : sortBy === 'priority' ? '-priority' : '-created_at'}`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) throw new Error('Failed to fetch maintenance requests');
      const data = await response.json();
      
      // Ensure data is an array
      if (Array.isArray(data)) {
        setRequests(data);
      } else if (data.results && Array.isArray(data.results)) {
        // Handle paginated response
        setRequests(data.results);
      } else {
        console.warn('Unexpected API response format:', data);
        setRequests([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateRequestStatus = async (requestId, status, scheduledAt = null) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/${requestId}/update_status/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status,
          ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
        }),
      });

      if (!response.ok) throw new Error('Failed to update request status');
      fetchRequests();
    } catch (err) {
      setError(err.message);
    }
  };

  const openStartWorkModal = (requestId) => {
    setScheduleRequestId(requestId);
    setScheduleDateTime("");
    setScheduleModalOpen(true);
  };

  const submitStartWork = async () => {
    if (!scheduleRequestId) return;
    if (!scheduleDateTime) {
      setError("Please set date and time before starting maintenance.");
      return;
    }
    const scheduledAtIso = new Date(scheduleDateTime).toISOString();
    await updateRequestStatus(scheduleRequestId, 'in_progress', scheduledAtIso);
    setScheduleModalOpen(false);
    setScheduleRequestId(null);
    setScheduleDateTime("");
  };

  const approvePayment = async (requestId) => {
    if (!confirm('Are you sure you want to approve this payment?')) return;
    
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/${requestId}/approve-payment/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) throw new Error('Failed to approve payment');
      toast.success('Payment approved successfully!');
      fetchRequests();
    } catch (err) {
      setError(err.message);
      toast.error('Failed to approve payment: ' + err.message);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'in_progress':
        return <Wrench className="w-4 h-4 text-blue-600" />;
      case 'pending':
        return <Clock className="w-4 h-4 text-amber-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'bg-gradient-to-r from-emerald-100 to-emerald-200 text-emerald-800 border-emerald-300';
      case 'in_progress':
        return 'bg-gradient-to-r from-blue-100 to-blue-200 text-blue-800 border-blue-300';
      case 'pending':
        return 'bg-gradient-to-r from-amber-100 to-amber-200 text-amber-800 border-amber-300';
      default:
        return 'bg-gradient-to-r from-gray-100 to-gray-200 text-gray-800 border-gray-300';
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wrench className="w-6 h-6 text-orange-600" />
          Maintenance Requests
        </h2>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">Filter:</span>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 bg-white hover:bg-gray-50"
            >
              <option value="all">All Requests</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 bg-white hover:bg-gray-50"
            >
              <option value="date">Sort by Date</option>
              <option value="priority">Sort by Priority</option>
              <option value="property">Sort by Property</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-gradient-to-r from-red-50 to-red-100 text-red-700 rounded-xl border border-red-200 flex items-center gap-2">
          <div className="w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
            <span className="text-white text-xs">!</span>
          </div>
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden border border-gray-100">
        <div className="divide-y divide-gray-100">
          {requests.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
                <Wrench className="w-10 h-10 text-gray-400" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">No maintenance requests found</h3>
              <p className="text-gray-500">No requests match your current filters</p>
            </div>
          ) : (
            requests.map((request) => (
              <div key={request.id} className="p-6 hover:bg-gradient-to-r hover:from-gray-50 hover:to-gray-100 transition-all duration-200">
                <div className="flex justify-between items-start">
                  <div className="space-y-4 flex-1">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-orange-100 to-orange-200 rounded-lg flex items-center justify-center">
                        <Wrench className="w-6 h-6 text-orange-600" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">{request.title}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${priorityColors[request.priority]}`}>
                            <AlertTriangle className="w-3 h-3 inline mr-1" />
                            {request.priority}
                          </span>
                          <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${getStatusColor(request.status)}`}>
                            {getStatusIcon(request.status)}
                            {request.status.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-gray-600 leading-relaxed">{request.description}</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-gray-50 to-gray-100 rounded-lg">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-blue-200 rounded-lg flex items-center justify-center">
                          <User className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{request.tenant.name}</p>
                          <p className="text-xs text-gray-600">Reported by</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-gray-50 to-gray-100 rounded-lg">
                        <div className="w-10 h-10 bg-gradient-to-br from-purple-100 to-purple-200 rounded-lg flex items-center justify-center">
                          <MapPin className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{request.property.title}</p>
                          <p className="text-xs text-gray-600">Property</p>
                        </div>
                      </div>
                    </div>

                    {/* Agent Information */}
                    {request.assigned_agent && (
                      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <h4 className="text-sm font-semibold text-blue-900 mb-3 flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Agent Coordination
                        </h4>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-blue-700">Assigned Agent:</span>
                            <span className="text-xs font-medium text-blue-900">
                              {request.assigned_agent.name || request.assigned_agent.email}
                            </span>
                          </div>
                          
                          {request.agent_urgency_level && (
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-blue-700">Agent Assessment:</span>
                              <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                                request.agent_urgency_level === 'emergency' ? 'bg-red-100 text-red-800' :
                                request.agent_urgency_level === 'high' ? 'bg-orange-100 text-orange-800' :
                                request.agent_urgency_level === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-green-100 text-green-800'
                              }`}>
                                {request.agent_urgency_level.toUpperCase()}
                              </span>
                            </div>
                          )}

                          {request.service_provider_name && (
                            <div className="pt-2 border-t border-blue-200">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-xs text-blue-700">Service Provider:</span>
                                <span className="text-xs font-medium text-blue-900">
                                  {request.service_provider_name}
                                </span>
                              </div>
                              {request.service_provider_contact && (
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-blue-700">Contact:</span>
                                  <span className="text-xs font-medium text-blue-900 flex items-center gap-1">
                                    <Phone className="w-3 h-3" />
                                    {request.service_provider_contact}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          {(request.estimated_cost || request.final_cost) && (
                            <div className="pt-2 border-t border-blue-200">
                              {request.estimated_cost && (
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-xs text-blue-700">Estimated Cost:</span>
                                  <span className="text-xs font-medium text-blue-900">
                                    ${parseFloat(request.estimated_cost).toFixed(2)}
                                  </span>
                                </div>
                              )}
                              {request.final_cost && (
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-blue-700">Final Cost:</span>
                                  <span className="text-xs font-semibold text-blue-900">
                                    ${parseFloat(request.final_cost).toFixed(2)}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          {request.agent_notes && (
                            <div className="pt-2 border-t border-blue-200">
                              <p className="text-xs text-blue-700 mb-1">Agent Notes:</p>
                              <p className="text-xs text-blue-900 whitespace-pre-wrap">
                                {request.agent_notes}
                              </p>
                            </div>
                          )}

                          {request.agent_inspection_photos && request.agent_inspection_photos.length > 0 && (
                            <div className="pt-2 border-t border-blue-200">
                              <p className="text-xs text-blue-700 mb-2 flex items-center gap-1">
                                <ImageIcon className="w-3 h-3" />
                                Inspection Photos ({request.agent_inspection_photos.length})
                              </p>
                              <div className="grid grid-cols-3 gap-2">
                                {request.agent_inspection_photos.slice(0, 3).map((photo, idx) => (
                                  <img
                                    key={idx}
                                    src={photo}
                                    alt={`Inspection ${idx + 1}`}
                                    className="w-full h-16 object-cover rounded border border-blue-200"
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Payment Approval */}
                          {request.final_cost && !request.landlord_payment_approved && (
                            <div className="pt-3 border-t border-blue-200">
                              <button
                                onClick={() => approvePayment(request.id)}
                                className="w-full px-3 py-2 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg hover:from-green-700 hover:to-green-800 transition-all duration-200 shadow-sm hover:shadow-md text-xs font-medium flex items-center justify-center gap-2"
                              >
                                <DollarSign className="w-4 h-4" />
                                Approve Payment (${parseFloat(request.final_cost).toFixed(2)})
                              </button>
                            </div>
                          )}

                          {request.landlord_payment_approved && (
                            <div className="pt-3 border-t border-blue-200">
                              <div className="flex items-center justify-center gap-2 text-green-700 text-xs font-medium">
                                <CheckCircle className="w-4 h-4" />
                                Payment Approved
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <Calendar className="w-4 h-4" />
                      Submitted: {new Date(request.created_at || request.createdAt).toLocaleDateString()}
                    </div>
                    {request.scheduled_at && (
                      <div className="flex items-center gap-2 text-sm text-blue-700">
                        <Calendar className="w-4 h-4" />
                        Scheduled: {new Date(request.scheduled_at).toLocaleString()}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-3 ml-6">
                    <button
                      onClick={() => router.push(`/dashboard/landlord/maintenance/${request.id}`)}
                      className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md flex items-center gap-2 font-medium"
                    >
                      View Details
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {request.status !== 'completed' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            if (request.status === 'pending') {
                              openStartWorkModal(request.id);
                              return;
                            }
                            updateRequestStatus(request.id, 'completed');
                          }}
                          className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white rounded-lg hover:from-emerald-700 hover:to-emerald-800 transition-all duration-200 shadow-sm hover:shadow-md text-sm font-medium flex items-center gap-1"
                        >
                          {request.status === 'pending' ? (
                            <>
                              <Wrench className="w-4 h-4" />
                              Start Work
                            </>
                          ) : (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Mark Complete
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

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
              onChange={(e) => setScheduleDateTime(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 mb-4"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setScheduleModalOpen(false);
                  setScheduleRequestId(null);
                  setScheduleDateTime("");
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

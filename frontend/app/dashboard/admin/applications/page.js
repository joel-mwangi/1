'use client';

import { toast } from 'react-toastify';
import { getApiErrorMessage, getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { adminSidebarItems } from '../page';

export default function ApplicationsPage() {
  const { data: session } = useSession();
  const [applications, setApplications] = useState([]);
  const [landlords, setLandlords] = useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('applications'); // applications, userApprovals

  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // all, pending, approved, rejected
  const [landlordFilter, setLandlordFilter] = useState('all');

  useEffect(() => {
    if (session) {
      fetchApplications();
    }
  }, [session, filter, landlordFilter]);

  useEffect(() => {
    if (session) {
      fetchPendingUsers();
      fetchLandlords();
    }
  }, [session]);

  const fetchApplications = async () => {
    try {
      const params = new URLSearchParams({ status: filter });
      if (landlordFilter !== 'all') {
        params.set('landlord_id', landlordFilter);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/applications/?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();
      setApplications(data);
    } catch (error) {
      console.error('Error fetching applications:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const fetchLandlords = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/?role=landlord`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();
      setLandlords(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching landlords:', error);
      toast.error(getFriendlyErrorMessage(error, 'Could not load landlords for filtering.'));
    }
  };

  const handleApplicationAction = async (applicationId, action, reason = '') => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/applications/${applicationId}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ action, reason }),
      });

      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      fetchApplications(); // Refresh the list
    } catch (error) {
      console.error('Error updating application:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const fetchPendingUsers = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/?has_requested_role=true`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();

      // Data is now included in the main response with landlord_data fields
      setPendingUsers(data);
    } catch (error) {
      console.error('Error fetching pending users:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleUserApproval = async (userId, action) => {
    try {
      let role = null;
      if (action === 'approve') {
        // Find the user to get their requested role
        const user = pendingUsers.find(u => u.id === userId);
        if (user && user.requested_role) {
          role = user.requested_role;
        }
      } else if (action === 'reject') {
        // For reject, reset to student role
        role = 'student';
      }

      if (!role) {
        setError('Unable to determine role for approval');
        return;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/${userId}/update_role/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ role }),
      });

      if (!response.ok) throw new Error(`Failed to ${action} user role`);
      fetchPendingUsers(); // Refresh the list
    } catch (error) {
      console.error(`Error ${action}ing user role:`, error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };


  if (!session ) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-50 bg-opacity-70 z-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600 text-lg">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout sidebarItems={adminSidebarItems}>
      <div className="p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold">Applications Management</h1>
          {activeTab === 'applications' && (
            <div className="space-x-2">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="p-2 border rounded"
              >
                <option value="all">All Applications</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                value={landlordFilter}
                onChange={(e) => setLandlordFilter(e.target.value)}
                className="p-2 border rounded"
              >
                <option value="all">All Landlords</option>
                {landlords.map((landlord) => (
                  <option key={landlord.id} value={landlord.id}>
                    {landlord.name || landlord.email}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab('applications')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'applications'
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Rental Applications
              </button>
              <button
                onClick={() => setActiveTab('userApprovals')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'userApprovals'
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                User Approvals
              </button>
            </nav>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 mb-4">
            {error}
          </div>
        )}

        {activeTab === 'applications' && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-lg font-medium">Rental Applications</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {applications.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  No applications found
                </div>
              ) : (
                applications.map((application) => (
                  <div key={application.id} className="p-6 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div className="flex items-start space-x-4">
                        <img
                          src={application.student?.avatar || '/default-avatar.svg'}
                          alt={application.student?.name}
                          className="w-12 h-12 rounded-full"
                        />
                        <div className="flex-1">
                          <h3 className="font-semibold">{application.student?.name}</h3>
                          <p className="text-sm text-gray-600">{application.student?.email}</p>
                          <p className="text-sm text-gray-600">University: {application.student?.university}</p>
                          <div className="mt-2">
                            <span className="text-sm font-medium">Property: </span>
                            <span className="text-sm text-gray-600">{application.listing?.title}</span>
                          </div>
                          <div className="mt-1">
                            <span className="text-sm font-medium">Landlord: </span>
                            <span className="text-sm text-gray-600">{application.listing?.landlord?.name}</span>
                          </div>
                          <div className="mt-1">
                            <span className="text-sm font-medium">Applied on: </span>
                            <span className="text-sm text-gray-600">
                              {new Date(application.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col space-y-2">
                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                          application.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          application.status === 'approved' ? 'bg-green-100 text-green-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {application.status}
                        </span>
                        {application.status === 'pending' && (
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleApplicationAction(application.id, 'approve')}
                              className="px-3 py-1 bg-green-500 text-white rounded text-sm hover:bg-green-600"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleApplicationAction(application.id, 'reject')}
                              className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    {application.message && (
                      <div className="mt-4 p-3 bg-gray-50 rounded">
                        <p className="text-sm text-gray-700">{application.message}</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'userApprovals' && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-lg font-medium">User Approvals</h2>
              <p className="text-sm text-gray-600 mt-1">Approve users to become landlords</p>
            </div>
            <div className="divide-y divide-gray-200">
              {pendingUsers.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  No pending user approvals
                </div>
              ) : (
                pendingUsers.map((user) => (
                  <div key={user.id} className="p-6 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div className="flex items-start space-x-4">
                        <img
                          src={user.avatar || '/default-avatar.svg'}
                          alt={user.name}
                          className="w-12 h-12 rounded-full"
                        />
                        <div className="flex-1">
                          <h3 className="font-semibold">{user.name}</h3>
                          <p className="text-sm text-gray-600">{user.email}</p>
                          <div className="mt-1">
                            <span className="text-sm font-medium">Joined: </span>
                            <span className="text-sm text-gray-600">
                              {new Date(user.date_joined).toLocaleDateString()}
                            </span>
                          </div>

                          {/* Display role-specific documents if available */}
                          {user.landlord_data && (
                            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                              <h4 className="text-sm font-semibold text-blue-900 mb-3">Landlord Application Documents</h4>
                              <div className="space-y-3">
                                <div>
                                  <span className="text-sm font-medium text-blue-800">National ID: </span>
                                  <span className="text-sm text-blue-700">{user.landlord_data.national_id}</span>
                                </div>
                                <div>
                                  <span className="text-sm font-medium text-blue-800">Proof of Property: </span>
                                  {user.landlord_data.proof_of_property ? (
                                    <a
                                      href={user.landlord_data.proof_of_property}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-sm text-blue-600 hover:text-blue-800 underline"
                                    >
                                      View Document
                                    </a>
                                  ) : (
                                    <span className="text-sm text-gray-500">No document uploaded</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                        </div>
                      </div>
                      <div className="flex flex-col space-y-2">
                        <span className="px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800">
                          Pending Approval
                        </span>
                        {user.landlord_data?.verification && (
                          <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                            user.landlord_data.verification.is_complete
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {user.landlord_data.verification.is_complete ? 'Docs Approved' : 'Docs Pending'}
                          </span>
                        )}
                        <a
                          href="/dashboard/admin/verification-review"
                          className="text-sm text-indigo-600 hover:text-indigo-800 underline"
                        >
                          Review Documents
                        </a>
                        <div className="flex space-x-2">
                          <button
                            onClick={() => handleUserApproval(user.id, 'approve')}
                            disabled={user.landlord_data?.verification && !user.landlord_data.verification.is_complete}
                            className={`px-3 py-1 rounded text-sm ${
                              user.landlord_data?.verification && !user.landlord_data.verification.is_complete
                                ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                                : 'bg-green-500 text-white hover:bg-green-600'
                            }`}
                            title={user.landlord_data?.verification && !user.landlord_data.verification.is_complete ? 'Approve after documents are verified' : ''}
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleUserApproval(user.id, 'reject')}
                            className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}


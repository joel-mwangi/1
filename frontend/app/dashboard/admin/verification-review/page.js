'use client';

import { useMemo, useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-toastify';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { adminSidebarItems } from '../page';

export default function AdminVerificationReview() {
  const { data: session, status } = useSession();
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [selectedVerification, setSelectedVerification] = useState(null);
  const [actionNotes, setActionNotes] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [studentFilter, setStudentFilter] = useState('all'); // all, has_pending, has_rejected, all_approved
  const [sortBy, setSortBy] = useState('oldest_pending'); // oldest_pending, most_pending, newest_submitted
  const [expandedGroups, setExpandedGroups] = useState({});
  const [docScope, setDocScope] = useState('student'); // student, landlord, all

  useEffect(() => {
    if (!session?.accessToken) return;
    fetchVerifications();
  }, [filter, docScope, session?.accessToken]);

  const fetchVerifications = async () => {
    try {
      setLoading(true);
      const scopeParam = `scope=${docScope}`;
      let endpoint = `/api/verification/?${scopeParam}`;
      if (filter === 'pending') {
        endpoint = `/api/verification/pending_reviews/?${scopeParam}`;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${session?.accessToken}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setVerifications(Array.isArray(data) ? data : data.results || []);
      }
    } catch (error) {
      console.error('Error fetching verifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (verificationId, action) => {
    try {
      setActionLoading(true);
      const reason = actionNotes?.trim();
      const backendAction = action === 'request_reupload' ? 'reject' : action;

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/verification/${verificationId}/review_verification/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session?.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action: backendAction, reason }),
        }
      );

      if (response.ok) {
        toast.success(`Verification ${action} successfully!`);
        setActionNotes('');
        setSelectedVerification(null);
        fetchVerifications();
      } else {
        const error = await response.json();
        toast.error(`Error: ${JSON.stringify(error)}`);
      }
    } catch (error) {
      console.error(`Error ${action}ing verification:`, error);
      toast.error(`Failed to ${action} verification`);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const colors = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const isImageUrl = (url) => {
    if (!url) return false;
    const lower = url.toLowerCase();
    return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.gif') || lower.endsWith('.webp');
  };

  const normalizeDocType = (verification) => {
    const raw = verification.verification_type || verification.type || '';
    const key = raw.toString().toLowerCase().replace(/\s+/g, '_');
    if (key.includes('student_id')) return 'student_id';
    if (key.includes('enrollment')) return 'enrollment_letter';
    if (key.includes('profile')) return 'profile_photo';
    return key || 'unknown';
  };

  const studentRequiredDocTypes = [
    { key: 'student_id', label: 'Student ID' },
    { key: 'enrollment_letter', label: 'Enrollment Letter' },
    { key: 'profile_photo', label: 'Profile Photo' },
  ];

  const landlordRequiredDocTypes = [
    { key: 'national_id', label: 'National ID' },
    { key: 'property_proof', label: 'Proof of Property' },
  ];

  const getRequiredDocTypesForGroup = (group) => {
    if (docScope === 'student') return studentRequiredDocTypes;
    if (docScope === 'landlord') return landlordRequiredDocTypes;
    const hasLandlordDoc = group.items.some((i) => ['national_id', 'property_proof'].includes(i.docTypeKey));
    return hasLandlordDoc ? landlordRequiredDocTypes : studentRequiredDocTypes;
  };

  const groupedVerifications = useMemo(() => {
    const groups = new Map();
    verifications.forEach((v) => {
      const studentKey = v.student?.email || v.user?.email || `unknown-${v.id}`;
      const studentName = v.student?.name || v.user?.name || 'Unknown User';
      const group = groups.get(studentKey) || {
        studentKey,
        studentName,
        studentEmail: v.student?.email || v.user?.email || 'Unknown Email',
        items: [],
      };
      group.items.push({
        ...v,
        docTypeKey: normalizeDocType(v),
      });
      groups.set(studentKey, group);
    });

    // Sort docs by submitted_at (oldest first)
    const grouped = Array.from(groups.values()).map((g) => ({
      ...g,
      items: g.items.sort((a, b) => {
        const aDate = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
        const bDate = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
        return aDate - bDate;
      }),
    }));

    // Sort groups by oldest pending doc
    const withStats = grouped.map((g) => {
      const pendingCount = g.items.filter((i) => i.status === 'pending').length;
      const rejectedCount = g.items.filter((i) => i.status === 'rejected').length;
      const approvedCount = g.items.filter((i) => i.status === 'approved').length;
      const oldestPending = g.items.find((i) => i.status === 'pending')?.submitted_at || null;
      const newestSubmitted = g.items.reduce((acc, item) => {
        const t = item.submitted_at ? new Date(item.submitted_at).getTime() : 0;
        return Math.max(acc, t);
      }, 0);
      return {
        ...g,
        pendingCount,
        rejectedCount,
        approvedCount,
        oldestPending,
        newestSubmitted,
      };
    });

    const searched = withStats.filter((g) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        g.studentName.toLowerCase().includes(q) ||
        g.studentEmail.toLowerCase().includes(q)
      );
    });

    const filtered = searched.filter((g) => {
      if (studentFilter === 'has_pending') return g.pendingCount > 0;
      if (studentFilter === 'has_rejected') return g.rejectedCount > 0;
      if (studentFilter === 'all_approved') return g.pendingCount === 0 && g.rejectedCount === 0 && g.approvedCount > 0;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'most_pending') return b.pendingCount - a.pendingCount;
      if (sortBy === 'newest_submitted') return b.newestSubmitted - a.newestSubmitted;
      const aTime = a.oldestPending ? new Date(a.oldestPending).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.oldestPending ? new Date(b.oldestPending).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

    return filtered;
  }, [verifications, searchTerm, studentFilter, sortBy, docScope]);

  useEffect(() => {
    if (groupedVerifications.length === 0) return;
    setExpandedGroups((prev) => {
      const next = { ...prev };
      groupedVerifications.forEach((group) => {
        if (next[group.studentKey] === undefined) {
          next[group.studentKey] = filter === 'pending' ? group.pendingCount > 0 : false;
        }
      });
      return next;
    });
  }, [groupedVerifications, filter, docScope]);

  const toggleGroup = (studentKey) => {
    setExpandedGroups((prev) => ({ ...prev, [studentKey]: !prev[studentKey] }));
  };

  const expandAll = () => {
    const all = {};
    groupedVerifications.forEach((g) => {
      all[g.studentKey] = true;
    });
    setExpandedGroups(all);
  };

  const collapseAll = () => {
    const all = {};
    groupedVerifications.forEach((g) => {
      all[g.studentKey] = false;
    });
    setExpandedGroups(all);
  };

  if (status === "loading") {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-50 bg-opacity-70 z-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600 text-lg">Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-4xl mx-auto bg-white rounded-lg shadow p-6">
          <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
          <p className="mt-2">You must be logged in to access this page.</p>
        </div>
      </div>
    );
  }

  if (session.user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-4xl mx-auto bg-white rounded-lg shadow p-6">
          <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
          <p className="mt-2">You must be an admin to access this page.</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout sidebarItems={adminSidebarItems} allowedRoles={['admin']}>
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-3xl font-bold mb-6">Verification Review Dashboard</h1>

          {/* Filters */}
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex flex-wrap gap-4 items-center">
              <div className="flex gap-2">
                <button
                  onClick={() => setDocScope('student')}
                  className={`px-3 py-2 rounded ${
                    docScope === 'student' ? 'bg-indigo-600 text-white' : 'bg-gray-200'
                  }`}
                >
                  Students
                </button>
                <button
                  onClick={() => setDocScope('landlord')}
                  className={`px-3 py-2 rounded ${
                    docScope === 'landlord' ? 'bg-indigo-600 text-white' : 'bg-gray-200'
                  }`}
                >
                  Landlords
                </button>
                <button
                  onClick={() => setDocScope('all')}
                  className={`px-3 py-2 rounded ${
                    docScope === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-200'
                  }`}
                >
                  All Docs
                </button>
              </div>
              <button
                onClick={() => setFilter('pending')}
                className={`px-4 py-2 rounded ${
                  filter === 'pending' ? 'bg-blue-600 text-white' : 'bg-gray-200'
                }`}
              >
                Pending Reviews
              </button>
              <button
                onClick={() => setFilter('all')}
                className={`px-4 py-2 rounded ${
                  filter === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-200'
                }`}
              >
                All Verifications
              </button>
              <div className="flex-1 min-w-[220px]">
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by name or email"
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">User Status:</span>
                <select
                  value={studentFilter}
                  onChange={(e) => setStudentFilter(e.target.value)}
                  className="px-3 py-2 border rounded"
                >
                  <option value="all">
                    {docScope === 'student' ? 'All Students' : docScope === 'landlord' ? 'All Landlords' : 'All Users'}
                  </option>
                  <option value="has_pending">
                    {docScope === 'student'
                      ? 'Students With Pending'
                      : docScope === 'landlord'
                      ? 'Landlords With Pending'
                      : 'Users With Pending'}
                  </option>
                  <option value="has_rejected">
                    {docScope === 'student'
                      ? 'Students With Rejected'
                      : docScope === 'landlord'
                      ? 'Landlords With Rejected'
                      : 'Users With Rejected'}
                  </option>
                  <option value="all_approved">
                    {docScope === 'student'
                      ? 'Students All Approved'
                      : docScope === 'landlord'
                      ? 'Landlords All Approved'
                      : 'Users All Approved'}
                  </option>
                </select>
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 border rounded"
              >
                <option value="oldest_pending">Oldest Pending</option>
                <option value="most_pending">Most Pending</option>
                <option value="newest_submitted">Newest Submitted</option>
              </select>
              <button
                onClick={expandAll}
                className="px-3 py-2 bg-gray-700 text-white rounded hover:bg-gray-800"
              >
                Expand All
              </button>
              <button
                onClick={collapseAll}
                className="px-3 py-2 bg-gray-200 rounded hover:bg-gray-300"
              >
                Collapse All
              </button>
            </div>
          </div>

          {/* Verifications List */}
          {loading ? (
            <div className="text-center py-12">Loading...</div>
          ) : verifications.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-6 text-center">
              <p className="text-gray-500">No verifications found</p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedVerifications.map((group) => {
                const docTypeStatus = group.items.reduce((acc, item) => {
                  acc[item.docTypeKey] = item.status || 'pending';
                  return acc;
                }, {});
                const isExpanded = !!expandedGroups[group.studentKey];
                const requiredDocTypes = getRequiredDocTypesForGroup(group);

                return (
                  <div key={group.studentKey} className="bg-white rounded-lg shadow p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <button
                          onClick={() => toggleGroup(group.studentKey)}
                          className="text-left"
                        >
                          <h3 className="text-lg font-semibold">{group.studentName}</h3>
                          <p className="text-sm text-gray-600">{group.studentEmail}</p>
                        </button>
                        <div className="mt-2 flex gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800">
                            Pending {group.pendingCount}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                            Approved {group.approvedCount}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                            Rejected {group.rejectedCount}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => toggleGroup(group.studentKey)}
                        className="px-3 py-1 text-sm border rounded hover:bg-gray-50"
                      >
                        {isExpanded ? 'Collapse' : 'Expand'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                      {requiredDocTypes.map((doc) => {
                        const status = docTypeStatus[doc.key] || 'missing';
                        const badge =
                          status === 'approved'
                            ? 'bg-green-100 text-green-800'
                            : status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : status === 'pending'
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-gray-100 text-gray-700';
                        return (
                          <div key={doc.key} className="flex items-center justify-between border rounded px-3 py-2">
                            <span className="text-sm font-medium">{doc.label}</span>
                            <span className={`px-2 py-0.5 rounded-full text-xs ${badge}`}>
                              {status}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {isExpanded && (
                      <div className="space-y-3">
                        {group.items.map((verification) => (
                          <div key={verification.id} className="border rounded-lg p-4">
                            <div className="flex justify-between items-start">
                              <div className="flex-1">
                                <div className="flex items-center gap-3 mb-2">
                                  <h4 className="text-md font-semibold">
                                    {verification.type || verification.verification_type || 'Document'}
                                  </h4>
                                  <span
                                    className={`px-3 py-1 rounded-full text-sm ${getStatusBadge(
                                      verification.status || 'pending'
                                    )}`}
                                  >
                                    {(verification.status || 'pending').replace('_', ' ')}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-4 text-sm">
                                  <div>
                                    <p className="text-gray-600">Submitted:</p>
                                    <p className="font-medium">
                                      {verification.submitted_at
                                        ? new Date(verification.submitted_at).toLocaleString()
                                        : 'N/A'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-gray-600">Reviewer:</p>
                                    <p className="font-medium">{verification.approver || 'Not reviewed'}</p>
                                  </div>
                                </div>
                                {verification.rejection_reason && (
                                  <div className="mt-3 p-3 bg-red-50 rounded">
                                    <p className="text-sm text-gray-600">Rejection Reason:</p>
                                    <p className="text-sm whitespace-pre-wrap">{verification.rejection_reason}</p>
                                  </div>
                                )}
                              </div>

                            <div className="ml-4">
                              {verification.document_url ? (
                                isImageUrl(verification.document_url) ? (
                                  <img
                                    src={verification.document_url}
                                    alt="Student Document"
                                    className="w-48 h-32 object-cover rounded border cursor-pointer"
                                    onClick={() => window.open(verification.document_url, '_blank')}
                                  />
                                ) : (
                                  <a
                                    href={verification.document_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 inline-block"
                                  >
                                    View Document
                                  </a>
                                )
                              ) : verification.text_value ? (
                                <div className="px-3 py-2 bg-gray-50 border rounded text-sm text-gray-700">
                                  National ID: {verification.text_value}
                                </div>
                              ) : (
                                <div className="px-3 py-2 bg-gray-50 border rounded text-sm text-gray-500">
                                  No document uploaded
                                </div>
                              )}
                            </div>
                            </div>

                            <div className="mt-4 flex gap-2">
                              <button
                                onClick={() => setSelectedVerification(verification)}
                                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                              >
                                Review
                              </button>

                            {verification.document_url && (
                              <a
                                href={verification.document_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
                              >
                                View Document
                              </a>
                            )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Review Modal */}
          {selectedVerification && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-lg max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
                <h2 className="text-2xl font-bold mb-4">Review Verification</h2>

                <div className="mb-4">
                  <p className="text-sm text-gray-600">User:</p>
                  <p className="font-medium">{selectedVerification.student?.email || selectedVerification.user?.email || 'Unknown User'}</p>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium mb-2">
                    Notes (required for reject/reupload):
                  </label>
                  <textarea
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    className="w-full border rounded p-2 h-32"
                    placeholder="Add notes about your decision..."
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleAction(selectedVerification.id, 'approve')}
                    disabled={actionLoading}
                    className="flex-1 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => {
                      if (!actionNotes.trim()) {
                        toast.error('Notes are required for reupload requests.');
                        return;
                      }
                      handleAction(selectedVerification.id, 'request_reupload');
                    }}
                    disabled={actionLoading}
                    className="flex-1 px-4 py-2 bg-orange-600 text-white rounded hover:bg-orange-700 disabled:opacity-50"
                  >
                    Request Re-upload
                  </button>
                  <button
                    onClick={() => {
                      if (!actionNotes.trim()) {
                        toast.error('Notes are required for rejection.');
                        return;
                      }
                      handleAction(selectedVerification.id, 'reject');
                    }}
                    disabled={actionLoading}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>

                <button
                  onClick={() => {
                    setSelectedVerification(null);
                    setActionNotes('');
                  }}
                  className="mt-4 w-full px-4 py-2 bg-gray-300 rounded hover:bg-gray-400"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}


'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import RoleProtectedLayout from '@/components/auth/RoleProtectedLayout';
import { landlordSidebarItems } from '../page';
import { toast } from 'react-toastify';
import { getApiErrorMessage, getFriendlyErrorMessage } from '@/utils/errorHandling';

const statusStyles = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  scheduled: 'bg-blue-100 text-blue-800 border-blue-200',
  completed: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-gray-100 text-gray-800 border-gray-200',
};

const statusColumns = [
  { key: 'pending', label: 'Pending' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const getStudentName = (tour) => {
  const first = tour.student_details?.first_name || '';
  const last = tour.student_details?.last_name || '';
  const full = `${first} ${last}`.trim();
  return full || tour.student_details?.email || 'Student';
};

const getUnitName = (tour) => {
  return (
    tour.listing_details?.title ||
    tour.listing_details?.unit_number ||
    (tour.listing ? `Unit #${tour.listing}` : 'No specific unit')
  );
};

const getUnitImage = (tour) => {
  return (
    tour.listing_details?.cover_image ||
    (Array.isArray(tour.listing_details?.images) && tour.listing_details.images.length > 0
      ? tour.listing_details.images[0]
      : null) ||
    tour.property_details?.cover_image ||
    '/placeholder.png'
  );
};

export default function LandlordToursPage() {
  const { data: session, status } = useSession();
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ status: 'all', propertyId: 'all', search: '' });
  const [scheduleDates, setScheduleDates] = useState({});
  const [completeData, setCompleteData] = useState({});
  const [actionBusy, setActionBusy] = useState({});
  const [selectedTourId, setSelectedTourId] = useState(null);

  const propertyOptions = useMemo(() => {
    const seen = new Set();
    const options = [];
    tours.forEach((tour) => {
      const propertyId = tour.property_details?.id;
      const propertyName = tour.property_details?.name;
      if (!propertyId || !propertyName || seen.has(propertyId)) return;
      seen.add(propertyId);
      options.push({ id: String(propertyId), name: propertyName });
    });
    return options.sort((a, b) => a.name.localeCompare(b.name));
  }, [tours]);

  const filteredTours = useMemo(() => {
    const searchTerm = filters.search.trim().toLowerCase();

    return tours.filter((tour) => {
      const matchesStatus = filters.status === 'all' || tour.status === filters.status;
      const matchesProperty = filters.propertyId === 'all' || String(tour.property_details?.id) === filters.propertyId;

      if (!searchTerm) {
        return matchesStatus && matchesProperty;
      }

      const haystack = [
        tour.property_details?.name,
        getUnitName(tour),
        getStudentName(tour),
        tour.student_details?.email,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return matchesStatus && matchesProperty && haystack.includes(searchTerm);
    });
  }, [tours, filters]);

  const groupedColumns = useMemo(() => {
    const byStatus = {
      pending: [],
      scheduled: [],
      completed: [],
      cancelled: [],
    };

    filteredTours.forEach((tour) => {
      if (byStatus[tour.status]) {
        byStatus[tour.status].push(tour);
      }
    });

    return statusColumns.map((column) => {
      const groupsMap = new Map();
      byStatus[column.key].forEach((tour) => {
        const propertyId = tour.property_details?.id || `unknown-${tour.id}`;
        const propertyName = tour.property_details?.name || 'Unknown Property';
        const propertyAddress = tour.property_details?.address || '';
        if (!groupsMap.has(propertyId)) {
          groupsMap.set(propertyId, {
            propertyId: String(propertyId),
            propertyName,
            propertyAddress,
            tours: [],
          });
        }
        groupsMap.get(propertyId).tours.push(tour);
      });

      const groups = Array.from(groupsMap.values()).sort((a, b) => a.propertyName.localeCompare(b.propertyName));
      return { ...column, groups };
    });
  }, [filteredTours]);

  const selectedTour = useMemo(
    () => filteredTours.find((tour) => String(tour.id) === String(selectedTourId)) || null,
    [filteredTours, selectedTourId]
  );

  const kpi = useMemo(() => {
    const pending = tours.filter((t) => t.status === 'pending').length;
    const scheduled = tours.filter((t) => t.status === 'scheduled').length;
    const completed = tours.filter((t) => t.status === 'completed').length;
    const completionRate = tours.length > 0 ? Math.round((completed / tours.length) * 100) : 0;
    return {
      total: tours.length,
      pending,
      scheduled,
      completed,
      completionRate,
    };
  }, [tours]);

  useEffect(() => {
    if (status === 'authenticated' && session?.accessToken) {
      fetchTours({ showLoader: true });
    }
  }, [status, session?.accessToken]);

  const fetchTours = async ({ showLoader = false } = {}) => {
    try {
      if (showLoader) {
        setLoading(true);
      }
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/tours/`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Failed to load tours.'));
      }

      const data = await response.json();
      setTours(Array.isArray(data) ? data : data.results || []);
    } catch (loadError) {
      const message = getFriendlyErrorMessage(loadError, 'Failed to load tours.');
      setError(message);
      toast.error(message);
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  };

  const setBusy = (tourId, busy) => {
    setActionBusy((prev) => ({ ...prev, [tourId]: busy }));
  };

  const scheduleTour = async (tourId) => {
    const scheduledDate = scheduleDates[tourId];
    if (!scheduledDate) {
      toast.info('Select a schedule date and time first.');
      return;
    }

    try {
      setBusy(tourId, true);
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/tours/${tourId}/schedule/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ scheduled_date: new Date(scheduledDate).toISOString() }),
      });

      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Failed to schedule tour.'));
      }

      await fetchTours();
      toast.success('Tour scheduled successfully.');
    } catch (scheduleError) {
      const message = getFriendlyErrorMessage(scheduleError, 'Failed to schedule tour.');
      setError(message);
      toast.error(message);
    } finally {
      setBusy(tourId, false);
    }
  };

  const completeTour = async (tourId) => {
    const payload = completeData[tourId] || {};

    try {
      setBusy(tourId, true);
      setError('');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/tours/${tourId}/complete/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          tour_notes: payload.tour_notes || '',
          student_interest_level: payload.student_interest_level ? Number(payload.student_interest_level) : null,
          units_shown: payload.units_shown
            ? payload.units_shown.split(',').map((unit) => unit.trim()).filter(Boolean)
            : [],
        }),
      });

      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Failed to complete tour.'));
      }

      await fetchTours();
      toast.success('Tour marked as completed.');
    } catch (completeError) {
      const message = getFriendlyErrorMessage(completeError, 'Failed to complete tour.');
      setError(message);
      toast.error(message);
    } finally {
      setBusy(tourId, false);
    }
  };

  return (
    <RoleProtectedLayout allowedRoles={['landlord']}>
      <DashboardLayout sidebarItems={landlordSidebarItems}>
        <div className="p-6 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Property Tours</h1>
            <p className="text-gray-600 mt-1">Manage requests by status, property, and unit.</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-500">Total Tours</p>
              <p className="text-xl font-semibold text-gray-900">{kpi.total}</p>
            </div>
            <div className="bg-white border border-yellow-200 rounded-lg p-3">
              <p className="text-xs text-yellow-700">Pending</p>
              <p className="text-xl font-semibold text-yellow-900">{kpi.pending}</p>
            </div>
            <div className="bg-white border border-blue-200 rounded-lg p-3">
              <p className="text-xs text-blue-700">Scheduled</p>
              <p className="text-xl font-semibold text-blue-900">{kpi.scheduled}</p>
            </div>
            <div className="bg-white border border-green-200 rounded-lg p-3">
              <p className="text-xs text-green-700">Completed</p>
              <p className="text-xl font-semibold text-green-900">{kpi.completed}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-3 col-span-2 lg:col-span-1">
              <p className="text-xs text-gray-500">Completion Rate</p>
              <p className="text-xl font-semibold text-gray-900">{kpi.completionRate}%</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filters.status}
              onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
              className="border border-gray-300 rounded px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={filters.propertyId}
              onChange={(event) => setFilters((prev) => ({ ...prev, propertyId: event.target.value }))}
              className="border border-gray-300 rounded px-3 py-2 text-sm"
            >
              <option value="all">All Properties</option>
              {propertyOptions.map((propertyOption) => (
                <option key={propertyOption.id} value={propertyOption.id}>
                  {propertyOption.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={filters.search}
              onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
              placeholder="Search student or unit"
              className="border border-gray-300 rounded px-3 py-2 text-sm min-w-56"
            />
          </div>

          {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded">{error}</div>}

          {loading ? (
            <div className="bg-white border border-gray-200 rounded-lg p-6 text-gray-600">Loading tours...</div>
          ) : filteredTours.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-600">
              No tours found for this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {groupedColumns.map((column) => (
                <div key={column.key} className="bg-white border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-gray-900">{column.label}</h2>
                    <span className="text-xs text-gray-500">
                      {column.groups.reduce((total, group) => total + group.tours.length, 0)}
                    </span>
                  </div>

                  <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
                    {column.groups.length === 0 ? (
                      <p className="text-xs text-gray-500">No tours</p>
                    ) : (
                      column.groups.map((group) => (
                        <div key={`${column.key}-${group.propertyId}`} className="border border-gray-100 rounded-lg p-2">
                          <div className="mb-2">
                            <p className="text-xs font-semibold text-gray-900">{group.propertyName}</p>
                            {group.propertyAddress && <p className="text-xs text-gray-500">{group.propertyAddress}</p>}
                          </div>

                          <div className="space-y-2">
                            {group.tours.map((tour) => {
                              const selected = String(tour.id) === String(selectedTourId);
                              return (
                                <button
                                  key={tour.id}
                                  type="button"
                                  onClick={() => setSelectedTourId(tour.id)}
                                  className={`w-full text-left rounded-md border p-2 transition-colors ${
                                    selected
                                      ? 'border-blue-400 bg-blue-50'
                                      : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <img
                                        src={getUnitImage(tour)}
                                        alt={getUnitName(tour)}
                                        className="w-8 h-8 rounded object-cover border border-gray-200 flex-shrink-0"
                                      />
                                      <p className="text-xs font-medium text-gray-900 truncate">{getStudentName(tour)}</p>
                                    </div>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                                        statusStyles[tour.status] || statusStyles.cancelled
                                      }`}
                                    >
                                      {tour.status_display || tour.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-600 truncate mt-1">Unit: {getUnitName(tour)}</p>
                                  <p className="text-[11px] text-gray-500 mt-1">
                                    {tour.scheduled_date
                                      ? `Scheduled ${new Date(tour.scheduled_date).toLocaleString()}`
                                      : `Requested ${new Date(tour.created_at).toLocaleString()}`}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedTour && (
            <div className="fixed inset-0 z-40">
              <div className="absolute inset-0 bg-black/30" onClick={() => setSelectedTourId(null)} />
              <div className="absolute right-0 top-0 h-full w-full sm:w-[30rem] bg-white shadow-xl border-l border-gray-200 overflow-y-auto">
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900">Tour Details</h2>
                      <p className="text-sm text-gray-600">{getStudentName(selectedTour)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTourId(null)}
                      className="px-2 py-1 text-sm text-gray-600 hover:text-gray-900"
                    >
                      Close
                    </button>
                  </div>

                  <div className="border border-gray-200 rounded-lg p-3 space-y-2 text-sm">
                    <div className="mb-3">
                      <img
                        src={getUnitImage(selectedTour)}
                        alt={getUnitName(selectedTour)}
                        className="w-full h-44 rounded-lg object-cover border border-gray-200"
                      />
                    </div>
                    <p>
                      <span className="font-medium text-gray-800">Property:</span>{' '}
                      {selectedTour.property_details?.name || 'Property'}
                    </p>
                    <p>
                      <span className="font-medium text-gray-800">Unit:</span> {getUnitName(selectedTour)}
                    </p>
                    <p>
                      <span className="font-medium text-gray-800">Student Email:</span>{' '}
                      {selectedTour.student_details?.email || 'N/A'}
                    </p>
                    <p>
                      <span className="font-medium text-gray-800">Requested:</span>{' '}
                      {new Date(selectedTour.created_at).toLocaleString()}
                    </p>
                    <p>
                      <span className="font-medium text-gray-800">Scheduled:</span>{' '}
                      {selectedTour.scheduled_date
                        ? new Date(selectedTour.scheduled_date).toLocaleString()
                        : 'Not scheduled'}
                    </p>
                    <p>
                      <span className="font-medium text-gray-800">Status:</span>{' '}
                      {selectedTour.status_display || selectedTour.status}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-gray-800 mb-2">Preferred Dates</p>
                    {Array.isArray(selectedTour.requested_dates) && selectedTour.requested_dates.length > 0 ? (
                      <ul className="text-sm text-gray-600 space-y-1">
                        {selectedTour.requested_dates.map((date, index) => (
                          <li key={`${selectedTour.id}-pref-${index}`}>{new Date(date).toLocaleString()}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-gray-500">No preferred dates submitted.</p>
                    )}
                  </div>

                  {(selectedTour.status === 'pending' || selectedTour.status === 'scheduled') && (
                    <div className="pt-3 border-t border-gray-200 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Schedule Date & Time</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="datetime-local"
                            value={scheduleDates[selectedTour.id] || ''}
                            onChange={(event) =>
                              setScheduleDates((prev) => ({ ...prev, [selectedTour.id]: event.target.value }))
                            }
                            className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm"
                          />
                          <button
                            onClick={() => scheduleTour(selectedTour.id)}
                            disabled={!!actionBusy[selectedTour.id]}
                            className="px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
                          >
                            {actionBusy[selectedTour.id] ? 'Saving...' : 'Set'}
                          </button>
                        </div>
                      </div>

                      {selectedTour.status === 'scheduled' && (
                        <div>
                          <p className="text-sm font-medium text-gray-700 mb-2">Complete Tour</p>
                          <div className="grid grid-cols-1 gap-2 mb-2">
                            <input
                              type="text"
                              placeholder="Units shown (comma-separated)"
                              value={completeData[selectedTour.id]?.units_shown || ''}
                              onChange={(event) =>
                                setCompleteData((prev) => ({
                                  ...prev,
                                  [selectedTour.id]: {
                                    ...(prev[selectedTour.id] || {}),
                                    units_shown: event.target.value,
                                  },
                                }))
                              }
                              className="border border-gray-300 rounded px-3 py-2 text-sm"
                            />
                            <select
                              value={completeData[selectedTour.id]?.student_interest_level || ''}
                              onChange={(event) =>
                                setCompleteData((prev) => ({
                                  ...prev,
                                  [selectedTour.id]: {
                                    ...(prev[selectedTour.id] || {}),
                                    student_interest_level: event.target.value,
                                  },
                                }))
                              }
                              className="border border-gray-300 rounded px-3 py-2 text-sm"
                            >
                              <option value="">Interest Level</option>
                              <option value="1">Low</option>
                              <option value="2">Medium</option>
                              <option value="3">High</option>
                            </select>
                          </div>
                          <textarea
                            placeholder="Tour notes"
                            value={completeData[selectedTour.id]?.tour_notes || ''}
                            onChange={(event) =>
                              setCompleteData((prev) => ({
                                ...prev,
                                [selectedTour.id]: { ...(prev[selectedTour.id] || {}), tour_notes: event.target.value },
                              }))
                            }
                            rows={3}
                            className="w-full border border-gray-300 rounded px-3 py-2 text-sm"
                          />
                          <button
                            onClick={() => completeTour(selectedTour.id)}
                            disabled={!!actionBusy[selectedTour.id]}
                            className="mt-2 px-3 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-60"
                          >
                            {actionBusy[selectedTour.id] ? 'Saving...' : 'Mark Completed'}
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
    </RoleProtectedLayout>
  );
}

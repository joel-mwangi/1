'use client';

const statusClassMap = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  active: 'bg-blue-100 text-blue-800',
  completed: 'bg-gray-100 text-gray-800',
  cancelled: 'bg-gray-100 text-gray-800',
};

const tenancyStatusClassMap = {
  requested: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-800',
  declined: 'bg-red-100 text-red-800',
};

const formatDate = (value, fallback = 'Not provided') => {
  if (!value) return fallback;
  return new Date(value).toLocaleDateString();
};

const formatDateTime = (value, fallback = 'Not provided') => {
  if (!value) return fallback;
  return new Date(value).toLocaleString();
};

export default function ApplicationCard({
  application,
  busyActions,
  tenancyDecisionDate,
  onTenancyDecisionDateChange,
  onApplicationAction,
  onTenancyDecision,
  onOpenDetails,
}) {
  const studentAvatar = application.student?.avatar || '/default-avatar.png';
  const listingImage =
    application.listing?.cover_image ||
    (Array.isArray(application.listing?.images) && application.listing.images.length > 0
      ? application.listing.images[0]
      : null) ||
    application.listing?.property_cover_image ||
    '/placeholder.png';

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex justify-between items-start">
        <div className="flex items-start space-x-4">
          <img
            src={studentAvatar}
            alt={application.student?.name || 'Student'}
            className="w-12 h-12 rounded-full object-cover border border-gray-200"
          />
          <div>
            <h3 className="font-semibold">{application.student.name}</h3>
            <p className="text-sm text-gray-600">{application.student.email}</p>
            <p className="text-sm text-gray-600">{application.student.university}</p>

            <div className="mt-2">
              <span className="text-sm font-medium">Applied for: </span>
              <span className="text-sm text-gray-600">{application.listing.title}</span>
            </div>

            <div className="mt-1">
              <span className="text-sm font-medium">Property: </span>
              <span className="text-sm text-gray-600">{application.listing.property_name || 'N/A'}</span>
            </div>

            <div className="mt-1">
              <span className="text-sm font-medium">Unit: </span>
              <span className="text-sm text-gray-600">
                {application.listing.unit_number || application.listing.unit_type_display || 'N/A'}
              </span>
            </div>
            <div className="mt-2">
              <img
                src={listingImage}
                alt={application.listing?.title || 'Listing'}
                className="w-20 h-14 rounded object-cover border border-gray-200"
              />
            </div>

            <div className="mt-1">
              <span className="text-sm font-medium">Applied on: </span>
              <span className="text-sm text-gray-600">{formatDate(application.created_at)}</span>
            </div>

            <div className="mt-1">
              <span className="text-sm font-medium">Planned move-in: </span>
              <span className="text-sm text-gray-600">{formatDateTime(application.move_in_at)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col space-y-2">
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${
              statusClassMap[application.status] || 'bg-gray-100 text-gray-800'
            }`}
          >
            {application.status}
          </span>

          {application.status === 'pending' && (
            <div className="flex space-x-2">
              <button
                onClick={() => onApplicationAction(application.id, 'approve')}
                disabled={!!busyActions[`${application.id}-approve`]}
                className="px-3 py-1 bg-green-500 text-white rounded text-sm hover:bg-green-600 disabled:opacity-60"
              >
                {busyActions[`${application.id}-approve`] ? 'Saving...' : 'Approve'}
              </button>
              <button
                onClick={() => onApplicationAction(application.id, 'reject')}
                disabled={!!busyActions[`${application.id}-reject`]}
                className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600 disabled:opacity-60"
              >
                {busyActions[`${application.id}-reject`] ? 'Saving...' : 'Reject'}
              </button>
            </div>
          )}

          {application.end_request_status && application.end_request_status !== 'none' && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                tenancyStatusClassMap[application.end_request_status] || 'bg-gray-100 text-gray-800'
              }`}
            >
              Tenancy End: {application.end_request_status}
            </span>
          )}
        </div>
      </div>

      {application.message && (
        <div className="mt-4 p-3 bg-gray-50 rounded">
          <p className="text-sm text-gray-700">{application.message}</p>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={() => onOpenDetails(application.id)}
          className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50"
        >
          View Details
        </button>
      </div>

      {application.end_request_status && application.end_request_status !== 'none' && (
        <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded">
          <p className="text-sm text-amber-800">
            <span className="font-semibold">Requested move-out:</span> {formatDate(application.move_out_date, 'Not set')}
          </p>
          {application.notice_submitted_at && (
            <p className="text-xs text-amber-700 mt-1">
              Notice submitted: {formatDateTime(application.notice_submitted_at)}
            </p>
          )}

          {application.end_request_status === 'requested' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={tenancyDecisionDate || ''}
                onChange={(event) => onTenancyDecisionDateChange(application.id, event.target.value)}
                className="px-2 py-1 border border-amber-300 rounded text-sm"
              />
              <button
                onClick={() => onTenancyDecision(application.id, 'approve')}
                disabled={!!busyActions[`${application.id}-tenancy-approve`]}
                className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-60"
              >
                {busyActions[`${application.id}-tenancy-approve`] ? 'Saving...' : 'Approve End'}
              </button>
              <button
                onClick={() => onTenancyDecision(application.id, 'decline')}
                disabled={!!busyActions[`${application.id}-tenancy-decline`]}
                className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:opacity-60"
              >
                {busyActions[`${application.id}-tenancy-decline`] ? 'Saving...' : 'Decline End'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

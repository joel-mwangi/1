'use client';

export default function ApplicationsFilters({ filters, onFiltersChange }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <select
        value={filters.status}
        onChange={(event) => onFiltersChange({ ...filters, status: event.target.value })}
        className="px-3 py-2 border border-gray-300 rounded text-sm"
      >
        <option value="all">All statuses</option>
        <option value="pending">Pending</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
        <option value="active">Active</option>
        <option value="completed">Completed</option>
        <option value="cancelled">Cancelled</option>
      </select>
      <input
        type="text"
        value={filters.search}
        onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
        placeholder="Search by student, email, university, listing"
        className="px-3 py-2 border border-gray-300 rounded text-sm min-w-72"
      />
      <select
        value={filters.tenancyEnd}
        onChange={(event) => onFiltersChange({ ...filters, tenancyEnd: event.target.value })}
        className="px-3 py-2 border border-gray-300 rounded text-sm"
      >
        <option value="all">All tenancy requests</option>
        <option value="requested">Termination requested</option>
        <option value="approved">Termination approved</option>
        <option value="declined">Termination declined</option>
        <option value="none">No termination request</option>
      </select>
    </div>
  );
}

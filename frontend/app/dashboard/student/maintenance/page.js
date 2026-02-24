"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { studentSidebarItems } from "../page";
import { Wrench, AlertCircle, CheckCircle2 } from "lucide-react";

export default function StudentMaintenancePage() {
  const { data: session } = useSession();
  const [bookings, setBookings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState({
    property_id: "",
    listing_id: "",
    title: "",
    description: "",
    priority: "medium",
  });

  const getParentPropertyId = (booking) => {
    const parent = booking?.listing?.parent_property;
    if (parent && typeof parent === "object") return String(parent.id || "");
    if (parent !== undefined && parent !== null) return String(parent);
    return "";
  };

  const getPropertyLabel = (booking) => {
    const listing = booking?.listing || {};
    const parent = listing.parent_property;
    if (parent && typeof parent === "object" && parent.name) return parent.name;
    if (listing.parent_property_name) return listing.parent_property_name;

    const title = listing.title || "";
    const unitNumber = (listing.unit_number || "").trim();
    if (unitNumber && title.includes(` ${unitNumber}`)) {
      return title.split(` ${unitNumber}`)[0].trim() || `Property #${getParentPropertyId(booking) || "N/A"}`;
    }
    if (title.includes(" - ")) {
      return title.split(" - ")[0].trim();
    }
    return `Property #${getParentPropertyId(booking) || "N/A"}`;
  };

  const getPropertyKey = (booking) => {
    const propertyId = getParentPropertyId(booking);
    return propertyId || `listing:${booking?.listing?.id || ""}`;
  };

  const getUnitLabel = (booking) => {
    const listing = booking?.listing || {};
    if (listing.unit_number) return listing.unit_number;
    return listing.title || "Booked Unit";
  };

  const getUnitImage = (listing) => {
    return (
      listing?.image ||
      (Array.isArray(listing?.images) && listing.images.length > 0 ? listing.images[0] : null) ||
      "/placeholder.png"
    );
  };

  useEffect(() => {
    if (!session?.accessToken) return;
    loadData();
  }, [session?.accessToken]);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const headers = { Authorization: `Bearer ${session.accessToken}` };
      const [bookingsRes, requestsRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/student/applications/`, { headers }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/?ordering=-created_at`, { headers }),
      ]);

      if (!bookingsRes.ok) {
        setError("Failed to load bookings.");
        return;
      }
      if (!requestsRes.ok) {
        setError("Failed to load maintenance requests.");
        return;
      }

      const bookingsData = await bookingsRes.json();
      const requestsData = await requestsRes.json();

      const activeBookings = (bookingsData || []).filter((b) => b.status === "active");
      setBookings(activeBookings);
      setRequests(Array.isArray(requestsData) ? requestsData : []);

      if (activeBookings.length > 0 && !form.listing_id) {
        const firstBooking = activeBookings[0];
        setForm((prev) => ({
          ...prev,
          property_id: getPropertyKey(firstBooking),
          listing_id: String(firstBooking.listing?.id || ""),
        }));
      }
    } catch (err) {
      setError(err.message || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const resolvedListingId =
        form.listing_id ||
        (selectedBooking?.listing?.id ? String(selectedBooking.listing.id) : "");

      if (!resolvedListingId) {
        setError("Please select a property with an active unit before submitting.");
        return;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          ...form,
          listing_id: Number(resolvedListingId),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        const message =
          data?.error ||
          data?.detail ||
          (typeof data === "object" ? Object.values(data).flat().join(" ") : "Failed to submit request.");
        setError(message);
        return;
      }

      setSuccess("Maintenance request submitted.");
      setForm((prev) => ({ ...prev, title: "", description: "", priority: "medium" }));
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  const priorityClass = (priority) => {
    if (priority === "urgent") return "bg-red-100 text-red-700";
    if (priority === "high") return "bg-orange-100 text-orange-700";
    if (priority === "medium") return "bg-blue-100 text-blue-700";
    return "bg-gray-100 text-gray-700";
  };

  const statusClass = (status) => {
    if (status === "completed") return "bg-green-100 text-green-700";
    if (status === "in_progress") return "bg-amber-100 text-amber-700";
    if (status === "pending") return "bg-slate-100 text-slate-700";
    return "bg-gray-100 text-gray-700";
  };

  const propertyOptions = bookings.reduce((acc, booking) => {
    const propertyId = getParentPropertyId(booking);
    const key = getPropertyKey(booking);
    if (!acc.find((item) => item.key === key)) {
      acc.push({
        key,
        propertyId,
        label: getPropertyLabel(booking),
      });
    }
    return acc;
  }, []);

  const selectedBooking =
    bookings.find((booking) => String(booking?.listing?.id || "") === String(form.listing_id)) || null;

  useEffect(() => {
    if (bookings.length === 0) return;

    // If there is only one property, keep it as the enforced default.
    if (propertyOptions.length === 1) {
      const onlyPropertyKey = propertyOptions[0].key;
      const firstBookingForProperty =
        bookings.find((booking) => getPropertyKey(booking) === onlyPropertyKey) || bookings[0];
      const nextListingId = String(firstBookingForProperty?.listing?.id || "");

      setForm((prev) => {
        if (prev.property_id === onlyPropertyKey && String(prev.listing_id) === nextListingId) {
          return prev;
        }
        return {
          ...prev,
          property_id: onlyPropertyKey,
          listing_id: nextListingId,
        };
      });
      return;
    }

    const hasValidSelection = bookings.some(
      (booking) => String(booking?.listing?.id || "") === String(form.listing_id)
    );

    if (!hasValidSelection) {
      const firstBooking = bookings[0];
      setForm((prev) => ({
        ...prev,
        property_id: getPropertyKey(firstBooking),
        listing_id: String(firstBooking?.listing?.id || ""),
      }));
    }
  }, [bookings, form.listing_id, propertyOptions]);

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Maintenance</h1>
          <p className="text-gray-600 mt-1">Submit maintenance requests for your active booking.</p>
        </div>

        {error && (
          <div className="flex items-start gap-3 p-4 rounded-lg border border-red-200 bg-red-50 text-red-700">
            <AlertCircle className="w-5 h-5 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-3 p-4 rounded-lg border border-green-200 bg-green-50 text-green-700">
            <CheckCircle2 className="w-5 h-5 mt-0.5" />
            <p>{success}</p>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">New Request</h2>
          {loading ? (
            <p className="text-gray-600">Loading...</p>
          ) : bookings.length === 0 ? (
            <p className="text-gray-600">
              You can submit maintenance requests only after your booking is active.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Property</label>
                <select
                  value={form.property_id}
                  onChange={(e) => {
                    const selectedPropertyKey = e.target.value;
                    const matchedBooking =
                      bookings.find((booking) => getPropertyKey(booking) === selectedPropertyKey) || null;
                    setForm((prev) => ({
                      ...prev,
                      property_id: selectedPropertyKey,
                      listing_id: matchedBooking ? String(matchedBooking.listing?.id || "") : "",
                    }));
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  required
                >
                  {propertyOptions.map((propertyOption) => (
                    <option key={propertyOption.key} value={propertyOption.key}>
                      {propertyOption.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Unit (Auto-filled)</label>
                {selectedBooking?.listing && (
                  <img
                    src={getUnitImage(selectedBooking.listing)}
                    alt={getUnitLabel(selectedBooking)}
                    className="w-24 h-16 rounded border border-gray-200 object-cover mb-2"
                  />
                )}
                <input
                  type="text"
                  value={selectedBooking ? getUnitLabel(selectedBooking) : ""}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-gray-50 text-gray-700"
                  readOnly
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 min-h-28"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Wrench className="w-4 h-4" />
                {submitting ? "Submitting..." : "Submit Request"}
              </button>
            </form>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">My Requests</h2>
          {loading ? (
            <p className="text-gray-600">Loading...</p>
          ) : requests.length === 0 ? (
            <p className="text-gray-600">No maintenance requests yet.</p>
          ) : (
            <div className="space-y-3">
              {requests.map((request) => (
                <div key={request.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-gray-900">{request.title}</h3>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-1 rounded-full ${priorityClass(request.priority)}`}>
                        {request.priority_display || request.priority}
                      </span>
                      <span className={`text-xs px-2 py-1 rounded-full ${statusClass(request.status)}`}>
                        {request.status_display || request.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mt-2">{request.description}</p>
                  {request.listing?.title && (
                    <div className="mt-2 flex items-start gap-3">
                      <img
                        src={getUnitImage(request.listing)}
                        alt={request.listing.title}
                        className="w-16 h-12 rounded border border-gray-200 object-cover"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Unit: {request.listing.unit_number || request.listing.title}
                      </p>
                    </div>
                  )}
                  {request.scheduled_at && (
                    <p className="text-xs text-blue-700 mt-2">
                      Scheduled maintenance: {new Date(request.scheduled_at).toLocaleString()}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}


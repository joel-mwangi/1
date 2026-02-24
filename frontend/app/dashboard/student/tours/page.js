"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import RoleProtectedLayout from "@/components/auth/RoleProtectedLayout";
import { studentSidebarItems } from "../page";
import Link from "next/link";
import { toast } from "react-toastify";
import { getApiErrorMessage, getFriendlyErrorMessage } from "@/utils/errorHandling";

const statusStyles = {
  pending: "bg-yellow-100 text-yellow-800",
  scheduled: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-gray-100 text-gray-800",
};

export default function StudentToursPage() {
  const { data: session } = useSession();
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session?.accessToken) {
      fetchTours();
    }
  }, [session]);

  const fetchTours = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/tours/`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        const message = await getApiErrorMessage(response, "Failed to load tours.");
        setError(message);
        toast.error(message);
        return;
      }

      const data = await response.json();
      setTours(Array.isArray(data) ? data : (data.results || []));
    } catch (err) {
      console.error("Error fetching tours:", err);
      const message = getFriendlyErrorMessage(err, "Failed to load tours.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleProtectedLayout allowedRoles={["student"]}>
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">My Tours</h1>
              <p className="text-gray-600 mt-1">Track your property tour requests and status.</p>
            </div>
            <Link
              href="/dashboard/student/search"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Find Properties
            </Link>
          </div>

          {loading && (
            <div className="bg-white rounded-lg border border-gray-200 p-6 text-gray-600">
              Loading tours...
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 mb-4">
              {error}
            </div>
          )}

          {!loading && !error && tours.length === 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <h2 className="text-lg font-semibold text-gray-900">No tours yet</h2>
              <p className="text-gray-600 mt-2 mb-4">Request a tour from any listing details page.</p>
              <Link
                href="/dashboard/student/search"
                className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Browse Listings
              </Link>
            </div>
          )}

          {!loading && !error && tours.length > 0 && (
            <div className="space-y-4">
              {tours.map((tour) => {
                const property = tour.property_details || {};
                const propertyImage = property.cover_image || (Array.isArray(property.images) && property.images.length > 0 ? property.images[0] : null);

                return (
                  <div key={tour.id} className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="w-full md:w-36 h-44 md:h-28 rounded-lg overflow-hidden border border-gray-100 flex-shrink-0">
                        <img
                          src={propertyImage || "/placeholder.png"}
                          alt={property.name || "Property"}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900">
                              {property.name || "Property Tour"}
                            </h3>
                            <p className="text-sm text-gray-600">
                              Requested on {new Date(tour.created_at).toLocaleString()}
                            </p>
                            {tour.listing && (
                              <p className="text-sm text-gray-600 mt-1">
                                <span className="font-medium text-gray-800">Unit:</span> #{tour.listing}
                              </p>
                            )}
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusStyles[tour.status] || statusStyles.cancelled}`}>
                            {tour.status_display || tour.status}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="font-medium text-gray-800 mb-1">Preferred Dates</p>
                            {Array.isArray(tour.requested_dates) && tour.requested_dates.length > 0 ? (
                              <ul className="space-y-1 text-gray-600">
                                {tour.requested_dates.map((dateValue, idx) => (
                                  <li key={`${tour.id}-date-${idx}`}>{new Date(dateValue).toLocaleString()}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-gray-500">Not provided</p>
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-gray-800 mb-1">Scheduled Date</p>
                            <p className="text-gray-600">
                              {tour.scheduled_date ? new Date(tour.scheduled_date).toLocaleString() : "Not scheduled yet"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DashboardLayout>
    </RoleProtectedLayout>
  );
}



"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import RoleProtectedLayout from "@/components/auth/RoleProtectedLayout";
import { landlordSidebarItems } from "../../page";
import { ArrowLeft, Calendar, Home, User, Wrench } from "lucide-react";

export default function LandlordMaintenanceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { data: session } = useSession();

  const [requestData, setRequestData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session?.accessToken || !params?.id) return;
    fetchRequestDetail();
  }, [session?.accessToken, params?.id]);

  const fetchRequestDetail = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/${params.id}/`,
        {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error("Maintenance request not found.");
      }

      const data = await response.json();
      setRequestData(data);
      setError("");
    } catch (fetchError) {
      setError(fetchError.message || "Failed to load maintenance request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleProtectedLayout allowedRoles={["landlord"]}>
      <DashboardLayout sidebarItems={landlordSidebarItems}>
        <div className="p-6 space-y-6">
          <button
            onClick={() => router.push("/dashboard/landlord/maintenance")}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:text-gray-900 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Maintenance
          </button>

          {loading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>
          ) : (
            <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                  <Wrench className="w-6 h-6 text-orange-600" />
                  {requestData?.title || "Maintenance Request"}
                </h1>
                <p className="text-gray-600 mt-2">{requestData?.description || "No description provided."}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1">Status</p>
                  <p className="font-medium text-gray-900">{requestData?.status_display || requestData?.status || "N/A"}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1">Priority</p>
                  <p className="font-medium text-gray-900">{requestData?.priority_display || requestData?.priority || "N/A"}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                    <User className="w-4 h-4" />
                    Reported By
                  </p>
                  <p className="font-medium text-gray-900">
                    {requestData?.tenant?.name || requestData?.tenant?.email || "N/A"}
                  </p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                    <Home className="w-4 h-4" />
                    Property / Unit
                  </p>
                  <p className="font-medium text-gray-900">
                    {requestData?.listing?.title || requestData?.property?.name || "N/A"}
                  </p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg md:col-span-2">
                  <p className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Submitted
                  </p>
                  <p className="font-medium text-gray-900">
                    {(requestData?.created_at && new Date(requestData.created_at).toLocaleString()) ||
                      (requestData?.createdAt && new Date(requestData.createdAt).toLocaleString()) ||
                      "N/A"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </DashboardLayout>
    </RoleProtectedLayout>
  );
}


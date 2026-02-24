'use client';

import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import RoleProtectedLayout from "@/components/auth/RoleProtectedLayout";
import { landlordSidebarItems } from "../../page";
import { Calendar, Home, Mail, User } from "lucide-react";

export default function TenantDetailPage() {
  const { data: session } = useSession();
  const params = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session?.accessToken && params?.id) {
      fetchTenantBooking();
    }
  }, [session?.accessToken, params?.id]);

  const fetchTenantBooking = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/listings/tenants/${params.id}/`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Tenant details not found");
      }

      const data = await response.json();
      setBooking(data);
    } catch (fetchError) {
      setError(getFriendlyErrorMessage(fetchError, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(fetchError, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleProtectedLayout allowedRoles={["landlord"]}>
      <DashboardLayout sidebarItems={landlordSidebarItems}>
        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>
          ) : (
            <div className="space-y-6">
              <h1 className="text-2xl font-bold text-gray-900">Tenant Details</h1>
              <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <User className="w-5 h-5 text-blue-600" />
                  <span className="font-semibold text-gray-900">
                    {booking?.student?.first_name || booking?.student?.last_name
                      ? `${booking.student.first_name || ""} ${booking.student.last_name || ""}`.trim()
                      : booking?.student?.email || "Unknown"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-blue-600" />
                  <span className="text-gray-700">{booking?.student?.email || "N/A"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Home className="w-5 h-5 text-blue-600" />
                  <span className="text-gray-700">{booking?.listing?.title || "N/A"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-blue-600" />
                  <span className="text-gray-700">
                    {(booking?.start_date && new Date(booking.start_date).toLocaleDateString()) || "Not set"} -{" "}
                    {(booking?.end_date && new Date(booking.end_date).toLocaleDateString()) || "Not set"}
                  </span>
                </div>
                <div className="text-sm text-gray-600">
                  Status: <span className="font-medium text-gray-900">{booking?.status || "N/A"}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </DashboardLayout>
    </RoleProtectedLayout>
  );
}


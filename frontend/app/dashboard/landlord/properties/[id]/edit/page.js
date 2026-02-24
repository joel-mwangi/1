"use client";
import { toast } from "react-toastify";
import { getApiErrorMessage, getFriendlyErrorMessage } from "@/utils/errorHandling";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import PropertyDetailsForm from "@/components/landlord/PropertyDetailsForm";
import { landlordSidebarItems } from "@/app/dashboard/landlord/page";

export default function EditPropertyPage() {
  const { data: session } = useSession();
  const params = useParams();
  const propertyId = params?.id;

  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session?.accessToken || !propertyId) return;

    const fetchProperty = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/landlord/properties/${propertyId}/`,
          {
            headers: {
              Authorization: `Bearer ${session.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, "Failed to fetch property details."));
        }

        const data = await response.json();
        setProperty(data);
      } catch (fetchError) {
        const message = getFriendlyErrorMessage(fetchError, "Failed to fetch property details.");
        setError(message);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    };

    fetchProperty();
  }, [propertyId, session?.accessToken]);

  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-6">Edit Property</h1>
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
          </div>
        ) : error ? (
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200">
            {error}
          </div>
        ) : (
          <PropertyDetailsForm property={property} />
        )}
      </div>
    </DashboardLayout>
  );
}



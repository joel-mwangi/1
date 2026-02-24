"use client";

import DashboardLayout from "@/components/dashboard/DashboardLayout";
import PropertyForm from "@/components/landlord/PropertyForm";
import { landlordSidebarItems } from "@/app/dashboard/landlord/page";

export default function NewListingPage() {
  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-6">Add New Unit</h1>
        <PropertyForm />
      </div>
    </DashboardLayout>
  );
}


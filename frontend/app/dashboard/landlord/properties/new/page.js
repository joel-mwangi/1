"use client";
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import PropertyDetailsForm from '@/components/landlord/PropertyDetailsForm';
import { landlordSidebarItems } from '@/app/dashboard/landlord/page';


export default function NewPropertyPage() {
  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-6">Add New Property</h1>
        <PropertyDetailsForm />
      </div>
    </DashboardLayout>
  );
}


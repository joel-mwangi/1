"use client";
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import RoleProtectedLayout from '@/components/auth/RoleProtectedLayout';
import { studentSidebarItems } from '../page';

export default function StudentSettingsPage() {
  return (
    <RoleProtectedLayout allowedRoles={['student']}>
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="p-6">
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="mt-2 text-gray-600">
            Settings page is ready. Preferences and account controls can be added here.
          </p>
        </div>
      </DashboardLayout>
    </RoleProtectedLayout>
  );
}

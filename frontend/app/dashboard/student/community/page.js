"use client";

import CommunityPage from "@/components/community/CommunityPage";
import { studentSidebarItems } from "../page";

export default function StudentCommunityPage() {
  return (
    <CommunityPage
      allowedRoles={["student"]}
      sidebarItems={studentSidebarItems}
      title="Student Community"
      subtitle="Connect with fellow students in Feed and manage chats in Inbox"
    />
  );
}


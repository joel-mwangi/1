"use client";

import CommunityPage from "@/components/community/CommunityPage";
import { landlordSidebarItems } from "../page";

export default function LandlordCommunityPage() {
  return (
    <CommunityPage
      allowedRoles={["landlord"]}
      sidebarItems={landlordSidebarItems}
      title="Landlord Community"
      subtitle="Engage in community Feed and manage conversations in Inbox"
    />
  );
}


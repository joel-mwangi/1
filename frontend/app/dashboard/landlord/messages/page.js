"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LandlordMessagesPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/landlord/community?tab=inbox");
  }, [router]);

  return null;
}


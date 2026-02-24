"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function StudentMessagesPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/student/community?tab=inbox");
  }, [router]);

  return null;
}


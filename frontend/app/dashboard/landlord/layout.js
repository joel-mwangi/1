"use client";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function LandlordLayout({ children }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {


    if (status === "unauthenticated") {
      router.push("/login?callbackUrl=/dashboard/landlord");
      return;
    }

    if (status === "authenticated" && session?.user) {
      const userRole = session.user.role;

      if (userRole === "pending") {
        router.push("/select_role");
        return;
      }

      if (userRole !== "landlord") {
        router.push(`/dashboard/${userRole}`);
        return;
      }
    }
  }, [status, session, router]);

  if (status === "unauthenticated" || session?.user?.role !== "landlord") {
    return null;
  }

  return <>{children}</>;
}

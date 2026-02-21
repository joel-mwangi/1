"use client";

import { SessionProvider } from "next-auth/react";
import { LoadingProvider } from "@/components/LoadingContext";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export function Providers({ children }) {
  return (
    <SessionProvider>
      <LoadingProvider>
        {children}
        <ToastContainer
          position="top-right"
          autoClose={3500}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="light"
        />
      </LoadingProvider>
    </SessionProvider>
  );
}

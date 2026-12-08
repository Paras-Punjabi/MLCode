"use client";
import React from "react";
import AuthProvider from "../contexts/auth.context";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "@/components/ui/sonner";

export const Providers: React.FC<{ children: React.ReactNode }> = (props) => {
  return (
    <ClerkProvider>
      <AuthProvider>
        <Toaster position="top-center" closeButton duration={3500} />
        {props.children}
      </AuthProvider>
    </ClerkProvider>
  );
};

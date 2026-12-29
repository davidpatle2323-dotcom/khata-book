"use client";

import type { ReactNode } from "react";
import { AppProvider, useApp } from "@/components/providers/AppProvider";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";

function DashboardShell({ children }: { children: ReactNode }) {
  const { toastMessage } = useApp();

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <AppHeader />
      <main className="mx-auto max-w-xl px-4 pt-3">{children}</main>
      <BottomNav />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <DashboardShell>{children}</DashboardShell>
    </AppProvider>
  );
}

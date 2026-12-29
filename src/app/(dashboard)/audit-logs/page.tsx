"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import type { AuditLogDto } from "@/types";

export default function AuditLogsPage() {
  const { activeBusiness } = useApp();
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const businessId = activeBusiness?.id;

  useEffect(() => {
    if (!businessId) return;
    setLoading(true);
    fetch(`/api/audit-logs?businessId=${encodeURIComponent(businessId)}&limit=50`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.success) setLogs(json.data);
      })
      .finally(() => setLoading(false));
  }, [businessId]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          href="/settings"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            Immutable Audit Trail
          </h1>
          <p className="text-[11px] text-slate-500">
            Every create, update, and soft-delete is permanently recorded.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          No audit events yet.
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div
              key={log.id}
              className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      log.action === "DELETE" || log.action === "ARCHIVE"
                        ? "bg-red-100 text-red-700"
                        : log.action === "CREATE"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-blue-100 text-blue-700"
                    }`}
                  >
                    {log.action}
                  </span>
                  <span className="font-semibold text-slate-800">{log.entityType}</span>
                </div>
                <span className="text-[10px] text-slate-500">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                By <span className="font-medium">{log.actorName}</span>
                {log.ipAddress ? ` • ${log.ipAddress}` : ""}
              </p>
              {log.newValue && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-[10px] text-slate-700">
                  {JSON.stringify(log.newValue, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

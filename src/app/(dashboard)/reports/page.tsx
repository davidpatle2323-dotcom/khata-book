"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { startOfMonth } from "date-fns";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { formatCurrency } from "@/lib/money";
import { formatShortDate, toLocalDateInput } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

interface ReportRow {
  id: string;
  transactionDate: string;
  partyName: string;
  type: "GAVE" | "GOT";
  amount: string;
  paymentMode: string;
  note: string | null;
}

export default function ReportsPage() {
  const { activeBusiness, dataVersion } = useApp();
  const { t } = useI18n();
  const [from, setFrom] = useState(toLocalDateInput(startOfMonth(new Date())));
  const [to, setTo] = useState(toLocalDateInput());
  const [paymentMode, setPaymentMode] = useState("");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [summary, setSummary] = useState({
    totalGave: "0.00",
    totalGot: "0.00",
    netBalance: "0.00",
    count: 0,
  });
  const [loading, setLoading] = useState(true);

  const businessId = activeBusiness?.id;
  const currency = activeBusiness?.currency ?? "INR";

  const buildQuery = useCallback(
    (format: "json" | "csv") => {
      const qs = new URLSearchParams({
        businessId: businessId ?? "",
        format,
        ...(from ? { from: new Date(`${from}T00:00:00`).toISOString() } : {}),
        ...(to ? { to: new Date(`${to}T23:59:59`).toISOString() } : {}),
        ...(paymentMode ? { paymentMode } : {}),
      });
      return `/api/reports/export?${qs.toString()}`;
    },
    [businessId, from, to, paymentMode]
  );

  const loadReport = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const res = await fetch(buildQuery("json"), { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setSummary(json.data.summary);
        setRows(json.data.rows);
      }
    } finally {
      setLoading(false);
    }
  }, [businessId, buildQuery]);

  useEffect(() => {
    loadReport();
  }, [loadReport, dataVersion]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">{t.reports.title}</h1>
        {businessId && (
          <a
            href={buildQuery("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Download className="h-3.5 w-3.5" />
            {t.reports.exportCsv}
          </a>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            {t.reports.from}
          </label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            {t.reports.to}
          </label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Mode
          </label>
          <select
            value={paymentMode}
            onChange={(e) => setPaymentMode(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
          >
            <option value="">All Modes</option>
            <option value="CASH">CASH</option>
            <option value="UPI">UPI</option>
            <option value="BANK">BANK</option>
            <option value="OTHER">OTHER</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-medium text-red-700">Gave</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-red-600">
                {formatCurrency(summary.totalGave, currency, { compact: true })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-medium text-emerald-700">Got</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-emerald-600">
                {formatCurrency(summary.totalGot, currency, { compact: true })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-medium text-slate-500">
                {t.reports.transactionsCount}
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                {summary.count}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">
                  No transactions in this date range.
                </p>
              ) : (
                rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {row.partyName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {formatShortDate(row.transactionDate)} • {row.paymentMode}
                        {row.note ? ` • ${row.note}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-bold tabular-nums ${
                        row.type === "GOT" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {row.type === "GOT" ? "+" : "-"}
                      {formatCurrency(row.amount, currency, { compact: true })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

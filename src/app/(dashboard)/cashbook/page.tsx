"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { formatCurrency } from "@/lib/money";
import { formatDateTime, toLocalDateInput } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import type { CashbookPayload } from "@/types";

export default function CashbookPage() {
  const { activeBusiness, dataVersion } = useApp();
  const { t } = useI18n();
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const [dateStr, setDateStr] = useState(toLocalDateInput());
  const [data, setData] = useState<CashbookPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const businessId = activeBusiness?.id;
  const currency = activeBusiness?.currency ?? "INR";

  const fetchCashbook = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        businessId,
        period,
        date: new Date(`${dateStr}T12:00:00`).toISOString(),
      });
      const res = await fetch(`/api/reports/cashbook?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) setData(json.data);
    } finally {
      setLoading(false);
    }
  }, [businessId, period, dateStr]);

  useEffect(() => {
    fetchCashbook();
  }, [fetchCashbook, dataVersion]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">{t.cashbook.title}</h1>
        <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
          {(["daily", "monthly"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                period === p
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {p === "daily" ? t.cashbook.daily : t.cashbook.monthly}
            </button>
          ))}
        </div>
      </div>

      <input
        type="date"
        value={dateStr}
        onChange={(e) => setDateStr(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
      />

      {loading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-2 divide-x divide-slate-100">
              <div className="pr-3">
                <p className="text-[11px] font-medium text-emerald-700">
                  {t.cashbook.cashIn}
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-600">
                  {formatCurrency(data.cashIn, currency)}
                </p>
              </div>
              <div className="pl-3">
                <p className="text-[11px] font-medium text-red-700">
                  {t.cashbook.cashOut}
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                  {formatCurrency(data.cashOut, currency)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
              <span className="font-medium text-slate-500">{t.cashbook.netCash}</span>
              <span className="font-bold tabular-nums text-slate-900">
                {formatCurrency(data.netCash, currency, { showSign: true })}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.byPaymentMode.map((m) => (
              <div
                key={m.paymentMode}
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-center"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {m.paymentMode}
                </p>
                <p className="mt-1 text-xs font-bold tabular-nums text-emerald-600">
                  +{formatCurrency(m.cashIn, currency, { compact: true })}
                </p>
                <p className="text-xs font-bold tabular-nums text-red-600">
                  -{formatCurrency(m.cashOut, currency, { compact: true })}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {data.entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No entries recorded for this period.
              </div>
            ) : (
              data.entries.map((entry) => (
                <Link
                  key={entry.id}
                  href={`/parties/${entry.partyId}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {entry.partyName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDateTime(entry.transactionDate)} • {entry.paymentMode}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      entry.type === "GOT" ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {entry.type === "GOT" ? "+" : "-"}
                    {formatCurrency(entry.amount, currency, { compact: true })}
                  </span>
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

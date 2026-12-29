"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Plus, Search, Users } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { formatCurrency } from "@/lib/money";
import { formatShortDate, getInitials } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import { PartyFormModal } from "@/components/parties/PartyFormModal";
import type { PartyListItem } from "@/types";

interface SummaryData {
  currency: string;
  totalYouWillGet: string;
  totalYouWillGive: string;
  netBalance: string;
  absoluteBalance: string;
  direction: "GET" | "GIVE" | "SETTLED";
  partyCount: number;
}

type FilterOption = "ALL" | "GET" | "GIVE" | "SETTLED";
type SortOption = "RECENT" | "HIGHEST" | "NAME_ASC";

export default function HomePartiesPage() {
  const { activeBusiness, isLoading: ctxLoading, dataVersion, bumpDataVersion, showToast } =
    useApp();
  const { t } = useI18n();

  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [parties, setParties] = useState<PartyListItem[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterOption>("ALL");
  const [sort, setSort] = useState<SortOption>("RECENT");
  const [loadingData, setLoadingData] = useState(true);
  const [showAddParty, setShowAddParty] = useState(false);

  const businessId = activeBusiness?.id;
  const currency = activeBusiness?.currency ?? "INR";

  const fetchData = useCallback(async () => {
    if (!businessId) return;
    setLoadingData(true);
    try {
      const qs = new URLSearchParams({
        businessId,
        filter,
        sort,
        limit: "100",
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const [sumRes, partyRes] = await Promise.all([
        fetch(`/api/reports/summary?businessId=${encodeURIComponent(businessId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/parties?${qs.toString()}`, { cache: "no-store" }),
      ]);
      const sumJson = await sumRes.json();
      const partyJson = await partyRes.json();
      if (sumJson.success) setSummary(sumJson.data);
      if (partyJson.success) setParties(partyJson.data);
    } finally {
      setLoadingData(false);
    }
  }, [businessId, filter, sort, search]);

  useEffect(() => {
    const timer = setTimeout(fetchData, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [fetchData, dataVersion, search]);

  if (ctxLoading) {
    return (
      <div className="space-y-3 pt-2">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sticky Summary Card */}
      <section className="sticky top-[52px] z-20 -mx-4 bg-slate-50/95 px-4 pb-2 pt-1 backdrop-blur-sm">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="grid grid-cols-2 divide-x divide-slate-100">
            <div className="pr-3">
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                <span>{t.summary.youWillGet}</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-emerald-600">
                {formatCurrency(summary?.totalYouWillGet ?? "0.00", currency)}
              </p>
            </div>
            <div className="pl-3">
              <div className="flex items-center gap-1 text-[11px] font-medium text-red-700">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>{t.summary.youWillGive}</span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                {formatCurrency(summary?.totalYouWillGive ?? "0.00", currency)}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            <span className="font-medium text-slate-500">{t.summary.netBalance}</span>
            <span
              className={`font-bold tabular-nums ${
                summary?.direction === "GET"
                  ? "text-emerald-700"
                  : summary?.direction === "GIVE"
                    ? "text-red-700"
                    : "text-slate-700"
              }`}
            >
              {formatCurrency(summary?.absoluteBalance ?? "0.00", currency)}{" "}
              {summary?.direction === "GET"
                ? `(${t.summary.youWillGet})`
                : summary?.direction === "GIVE"
                  ? `(${t.summary.youWillGive})`
                  : `(${t.summary.settled})`}
            </span>
          </div>
        </div>
      </section>

      {/* Search & Filter/Sort */}
      <section className="space-y-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.parties.searchPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <select
            aria-label="Sort parties"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-600"
          >
            <option value="RECENT">{t.parties.sortRecent}</option>
            <option value="HIGHEST">{t.parties.sortHighest}</option>
            <option value="NAME_ASC">{t.parties.sortName}</option>
          </select>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: "ALL", label: t.parties.all },
              { id: "GET", label: t.parties.get },
              { id: "GIVE", label: t.parties.give },
              { id: "SETTLED", label: t.parties.settled },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                filter === chip.id
                  ? "border-blue-700 bg-blue-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {/* Party List */}
      <section className="space-y-2">
        {loadingData ? (
          <>
            <Skeleton className="h-[72px] w-full rounded-xl" />
            <Skeleton className="h-[72px] w-full rounded-xl" />
            <Skeleton className="h-[72px] w-full rounded-xl" />
          </>
        ) : parties.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t.parties.emptyTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{t.parties.emptyBody}</p>
            <button
              type="button"
              onClick={() => setShowAddParty(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              {t.parties.addParty}
            </button>
          </div>
        ) : (
          parties.map((party) => {
            const isGet = party.direction === "GET";
            const isGive = party.direction === "GIVE";
            return (
              <Link
                key={party.id}
                href={`/parties/${party.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm transition hover:border-blue-300 active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      party.type === "SUPPLIER"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {getInitials(party.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {party.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {party.phone || party.type}
                      {party.lastTransactionAt
                        ? ` • ${formatShortDate(party.lastTransactionAt)}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p
                    className={`text-sm font-bold tabular-nums ${
                      isGet
                        ? "text-emerald-600"
                        : isGive
                          ? "text-red-600"
                          : "text-slate-500"
                    }`}
                  >
                    {formatCurrency(party.absoluteBalance, currency, {
                      compact: true,
                    })}
                  </p>
                  <p className="text-[10px] font-medium text-slate-500">
                    {isGet
                      ? t.summary.youWillGet
                      : isGive
                        ? t.summary.youWillGive
                        : t.summary.settled}
                  </p>
                </div>
              </Link>
            );
          })
        )}
      </section>

      {/* Floating Action Button */}
      {businessId && (
        <>
          <button
            type="button"
            onClick={() => setShowAddParty(true)}
            className="fixed bottom-20 right-4 z-30 inline-flex items-center gap-1.5 rounded-full bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-800 active:scale-95 sm:right-[max(1rem,calc(50%-17rem))]"
          >
            <Plus className="h-4 w-4" />
            <span>{t.parties.addParty}</span>
          </button>

          <PartyFormModal
            open={showAddParty}
            onClose={() => setShowAddParty(false)}
            businessId={businessId}
            onSaved={() => {
              showToast("Party added");
              bumpDataVersion();
            }}
          />
        </>
      )}
    </div>
  );
}

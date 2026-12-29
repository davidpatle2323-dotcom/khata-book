"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Edit3,
  FileDown,
  MessageCircle,
  Paperclip,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { formatCurrency } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";
import { buildWhatsAppReminderUrl } from "@/lib/whatsapp";
import { generatePartyStatementPdf } from "@/lib/pdf-statement";
import { Skeleton } from "@/components/ui/Skeleton";
import { GaveGotModal } from "@/components/transactions/GaveGotModal";
import { PartyFormModal } from "@/components/parties/PartyFormModal";
import type {
  PartyListItem,
  PartyStatementPayload,
  TransactionDto,
  TransactionType,
} from "@/types";

export default function PartyDetailPage() {
  const params = useParams<{ partyId: string }>();
  const router = useRouter();
  const partyId = params.partyId;
  const { activeBusiness, dataVersion, bumpDataVersion, showToast } = useApp();
  const { language, t } = useI18n();

  const [statement, setStatement] = useState<PartyStatementPayload | null>(null);
  const [partyMeta, setPartyMeta] = useState<PartyListItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<TransactionType>("GAVE");
  const [editingTx, setEditingTx] = useState<TransactionDto | null>(null);
  const [showEditParty, setShowEditParty] = useState(false);

  const businessId = activeBusiness?.id;
  const currency = activeBusiness?.currency ?? "INR";

  const loadParty = useCallback(async () => {
    if (!businessId || !partyId) return;
    setLoading(true);
    try {
      const [stmtRes, partyRes] = await Promise.all([
        fetch(
          `/api/parties/${partyId}/statement?businessId=${encodeURIComponent(businessId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/parties/${partyId}?businessId=${encodeURIComponent(businessId)}`,
          { cache: "no-store" }
        ),
      ]);
      const stmtJson = await stmtRes.json();
      const partyJson = await partyRes.json();
      if (stmtJson.success) setStatement(stmtJson.data);
      if (partyJson.success) setPartyMeta(partyJson.data);
    } finally {
      setLoading(false);
    }
  }, [businessId, partyId]);

  useEffect(() => {
    loadParty();
  }, [loadParty, dataVersion]);

  const handleArchiveParty = async () => {
    if (!businessId || !partyMeta) return;
    if (!window.confirm(`Archive "${partyMeta.name}"? History stays preserved.`)) return;
    const res = await fetch(
      `/api/parties/${partyMeta.id}?businessId=${encodeURIComponent(businessId)}`,
      { method: "DELETE" }
    );
    const json = await res.json();
    if (json.success) {
      showToast("Party archived");
      bumpDataVersion();
      router.replace("/");
    }
  };

  if (loading && !statement) {
    return (
      <div className="space-y-3 pt-2">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (!statement || !businessId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm text-slate-600">Party not found.</p>
        <Link href="/" className="mt-3 inline-block text-sm font-semibold text-blue-700">
          Back to Parties
        </Link>
      </div>
    );
  }

  const { party, summary, rows, business } = statement;
  const isGet = summary.direction === "GET";
  const isGive = summary.direction === "GIVE";

  const whatsAppUrl =
    party.phone && isGet
      ? buildWhatsAppReminderUrl({
          partyName: party.name,
          partyPhone: party.phone,
          businessName: business.name,
          amountDue: summary.absoluteBalance,
          currency,
          upiId: business.upiId,
          language,
        })
      : null;

  const displayRows = [...rows].reverse();

  return (
    <div className="space-y-3 pb-24">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-slate-900">
              {party.name}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {party.phone || party.type}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEditParty(true)}
            title={t.parties.editParty}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleArchiveParty}
            title={t.parties.archiveParty}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-red-50 hover:text-red-600"
          >
            <Archive className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Balance card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {isGet
                ? t.summary.youWillGet
                : isGive
                  ? t.summary.youWillGive
                  : t.summary.settled}
            </p>
            <p
              className={`mt-0.5 text-2xl font-bold tabular-nums ${
                isGet
                  ? "text-emerald-600"
                  : isGive
                    ? "text-red-600"
                    : "text-slate-700"
              }`}
            >
              {formatCurrency(summary.absoluteBalance, currency)}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500 tabular-nums">
            <p>
              Gave:{" "}
              <span className="font-semibold text-red-600">
                {formatCurrency(summary.totalGave, currency, { compact: true })}
              </span>
            </p>
            <p className="mt-0.5">
              Got:{" "}
              <span className="font-semibold text-emerald-600">
                {formatCurrency(summary.totalGot, currency, { compact: true })}
              </span>
            </p>
          </div>
        </div>

        {/* Action chips: WhatsApp + PDF */}
        <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
          {whatsAppUrl ? (
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{t.tx.remindWhatsApp}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              title="Add customer phone number with pending balance to remind"
              className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-400"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{t.tx.remindWhatsApp}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => generatePartyStatementPdf(statement)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <FileDown className="h-4 w-4" />
            <span>{t.tx.downloadPdf}</span>
          </button>
        </div>
      </div>

      {/* Entries table */}
      <section className="space-y-2">
        {displayRows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <h2 className="text-sm font-semibold text-slate-800">{t.tx.noEntries}</h2>
            <p className="mt-1 text-xs text-slate-500">{t.tx.noEntriesBody}</p>
          </div>
        ) : (
          displayRows.map((row) => {
            const gave = row.type === "GAVE";
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setEditingTx(row);
                  setModalType(row.type);
                  setModalOpen(true);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left shadow-sm transition hover:border-blue-300"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-800">
                      {formatDateTime(row.transactionDate)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {row.paymentMode}
                    </span>
                  </div>
                  {(row.note || row.billNumber || row.receiptUrl) && (
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                      {row.billNumber && <span className="font-medium">#{row.billNumber}</span>}
                      {row.note && <span className="truncate">{row.note}</span>}
                      {row.receiptUrl && <Paperclip className="h-3 w-3 shrink-0 text-blue-600" />}
                    </p>
                  )}
                  <p className="mt-0.5 text-[10px] font-medium text-slate-400 tabular-nums">
                    {t.tx.runningBalance}{" "}
                    {formatCurrency(row.runningBalance, currency, { compact: true })}{" "}
                    {row.runningDirection === "GET"
                      ? "Dr"
                      : row.runningDirection === "GIVE"
                        ? "Cr"
                        : ""}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`inline-block rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums ${
                      gave
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {gave ? "-" : "+"}
                    {formatCurrency(row.amount, currency, { compact: true })}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </section>

      {/* Fixed Bottom Action Bar: You Gave / You Got */}
      <div className="fixed bottom-[64px] left-0 right-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-sm">
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalType("GAVE");
              setModalOpen(true);
            }}
            className="rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 active:scale-[0.98]"
          >
            {t.tx.youGave}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalType("GOT");
              setModalOpen(true);
            }}
            className="rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
          >
            {t.tx.youGot}
          </button>
        </div>
      </div>

      <GaveGotModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        businessId={businessId}
        partyId={party.id}
        partyName={party.name}
        defaultType={modalType}
        editingTransaction={editingTx}
        onSuccess={(queued) => {
          showToast(queued ? "Saved offline — will sync automatically" : "Entry saved");
          bumpDataVersion();
        }}
      />

      {partyMeta && (
        <PartyFormModal
          open={showEditParty}
          onClose={() => setShowEditParty(false)}
          businessId={businessId}
          initialParty={partyMeta}
          onSaved={() => {
            showToast("Party updated");
            bumpDataVersion();
          }}
        />
      )}
    </div>
  );
}

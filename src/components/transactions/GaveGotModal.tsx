"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Paperclip, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { enqueueTransaction } from "@/lib/offline-queue";
import { toLocalDateTimeInput } from "@/lib/utils";
import type { PaymentMode, TransactionDto, TransactionType } from "@/types";

interface GaveGotModalProps {
  open: boolean;
  onClose: () => void;
  businessId: string;
  partyId: string;
  partyName: string;
  defaultType: TransactionType;
  editingTransaction?: TransactionDto | null;
  onSuccess: (queuedOffline?: boolean) => void;
}

const MODES: PaymentMode[] = ["CASH", "UPI", "BANK", "OTHER"];

export function GaveGotModal({
  open,
  onClose,
  businessId,
  partyId,
  partyName,
  defaultType,
  editingTransaction,
  onSuccess,
}: GaveGotModalProps) {
  const { t } = useI18n();
  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [note, setNote] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [dateValue, setDateValue] = useState(toLocalDateTimeInput());
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(editingTransaction.amount);
      setPaymentMode(editingTransaction.paymentMode);
      setNote(editingTransaction.note ?? "");
      setBillNumber(editingTransaction.billNumber ?? "");
      setReceiptUrl(editingTransaction.receiptUrl ?? null);
      setDateValue(toLocalDateTimeInput(new Date(editingTransaction.transactionDate)));
    } else {
      setType(defaultType);
      setAmount("");
      setPaymentMode("CASH");
      setNote("");
      setBillNumber("");
      setReceiptUrl(null);
      setDateValue(toLocalDateTimeInput());
    }
    setError(null);
  }, [open, defaultType, editingTransaction]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("businessId", businessId);
      formData.append("file", file);
      const res = await fetch("/api/uploads/receipt", { method: "POST", body: formData });
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Upload failed.");
        return;
      }
      setReceiptUrl(json.data.url);
    } catch {
      setError("Could not upload receipt image.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = amount.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned) || Number(cleaned) <= 0) {
      setError("Enter a valid positive amount with up to 2 decimal places.");
      return;
    }

    const isoDate = new Date(dateValue).toISOString();
    const payload = {
      businessId,
      partyId,
      type,
      amount: cleaned,
      paymentMode,
      note: note.trim() || null,
      billNumber: billNumber.trim() || null,
      receiptUrl,
      transactionDate: isoDate,
    };

    setSubmitting(true);
    try {
      if (!editingTransaction && typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueTransaction(payload);
        onSuccess(true);
        onClose();
        return;
      }

      const url = editingTransaction
        ? `/api/transactions/${editingTransaction.id}`
        : "/api/transactions";
      const method = editingTransaction ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingTransaction
            ? {
                businessId,
                type,
                amount: cleaned,
                paymentMode,
                note: payload.note,
                billNumber: payload.billNumber,
                receiptUrl,
                transactionDate: isoDate,
              }
            : payload
        ),
      });

      const json = await res.json();
      if (!json.success) {
        const firstFieldErr = json.error?.fields
          ? Object.values(json.error.fields)[0]
          : null;
        setError((firstFieldErr as string) || json.error?.message || "Failed to save.");
        return;
      }

      onSuccess(false);
      onClose();
    } catch {
      if (!editingTransaction) {
        await enqueueTransaction(payload);
        onSuccess(true);
        onClose();
        return;
      }
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction) return;
    if (!window.confirm(t.tx.deletedConfirm)) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/transactions/${editingTransaction.id}?businessId=${encodeURIComponent(businessId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Delete failed.");
        return;
      }
      onSuccess(false);
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const isGave = type === "GAVE";

  return (
    <Modal
      open={open}
      onClose={onClose}
      accent={isGave ? "udhar" : "jama"}
      title={`${isGave ? t.tx.youGave : t.tx.youGot} • ${partyName}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setType("GAVE")}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              isGave
                ? "border-red-600 bg-red-50 text-red-700"
                : "border-slate-200 text-slate-600"
            }`}
          >
            {t.tx.youGave}
          </button>
          <button
            type="button"
            onClick={() => setType("GOT")}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              !isGave
                ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                : "border-slate-200 text-slate-600"
            }`}
          >
            {t.tx.youGot}
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.tx.amount} *
          </label>
          <input
            type="text"
            inputMode="decimal"
            required
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className={`w-full rounded-xl border-2 px-4 py-3 text-2xl font-bold tabular-nums outline-none transition ${
              isGave
                ? "border-red-200 text-red-700 focus:border-red-500"
                : "border-emerald-200 text-emerald-700 focus:border-emerald-500"
            }`}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.tx.paymentMode}
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMode(mode)}
                className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                  paymentMode === mode
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.tx.date}
            </label>
            <input
              type="datetime-local"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.tx.billNumber}
            </label>
            <input
              type="text"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              placeholder="INV-104"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.tx.note}
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Groceries, advance, settlement..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {t.tx.receipt}
          </label>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Paperclip className="h-3.5 w-3.5" />
              <span>{uploading ? "Uploading..." : receiptUrl ? "Change Bill" : "Attach Bill (max 2MB)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {receiptUrl && (
              <a
                href={receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-blue-700 underline"
              >
                Preview
              </a>
            )}
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          {editingTransaction && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              title={t.tx.delete}
              className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700 transition hover:bg-red-100"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || uploading}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-white transition disabled:opacity-60 ${
              isGave
                ? "bg-red-600 hover:bg-red-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {submitting
              ? t.common.loading
              : editingTransaction
                ? t.tx.update
                : t.tx.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}

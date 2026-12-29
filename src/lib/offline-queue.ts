"use client";

export interface QueuedTransactionPayload {
  localId: string;
  businessId: string;
  partyId: string;
  type: "GAVE" | "GOT";
  amount: string;
  paymentMode: "CASH" | "UPI" | "BANK" | "OTHER";
  note: string | null;
  billNumber: string | null;
  receiptUrl: string | null;
  transactionDate: string;
  queuedAt: string;
}

const DB_NAME = "khata-book-offline";
const STORE_NAME = "pending-transactions";
const DB_VERSION = 1;

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "localId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueTransaction(
  payload: Omit<QueuedTransactionPayload, "localId" | "queuedAt">
): Promise<QueuedTransactionPayload> {
  const item: QueuedTransactionPayload = {
    ...payload,
    localId: crypto.randomUUID(),
    queuedAt: new Date().toISOString(),
  };

  if (typeof indexedDB === "undefined") return item;

  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return item;
}

export async function getQueuedTransactions(): Promise<QueuedTransactionPayload[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openQueueDb();
  const items = await new Promise<QueuedTransactionPayload[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as QueuedTransactionPayload[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

export async function removeQueuedTransaction(localId: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(localId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function flushQueuedTransactions(): Promise<{
  synced: number;
  remaining: number;
}> {
  const queue = await getQueuedTransactions();
  let synced = 0;

  for (const item of queue) {
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: item.businessId,
          partyId: item.partyId,
          type: item.type,
          amount: item.amount,
          paymentMode: item.paymentMode,
          note: item.note,
          billNumber: item.billNumber,
          receiptUrl: item.receiptUrl,
          transactionDate: item.transactionDate,
        }),
      });
      if (res.ok || res.status === 400) {
        await removeQueuedTransaction(item.localId);
        if (res.ok) synced += 1;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const remaining = (await getQueuedTransactions()).length;
  return { synced, remaining };
}

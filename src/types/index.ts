import type { BalanceDirection } from "@/lib/money";

export type AppLanguage = "EN" | "HI";
export type PartyType = "CUSTOMER" | "SUPPLIER";
export type TransactionType = "GAVE" | "GOT";
export type PaymentMode = "CASH" | "UPI" | "BANK" | "OTHER";
export type MemberRole = "OWNER" | "MANAGER" | "VIEWER";

export interface UserDto {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: "OWNER" | "STAFF";
  preferredLanguage: AppLanguage;
}

export interface BusinessDto {
  id: string;
  name: string;
  phone: string;
  gstin: string | null;
  upiId: string | null;
  currency: string;
  address: string | null;
  role: MemberRole;
  isOwner: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface BusinessMemberDto {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: MemberRole;
  isActive: boolean;
  createdAt: string;
}

export interface BalanceSummary {
  totalGave: string;
  totalGot: string;
  netBalance: string;
  absoluteBalance: string;
  direction: BalanceDirection;
}

export interface PartyListItem extends BalanceSummary {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  type: PartyType;
  notes: string | null;
  isArchived: boolean;
  lastTransactionAt: string | null;
  transactionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionDto {
  id: string;
  businessId: string;
  partyId: string;
  partyName?: string;
  partyType?: PartyType;
  type: TransactionType;
  amount: string;
  paymentMode: PaymentMode;
  note: string | null;
  billNumber: string | null;
  receiptUrl: string | null;
  transactionDate: string;
  isDeleted: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatementRowDto extends TransactionDto {
  runningBalance: string;
  runningDirection: BalanceDirection;
}

export interface PartyStatementPayload {
  business: {
    id: string;
    name: string;
    phone: string;
    gstin: string | null;
    upiId: string | null;
    currency: string;
    address: string | null;
  };
  party: {
    id: string;
    name: string;
    phone: string | null;
    type: PartyType;
    notes: string | null;
  };
  dateRange: {
    from: string | null;
    to: string | null;
  };
  summary: BalanceSummary;
  rows: StatementRowDto[];
}

export interface CashbookModeBreakdown {
  paymentMode: PaymentMode;
  cashIn: string;
  cashOut: string;
  net: string;
}

export interface CashbookPayload {
  period: "daily" | "monthly";
  from: string;
  to: string;
  cashIn: string;
  cashOut: string;
  netCash: string;
  transactionCount: number;
  byPaymentMode: CashbookModeBreakdown[];
  entries: TransactionDto[];
}

export interface AuditLogDto {
  id: string;
  businessId: string;
  entityType: "BUSINESS" | "BUSINESS_MEMBER" | "PARTY" | "TRANSACTION";
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "RESTORE" | "ARCHIVE";
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  ipAddress: string | null;
  performedBy: string;
  actorName: string;
  createdAt: string;
}

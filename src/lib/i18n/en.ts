export interface Dictionary {
  appName: string;
  tagline: string;
  nav: {
    parties: string;
    cashbook: string;
    reports: string;
    settings: string;
  };
  summary: {
    youWillGet: string;
    youWillGive: string;
    netBalance: string;
    settled: string;
  };
  parties: {
    title: string;
    addParty: string;
    searchPlaceholder: string;
    all: string;
    customers: string;
    suppliers: string;
    get: string;
    give: string;
    settled: string;
    sortRecent: string;
    sortHighest: string;
    sortName: string;
    emptyTitle: string;
    emptyBody: string;
    name: string;
    phone: string;
    type: string;
    notes: string;
    saveParty: string;
    archiveParty: string;
    editParty: string;
  };
  tx: {
    youGave: string;
    youGot: string;
    amount: string;
    date: string;
    note: string;
    billNumber: string;
    paymentMode: string;
    receipt: string;
    save: string;
    update: string;
    delete: string;
    deletedConfirm: string;
    noEntries: string;
    noEntriesBody: string;
    remindWhatsApp: string;
    downloadPdf: string;
    auditHistory: string;
    runningBalance: string;
  };
  cashbook: {
    title: string;
    daily: string;
    monthly: string;
    cashIn: string;
    cashOut: string;
    netCash: string;
  };
  reports: {
    title: string;
    from: string;
    to: string;
    apply: string;
    exportCsv: string;
    transactionsCount: string;
  };
  settings: {
    title: string;
    language: string;
    businesses: string;
    addBusiness: string;
    businessName: string;
    businessPhone: string;
    gstin: string;
    upiId: string;
    address: string;
    saveChanges: string;
    staff: string;
    auditLogs: string;
    logout: string;
  };
  common: {
    cancel: string;
    loading: string;
    offline: string;
    synced: string;
  };
}

export const en: Dictionary = {
  appName: "Khata Book",
  tagline: "Simple Udhar & Jama ledger for your shop",
  nav: {
    parties: "Parties",
    cashbook: "Cashbook",
    reports: "Reports",
    settings: "Settings",
  },
  summary: {
    youWillGet: "You'll Get",
    youWillGive: "You'll Give",
    netBalance: "Net Balance",
    settled: "Settled",
  },
  parties: {
    title: "Parties",
    addParty: "Add Party",
    searchPlaceholder: "Search by name or phone...",
    all: "All",
    customers: "Customers",
    suppliers: "Suppliers",
    get: "You'll Get",
    give: "You'll Give",
    settled: "Settled",
    sortRecent: "Most Recent",
    sortHighest: "Highest Amount",
    sortName: "Name (A-Z)",
    emptyTitle: "No parties yet",
    emptyBody: "Add your first customer or supplier to start tracking udhar and jama.",
    name: "Party Name",
    phone: "Phone Number",
    type: "Party Type",
    notes: "Notes (Optional)",
    saveParty: "Save Party",
    archiveParty: "Archive Party",
    editParty: "Edit Party",
  },
  tx: {
    youGave: "You Gave ₹",
    youGot: "You Got ₹",
    amount: "Amount (₹)",
    date: "Date & Time",
    note: "Note (Optional)",
    billNumber: "Bill Number (Optional)",
    paymentMode: "Payment Mode",
    receipt: "Receipt / Bill Photo (Optional)",
    save: "Save Entry",
    update: "Update Entry",
    delete: "Delete Entry",
    deletedConfirm: "Soft-delete this entry? It will stay in the audit trail.",
    noEntries: "No transactions yet",
    noEntriesBody: "Tap You Gave or You Got below to record your first entry.",
    remindWhatsApp: "Remind",
    downloadPdf: "PDF Statement",
    auditHistory: "Audit Log",
    runningBalance: "Bal.",
  },
  cashbook: {
    title: "Cashbook",
    daily: "Daily",
    monthly: "Monthly",
    cashIn: "Cash In (You Got)",
    cashOut: "Cash Out (You Gave)",
    netCash: "Net Cash Flow",
  },
  reports: {
    title: "Reports",
    from: "From",
    to: "To",
    apply: "Apply Filter",
    exportCsv: "Export CSV",
    transactionsCount: "Transactions",
  },
  settings: {
    title: "Settings",
    language: "Language",
    businesses: "Your Khatas (Businesses)",
    addBusiness: "Add New Khata",
    businessName: "Business Name",
    businessPhone: "Business Phone",
    gstin: "GSTIN (Optional)",
    upiId: "UPI ID (Optional)",
    address: "Address (Optional)",
    saveChanges: "Save Changes",
    staff: "Staff Members",
    auditLogs: "View Audit Trail",
    logout: "Log Out",
  },
  common: {
    cancel: "Cancel",
    loading: "Loading...",
    offline: "You are offline. New entries will sync when back online.",
    synced: "Offline entries synced!",
  },
};

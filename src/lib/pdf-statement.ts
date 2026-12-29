import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrency } from "./money";
import { formatShortDate } from "./utils";
import type { PartyStatementPayload } from "@/types";

function pdfMoney(amount: string, currency: string): string {
  // jsPDF built-in Helvetica lacks the ₹ glyph, so use "Rs." for crisp PDF rendering
  const formatted = formatCurrency(amount, currency, { absolute: true });
  return currency === "INR" ? formatted.replace("₹", "Rs. ") : formatted;
}

export function generatePartyStatementPdf(statement: PartyStatementPayload): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const { business, party, summary, rows, dateRange } = statement;
  const currency = business.currency || "INR";

  // Header band
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, 210, 32, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(business.name, 14, 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const subParts = [
    business.phone,
    business.gstin ? `GSTIN: ${business.gstin}` : null,
  ].filter(Boolean);
  doc.text(subParts.join("  |  "), 14, 21);
  if (business.address) {
    doc.text(business.address.slice(0, 95), 14, 27);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("ACCOUNT STATEMENT", 196, 14, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Generated: ${formatShortDate(new Date())}`, 196, 21, {
    align: "right",
  });

  // Party & Period info
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(party.name, 14, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    [party.type, party.phone || "No phone"].join("  |  "),
    14,
    50
  );

  const periodLabel =
    dateRange.from || dateRange.to
      ? `Period: ${dateRange.from ? formatShortDate(dateRange.from) : "Start"} to ${
          dateRange.to ? formatShortDate(dateRange.to) : "Today"
        }`
      : "Period: All Time";
  doc.text(periodLabel, 196, 44, { align: "right" });

  // Summary boxes
  const boxY = 56;
  const boxW = 58;
  const boxH = 18;

  // Total Gave
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, boxY, boxW, boxH, 2, 2, "F");
  doc.setTextColor(185, 28, 28);
  doc.setFontSize(8.5);
  doc.text("TOTAL YOU GAVE (DEBIT)", 18, boxY + 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(pdfMoney(summary.totalGave, currency), 18, boxY + 13);

  // Total Got
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(76, boxY, boxW, boxH, 2, 2, "F");
  doc.setTextColor(4, 120, 87);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("TOTAL YOU GOT (CREDIT)", 80, boxY + 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(pdfMoney(summary.totalGot, currency), 80, boxY + 13);

  // Net Balance
  const isGet = summary.direction === "GET";
  const isGive = summary.direction === "GIVE";
  doc.setFillColor(isGet ? 236 : isGive ? 254 : 241, isGet ? 253 : isGive ? 242 : 245, isGet ? 245 : isGive ? 242 : 249);
  doc.roundedRect(138, boxY, boxW, boxH, 2, 2, "F");
  doc.setTextColor(isGet ? 4 : isGive ? 185 : 51, isGet ? 120 : isGive ? 28 : 65, isGet ? 87 : isGive ? 28 : 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    isGet ? "NET (YOU'LL GET)" : isGive ? "NET (YOU'LL GIVE)" : "NET BALANCE",
    142,
    boxY + 6
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(pdfMoney(summary.absoluteBalance, currency), 142, boxY + 13);

  // Ledger table with running balance
  const tableBody = rows.map((row) => [
    formatShortDate(row.transactionDate),
    [row.note || "-", row.billNumber ? `(Bill #${row.billNumber})` : ""]
      .filter(Boolean)
      .join(" "),
    row.paymentMode,
    row.type === "GAVE" ? pdfMoney(row.amount, currency) : "-",
    row.type === "GOT" ? pdfMoney(row.amount, currency) : "-",
    `${pdfMoney(row.runningBalance, currency)} ${
      row.runningDirection === "GET"
        ? "Dr"
        : row.runningDirection === "GIVE"
          ? "Cr"
          : ""
    }`.trim(),
  ]);

  autoTable(doc, {
    startY: 82,
    head: [["Date", "Particulars", "Mode", "You Gave", "You Got", "Running Bal."]],
    body: tableBody,
    theme: "grid",
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: 255,
      fontSize: 8.5,
      fontStyle: "bold",
    },
    styles: {
      fontSize: 8.2,
      cellPadding: 3,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 56 },
      2: { cellWidth: 16, halign: "center" },
      3: { cellWidth: 27, halign: "right", textColor: [185, 28, 28] },
      4: { cellWidth: 27, halign: "right", textColor: [4, 120, 87] },
      5: { cellWidth: 32, halign: "right", fontStyle: "bold" },
    },
  });

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${business.name} • Digital Khata Statement${
        business.upiId ? ` • UPI: ${business.upiId}` : ""
      }`,
      14,
      288
    );
    doc.text(`Page ${i} of ${pageCount}`, 196, 288, { align: "right" });
  }

  const safeName = party.name.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
  doc.save(`${safeName}_khata_statement.pdf`);
}

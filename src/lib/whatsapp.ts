import { formatCurrency, serializeMoney } from "./money";
import { phoneToWhatsAppDigits } from "./sanitize";

export interface PaymentReminderInput {
  partyName: string;
  partyPhone: string;
  businessName: string;
  amountDue: string; // positive Decimal string
  currency?: string;
  upiId?: string | null;
  language?: "EN" | "HI";
}

export function buildUpiPaymentLink(params: {
  upiId: string;
  businessName: string;
  amount: string;
  currency?: string;
  note?: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.businessName.trim().slice(0, 60),
    am: serializeMoney(params.amount),
    cu: params.currency ?? "INR",
  });
  if (params.note) {
    query.set("tn", params.note.trim().slice(0, 80));
  }
  return `upi://pay?${query.toString()}`;
}

export function buildWhatsAppReminderUrl(input: PaymentReminderInput): string {
  const digits = phoneToWhatsAppDigits(input.partyPhone);
  const currency = input.currency ?? "INR";
  const formattedAmount = formatCurrency(input.amountDue, currency, {
    absolute: true,
  });

  const upiLink = input.upiId
    ? buildUpiPaymentLink({
        upiId: input.upiId,
        businessName: input.businessName,
        amount: input.amountDue,
        currency,
        note: `Khata Payment - ${input.partyName}`,
      })
    : null;

  const lines =
    input.language === "HI"
      ? [
          `Namaste ${input.partyName} ji,`,
          ``,
          `${input.businessName} ke paas aapka ${formattedAmount} baki (pending) hai.`,
          `Kripya samay par bhugtan karein.`,
          ...(upiLink ? [``, `UPI se pay karein:`, upiLink] : []),
          ``,
          `Dhanyavaad!`,
          `— ${input.businessName}`,
        ]
      : [
          `Hello ${input.partyName},`,
          ``,
          `This is a gentle reminder that ${formattedAmount} is pending with ${input.businessName}.`,
          `Please settle the balance at your convenience.`,
          ...(upiLink ? [``, `Pay via UPI:`, upiLink] : []),
          ``,
          `Thank you!`,
          `— ${input.businessName}`,
        ];

  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${digits}?text=${text}`;
}

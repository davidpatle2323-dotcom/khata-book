import Decimal from "decimal.js";

export const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = string | Decimal | { toString(): string };
export type BalanceDirection = "GET" | "GIVE" | "SETTLED";

export const MAX_DECIMAL_14_2 = new MoneyDecimal("999999999999.99");

export function toMoney(value: MoneyInput | null | undefined): Decimal {
  if (value === null || value === undefined) return new MoneyDecimal(0);
  if (value instanceof Decimal) return new MoneyDecimal(value.toString());
  return new MoneyDecimal(value.toString());
}

export function addMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toMoney(a).plus(toMoney(b));
}

export function subMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toMoney(a).minus(toMoney(b));
}

export function serializeMoney(value: MoneyInput | null | undefined): string {
  return toMoney(value).toDecimalPlaces(2).toFixed(2);
}

export function getBalanceDirection(netBalance: MoneyInput): BalanceDirection {
  const dec = toMoney(netBalance);
  if (dec.gt(0)) return "GET";
  if (dec.lt(0)) return "GIVE";
  return "SETTLED";
}

export function computeNetBalance(
  totalGave: MoneyInput,
  totalGot: MoneyInput
): {
  totalGave: string;
  totalGot: string;
  netBalance: string;
  absoluteBalance: string;
  direction: BalanceDirection;
} {
  const gave = toMoney(totalGave);
  const got = toMoney(totalGot);
  const net = gave.minus(got);

  return {
    totalGave: serializeMoney(gave),
    totalGot: serializeMoney(got),
    netBalance: serializeMoney(net),
    absoluteBalance: serializeMoney(net.abs()),
    direction: getBalanceDirection(net),
  };
}

export function formatCurrency(
  value: MoneyInput,
  currency = "INR",
  options: { showSign?: boolean; absolute?: boolean; compact?: boolean } = {}
): string {
  let dec = toMoney(value).toDecimalPlaces(2);
  const isNegative = dec.lt(0);
  if (options.absolute || isNegative) {
    dec = dec.abs();
  }

  const [intPart, fracPart = "00"] = dec.toFixed(2).split(".");
  const groupedInt =
    currency === "INR"
      ? groupIndianDigits(intPart)
      : groupStandardDigits(intPart);

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const sign =
    options.absolute || dec.eq(0)
      ? ""
      : isNegative
        ? "-"
        : options.showSign
          ? "+"
          : "";

  const decimals = options.compact && fracPart === "00" ? "" : `.${fracPart}`;
  return `${sign}${symbol}${groupedInt}${decimals}`;
}

function groupIndianDigits(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${lastThree}`;
}

function groupStandardDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

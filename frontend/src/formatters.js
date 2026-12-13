export function formatDateTime(value, options = {}) {
  if (!value) return "Date to be announced";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...options,
  }).format(new Date(value));
}

const fallbackCurrencies = [
  "AED",
  "AUD",
  "CAD",
  "CHF",
  "EUR",
  "GBP",
  "INR",
  "JPY",
  "NZD",
  "USD",
];

export const currencyCodes =
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("currency")
    : fallbackCurrencies;

export function formatCurrency(value, currency = "USD", locale) {
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new RangeError("Currency must be an ISO 4217 currency code.");
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(value);
}

const ISO_4217_CURRENCIES = new Set(
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("currency")
    : ["AED", "AUD", "CAD", "CHF", "EUR", "GBP", "INR", "JPY", "NZD", "USD"],
);

function isIso4217CurrencyCode(value) {
  return (
    typeof value === "string" &&
    /^[A-Z]{3}$/.test(value) &&
    ISO_4217_CURRENCIES.has(value)
  );
}

module.exports = { isIso4217CurrencyCode };

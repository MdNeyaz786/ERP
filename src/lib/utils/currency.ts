/**
 * Utility for Indian Currency Formatting.
 * Formats numbers into the Indian Numbering System with commas (e.g. 2,30,400.00)
 * and strictly ensures 2 decimal places (.00) are compulsory.
 *
 * Example:
 *  formatIndianCurrency(230400) => "₹2,30,400.00"
 *  formatIndianCurrency(1425)   => "₹1,425.00"
 *  formatIndianCurrency(0)      => "₹0.00"
 */

export function formatIndianCurrency(
  amount: number | string | null | undefined,
  includeSymbol: boolean = true
): string {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return includeSymbol ? `₹${formatted}` : formatted;
}

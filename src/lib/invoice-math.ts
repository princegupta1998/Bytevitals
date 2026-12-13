import { round2 } from "@/lib/utils";

/**
 * Invoice totals — shared by the editor (live preview) and the server
 * (what actually gets saved), so the two can never disagree.
 *   subtotal = Σ qty × rate      (each line rounded to paise/cents)
 *   tax      = (subtotal − discount) × rate%
 *   total    = subtotal − discount + tax
 */
export type InvoiceLineInput = { quantity: number; unit_price: number };

export function lineAmount(quantity: number, unitPrice: number): number {
  return round2(quantity * unitPrice);
}

export function invoiceTotals(lines: InvoiceLineInput[], discount: number, taxRate: number) {
  const subtotal = round2(lines.reduce((a, l) => a + lineAmount(l.quantity, l.unit_price), 0));
  const safeDiscount = Math.min(Math.max(0, discount), subtotal);
  const taxable = round2(subtotal - safeDiscount);
  const taxAmount = round2((taxable * taxRate) / 100);
  return { subtotal, discount: safeDiscount, taxable, taxAmount, total: round2(taxable + taxAmount) };
}

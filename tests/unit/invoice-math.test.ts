import { describe, expect, it } from "vitest";
import { invoiceTotals, lineAmount } from "@/lib/invoice-math";

describe("invoice totals", () => {
  it("18% GST on a simple invoice", () => {
    expect(invoiceTotals([{ quantity: 1, unit_price: 45000 }], 0, 18)).toEqual({ subtotal: 45000, discount: 0, taxable: 45000, taxAmount: 8100, total: 53100 });
  });
  it("discount is applied before tax", () => {
    const t = invoiceTotals([{ quantity: 2, unit_price: 25000 }], 5000, 18);
    expect(t.taxable).toBe(45000);
    expect(t.taxAmount).toBe(8100);
    expect(t.total).toBe(53100);
  });
  it("per-unit pricing (120 AI product images at ₹350)", () => {
    expect(invoiceTotals([{ quantity: 120, unit_price: 350 }], 0, 18).total).toBe(49560);
  });
  it("rounds each line and the tax to 2 decimals", () => {
    expect(lineAmount(3, 33.333)).toBe(100);
    const t = invoiceTotals([{ quantity: 1, unit_price: 99.99 }], 0, 18);
    expect(t.taxAmount).toBe(18);
    expect(t.total).toBe(117.99);
  });
  it("zero tax", () => expect(invoiceTotals([{ quantity: 1, unit_price: 1000 }], 0, 0).total).toBe(1000));
  it("discount can never push the total below zero", () => {
    expect(invoiceTotals([{ quantity: 1, unit_price: 1000 }], 5000, 18).total).toBe(0);
  });
  it("multiple lines", () => {
    const t = invoiceTotals(
      [
        { quantity: 1, unit_price: 35000 },
        { quantity: 25, unit_price: 600 },
        { quantity: 3, unit_price: 2500 },
      ],
      0,
      18,
    );
    expect(t.subtotal).toBe(57500);
    expect(t.total).toBe(67850);
  });
});

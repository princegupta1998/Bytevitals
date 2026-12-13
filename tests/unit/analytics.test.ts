import { describe, expect, it } from "vitest";
import { fyStart, monthsInRange, previousPeriod, resolvePeriod, seriesFromSummary } from "@/lib/analytics";
import { brandInitials } from "@/lib/brand";

const TODAY = "2026-12-13";

describe("financial year (India starts in April)", () => {
  it("December → FY started 1 April same year", () => expect(fyStart("2026-12-13", 4)).toBe("2026-04-01"));
  it("February → FY started 1 April previous year", () => expect(fyStart("2027-02-01", 4)).toBe("2026-04-01"));
  it("calendar-year FY", () => expect(fyStart("2026-12-13", 1)).toBe("2026-01-01"));
});

describe("report periods", () => {
  it.each([
    ["this_month", "2026-12-01", TODAY],
    ["last_month", "2026-11-01", "2026-11-30"],
    ["this_quarter", "2026-10-01", TODAY],
    ["this_fy", "2026-04-01", TODAY],
    ["last_fy", "2025-04-01", "2026-03-31"],
    ["last_12", "2026-01-01", TODAY],
  ])("%s → %s … %s", (key, from, to) => {
    const p = resolvePeriod(key, 4, undefined, TODAY);
    expect([p.from, p.to]).toEqual([from, to]);
  });
  it("custom range is validated", () => {
    expect(resolvePeriod("custom", 4, { from: "2026-05-01", to: "2026-05-31" }, TODAY).from).toBe("2026-05-01");
    expect(resolvePeriod("custom", 4, { from: "2026-06-01", to: "2026-05-01" }, TODAY).key).toBe("this_month");
    expect(resolvePeriod("custom", 4, { from: "nope", to: "2026-05-01" }, TODAY).key).toBe("this_month");
  });
  it("unknown key falls back to this month", () => expect(resolvePeriod("bogus", 4, undefined, TODAY).key).toBe("this_month"));
  it("previous period has the same length", () => {
    expect(previousPeriod("2026-12-01", "2026-12-13")).toEqual({ from: "2026-11-18", to: "2026-11-30" });
  });
  it("months in range", () => expect(monthsInRange("2026-11-15", "2027-01-02")).toEqual(["2026-11", "2026-12", "2027-01"]));
});

describe("chart series", () => {
  it("computes profit and keeps empty months", () => {
    const s = seriesFromSummary({
      revenue: 0,
      expenses: 0,
      recurring: 0,
      monthly: [
        { month: "2026-11", revenue: 500000.4, expenses: 300000 },
        { month: "2026-12", revenue: 0, expenses: 20000 },
      ],
      bySource: new Map(),
      byClient: new Map(),
      byProduct: new Map(),
      byCategory: new Map(),
    });
    expect(s.map((x) => x.profit)).toEqual([200000, -20000]);
    expect(s[0].label).toBe("Nov");
  });
});

describe("brand initials", () => {
  it.each([
    ["ByteVitals", "BV"],
    ["Pixel Pine Studio", "PP"],
    ["acme", "AC"],
  ])("%s → %s", (n, i) => expect(brandInitials(n)).toBe(i));
});

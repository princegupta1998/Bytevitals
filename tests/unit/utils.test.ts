import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  formatMinutes,
  initials,
  lastMonths,
  likePattern,
  money,
  moneyCompact,
  monthEnd,
  normalizeUrl,
  orLike,
  parseDuration,
  pctChange,
} from "@/lib/utils";

describe("parseDuration — every format the Log time box accepts", () => {
  it.each([
    ["90", 90],
    ["90m", 90],
    ["90 min", 90],
    ["2h", 120],
    ["1.5h", 90],
    ["1h 30m", 90],
    ["1h30m", 90],
    ["1:30", 90],
    ["0:45", 45],
    ["  2 hours ", 120],
  ])("%s → %d minutes", (input, expected) => expect(parseDuration(input)).toBe(expected));

  it.each(["", "abc", "1:2:3", "h", "-5"])("rejects %j", (input) => expect(parseDuration(input)).toBeNull());
});

describe("formatMinutes", () => {
  it.each([
    [0, "0h"],
    [45, "45m"],
    [60, "1h"],
    [90, "1h 30m"],
    [600, "10h"],
  ])("%d → %s", (m, s) => expect(formatMinutes(m)).toBe(s));
});

describe("money formatting", () => {
  it("formats INR with Indian grouping and no decimals by default", () => {
    expect(money(1234567, "INR")).toBe("₹12,34,567");
  });
  it("shows paise when asked", () => expect(money(1180.5, "INR", { decimals: true })).toBe("₹1,180.50"));
  it("treats null as zero", () => expect(money(null)).toBe("₹0"));
  it("formats USD with western grouping", () => expect(money(1234567, "USD")).toBe("$1,234,567"));
  it.each([
    [999, "₹999"],
    [45_000, "₹45K"],
    [450_000, "₹4.5L"],
    [12_500_000, "₹1.25Cr"],
    [-250_000, "-₹2.5L"],
  ])("compact INR %d → %s", (n, s) => expect(moneyCompact(n, "INR")).toBe(s));
  it("compact USD uses K/M", () => expect(moneyCompact(2_500_000, "USD")).toBe("$2.5M"));
});

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("adds months and clamps the day (31 Jan + 1 → 28 Feb)", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });
  it("month end", () => {
    expect(monthEnd("2026-02-10")).toBe("2026-02-28");
    expect(monthEnd("2026-12-01")).toBe("2026-12-31");
  });
  it("last N months ends with the given month", () => {
    expect(lastMonths(3, "2026-02-15")).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(lastMonths(12, "2026-12-13")).toHaveLength(12);
  });
  it("days between", () => expect(daysBetween("2026-12-01", "2026-12-16")).toBe(15));
});

describe("search escaping (no broken filters from what people type)", () => {
  it("escapes LIKE wildcards", () => expect(likePattern("50%_off")).toBe("%50\\%\\_off%"));
  it("quotes values for .or() filters so commas and brackets are safe", () => {
    expect(orLike("Shah, Mehta (Pvt)")).toBe('"%Shah, Mehta (Pvt)%"');
    expect(orLike('say "hi"')).toBe('"%say \\"hi\\"%"');
  });
});

describe("misc", () => {
  it("pctChange", () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(10, 0)).toBeNull();
  });
  it("normalizeUrl", () => {
    expect(normalizeUrl("example.com")).toBe("https://example.com");
    expect(normalizeUrl("http://x.io")).toBe("http://x.io");
    expect(normalizeUrl("  ")).toBeNull();
  });
  it("initials", () => {
    expect(initials("Prince Gupta")).toBe("PG");
    expect(initials("")).toBe("?");
  });
});

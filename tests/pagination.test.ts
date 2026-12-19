import { describe, expect, it } from "vitest";
import { buildQuery, pageRange, PAGE_SIZE, parseChoice, parsePage, totalPages } from "../src/lib/pagination";
import { formatTimestamp } from "../src/app/(app)/format";

describe("parsePage", () => {
  it("parses valid pages", () => {
    expect(parsePage("1")).toBe(1);
    expect(parsePage("7")).toBe(7);
    expect(parsePage(["3", "4"])).toBe(3);
  });
  it("falls back to 1 for junk", () => {
    for (const bad of [undefined, "", "0", "-2", "1.5", "abc", "2abc", "99999999999999999999"]) expect(parsePage(bad)).toBe(1);
  });
});

describe("pageRange / totalPages", () => {
  it("maps pages to inclusive ranges", () => {
    expect(PAGE_SIZE).toBe(20);
    expect(pageRange(1)).toEqual([0, 19]);
    expect(pageRange(3)).toEqual([40, 59]);
  });
  it("computes total pages, at least 1", () => {
    expect(totalPages(0)).toBe(1);
    expect(totalPages(20)).toBe(1);
    expect(totalPages(21)).toBe(2);
    expect(totalPages(100)).toBe(5);
  });
});

describe("parseChoice / buildQuery", () => {
  it("only accepts allowed values", () => {
    expect(parseChoice("online", ["online", "in_store"])).toBe("online");
    expect(parseChoice("evil", ["online", "in_store"])).toBe("");
    expect(parseChoice(undefined, ["online"])).toBe("");
  });
  it("omits empty values and page 1", () => {
    expect(buildQuery({ channel: "online", status: "", page: 1 })).toBe("?channel=online");
    expect(buildQuery({ page: 2 })).toBe("?page=2");
    expect(buildQuery({ page: 1 })).toBe("");
  });
});

describe("formatTimestamp", () => {
  it("renders Asia/Karachi (UTC+5)", () => {
    expect(formatTimestamp("2026-12-20T10:15:00+00:00")).toBe("2026-12-20 15:15");
    expect(formatTimestamp("2026-12-20T20:30:00Z")).toBe("2026-12-21 01:30");
  });
  it("handles null and garbage", () => {
    expect(formatTimestamp(null)).toBe("—");
    expect(formatTimestamp("nope")).toBe("—");
  });
});

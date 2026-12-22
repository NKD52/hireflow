import { describe, expect, it } from "vitest";
import {
  normalizeEmail,
  normalizeName,
  normalizePhone,
} from "@/lib/utils/normalize";

describe("normalize utilities", () => {
  describe("normalizeEmail", () => {
    it("trims whitespace and lowercases email addresses", () => {
      expect(normalizeEmail("  Jordan.Lee@Northstar.Example  ")).toBe(
        "jordan.lee@northstar.example"
      );
    });

    it("returns empty string for whitespace-only input", () => {
      expect(normalizeEmail("   ")).toBe("");
    });
  });

  describe("normalizePhone", () => {
    it("strips non-digit characters while preserving digits", () => {
      expect(normalizePhone("+1 (415) 555-0192")).toBe("14155550192");
      expect(normalizePhone("415.555.0192")).toBe("4155550192");
    });

    it("returns empty string when no digits exist", () => {
      expect(normalizePhone("ext. ---")).toBe("");
    });
  });

  describe("normalizeName", () => {
    it("trims, collapses internal whitespace, and lowercases", () => {
      expect(normalizeName("  Elena   Vance-Sterling  ")).toBe(
        "elena vance-sterling"
      );
    });

    it("handles tabs and newlines between name parts", () => {
      expect(normalizeName("Marcus\t\nChen")).toBe("marcus chen");
    });
  });
});

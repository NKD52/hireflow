import { describe, expect, it } from "vitest";
import { buildCsv, sanitizeCsvCell } from "@/lib/utils/csv";

describe("csv utilities", () => {
  describe("sanitizeCsvCell", () => {
    it("prefixes formula injection characters with a single quote", () => {
      expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
      expect(sanitizeCsvCell("+1234567890")).toBe("'+1234567890");
      expect(sanitizeCsvCell("-2+3")).toBe("'-2+3");
      expect(sanitizeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
      expect(sanitizeCsvCell("\tindented")).toBe("'\tindented");
      expect(sanitizeCsvCell("\rreturn")).toBe("\"'\\rreturn\"".replace("\\r", "\r"));
    });

    it("applies RFC-4180 quoting for commas, double quotes, and newlines", () => {
      expect(sanitizeCsvCell("Seattle, WA")).toBe('"Seattle, WA"');
      expect(sanitizeCsvCell('He said "hi"')).toBe('"He said ""hi"""');
      expect(sanitizeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    });

    it("handles formula prefix combined with RFC-4180 quoting", () => {
      expect(sanitizeCsvCell("=HYPERLINK(\"https://example.com\",\"Click\")")).toBe(
        '"\'=HYPERLINK(""https://example.com"",""Click"")"'
      );
    });

    it("serializes null and undefined as empty string", () => {
      expect(sanitizeCsvCell(null)).toBe("");
      expect(sanitizeCsvCell(undefined)).toBe("");
    });
  });

  describe("buildCsv", () => {
    it("builds a complete RFC-4180 CSV with CRLF line endings and sanitized cells", () => {
      const csv = buildCsv(
        ["Employee ID", "Full Name", "Notes"],
        [
          ["NS-1042", "Chen, Maya", "=SUM(A1:A5)"],
          ["NS-1043", "O'Brien, Liam", 'Approved "Fast Track"'],
        ]
      );

      expect(csv).toBe(
        [
          "Employee ID,Full Name,Notes",
          'NS-1042,"Chen, Maya",\'=SUM(A1:A5)',
          'NS-1043,"O\'Brien, Liam","Approved ""Fast Track"""',
        ].join("\r\n")
      );
    });
  });
});

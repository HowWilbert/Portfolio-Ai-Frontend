import { describe, expect, it } from "vitest";

import {
  DOCUMENT_TYPE_LABELS,
  formatBytes,
  hasAcceptedExtension,
  validateUploadFile,
} from "@/lib/documents";

const MB = 1024 * 1024;

describe("validateUploadFile", () => {
  it("accepts PDF and DOCX files within the limit", () => {
    expect(validateUploadFile({ name: "cv.pdf", size: MB }, 4 * MB)).toBeNull();
    expect(
      validateUploadFile({ name: "Report.DOCX", size: 4 * MB }, 4 * MB),
    ).toBeNull();
  });

  it("requires a non-empty file", () => {
    expect(validateUploadFile(null, 4 * MB)).toMatch(/Choose a PDF or DOCX/);
    expect(validateUploadFile({ name: "", size: 0 }, 4 * MB)).toMatch(/Choose/);
    expect(validateUploadFile({ name: "cv.pdf", size: 0 }, 4 * MB)).toMatch(
      /Choose/,
    );
  });

  it.each(["cv.doc", "cv.txt", "cv.pdf.exe", "cv"])("rejects %s", (name) => {
    expect(validateUploadFile({ name, size: 100 }, 4 * MB)).toMatch(
      /Only PDF \(\.pdf\) and Word \(\.docx\)/,
    );
  });

  it("explains the size limit and the alternatives", () => {
    const message = validateUploadFile(
      { name: "big.pdf", size: 5 * MB },
      4 * MB,
    );
    expect(message).toContain("5.0 MB");
    expect(message).toContain("4.0 MB");
    expect(message).toContain("ADMIN_MAX_UPLOAD_MB");
  });
});

describe("helpers", () => {
  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(180 * 1024)).toBe("180 KB");
    expect(formatBytes(3.45 * MB)).toBe("3.5 MB");
    expect(formatBytes(12 * MB)).toBe("12 MB");
  });

  it("checks extensions case-insensitively", () => {
    expect(hasAcceptedExtension("a.PDF")).toBe(true);
    expect(hasAcceptedExtension("a.docx ")).toBe(true);
    expect(hasAcceptedExtension("a.docm")).toBe(false);
  });

  it("labels every backend document type", () => {
    expect(Object.keys(DOCUMENT_TYPE_LABELS).sort()).toEqual(
      ["certificate", "other", "project_report", "resume", "transcript"].sort(),
    );
  });
});

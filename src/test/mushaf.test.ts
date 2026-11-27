import { beforeEach, describe, it, expect } from "vitest";
import { clampPage, initialReadingPage, saveReadingPage, surahForPage, JUZ_START_PAGES, mushafPageUrl } from "@/lib/mushaf";

describe("mushaf", () => {
  beforeEach(() => localStorage.clear());

  it("resumes the last reading page after reopening", () => {
    saveReadingPage(50);
    expect(initialReadingPage(null)).toBe(50);
    saveReadingPage(51);
    expect(initialReadingPage(null)).toBe(51);
  });

  it("keeps the manually saved bookmark separate from the last page", () => {
    localStorage.setItem("mushaf-bookmark", "22");
    saveReadingPage(50);
    expect(localStorage.getItem("mushaf-bookmark")).toBe("22");
    expect(initialReadingPage(null)).toBe(50);
  });

  it("opens explicit page links instead of the last page", () => {
    saveReadingPage(50);
    expect(initialReadingPage("2")).toBe(2);
  });

  it("resumes an existing bookmark when no last page has been saved", () => {
    localStorage.setItem("mushaf-bookmark", "22");
    expect(initialReadingPage(null)).toBe(22);
  });
  it("clamps pages to 1..604", () => {
    expect(clampPage(0)).toBe(1);
    expect(clampPage(700)).toBe(604);
  });
  it("page 1 maps to image 2 (cover is image 1)", () => {
    expect(mushafPageUrl(1)).toBe("https://www.mp3quran.net/mushaf2/2.jpg");
  });
  it("has 30 juz", () => expect(JUZ_START_PAGES).toHaveLength(30));
  it("finds surah for page", () => {
    const s = [{ id: 1, start_page: 1 }, { id: 2, start_page: 2 }, { id: 3, start_page: 50 }];
    expect(surahForPage(s, 49)?.id).toBe(2);
    expect(surahForPage(s, 50)?.id).toBe(3);
  });
});

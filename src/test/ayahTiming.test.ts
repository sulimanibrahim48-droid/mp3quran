import { describe, expect, it } from "vitest";
import { ayahHighlight, firstTimingOnPage, normalizeAudioFolder, timingAt, timingPage, type AyahTiming } from "@/lib/ayahTiming";

const rows: AyahTiming[] = [
  { ayah: 0, start_time: 0, end_time: 5587, page: null },
  { ayah: 1, start_time: 5587, end_time: 12658, page: "https://www.mp3quran.net/api/quran_pages_svg/002.svg" },
  { ayah: 2, start_time: 12658, end_time: 19150, page: "https://www.mp3quran.net/api/quran_pages_svg/003.svg" },
];

describe("precise mushaf audio synchronization", () => {
  it("moves the highlight to the currently heard ayah at its timing boundary", () => {
    const highlighted = rows.map((r, i) => ({ ...r, polygon: i === 1 ? "10,10 30,10 30,20" : "40,40 60,40 60,50" }));
    expect(ayahHighlight(highlighted, timingAt(highlighted, 12.657)?.ayah ?? null, 2)).toBe("10,10 30,10 30,20");
    expect(ayahHighlight(highlighted, timingAt(highlighted, 12.658)?.ayah ?? null, 3)).toBe("40,40 60,40 60,50");
  });
  it("never highlights another page or an introduction", () => {
    const highlighted = rows.map((r) => ({ ...r, polygon: "10,10 30,10 30,20" }));
    expect(ayahHighlight(highlighted, 1, 3)).toBeUndefined();
    expect(ayahHighlight(highlighted, 0, 2)).toBeUndefined();
    expect(ayahHighlight(rows, 1, 2)).toBeUndefined();
  });
  it("rejects invalid highlight coordinates", () => {
    expect(ayahHighlight([{ ...rows[1], polygon: "10,10 NaN,10 30,20" }], 1, 2)).toBeUndefined();
  });
  it("turns to the next ayah's page at its exact start, not before", () => {
    const before = timingAt(rows, 12.657);
    const after = timingAt(rows, 12.658);
    expect(before && timingPage(before)).toBe(2);
    expect(after?.ayah).toBe(2);
    expect(after && timingPage(after)).toBe(3);
  });
  it("seeks to the first ayah on a manually selected page", () => {
    expect(firstTimingOnPage(rows, 3)?.start_time).toBe(12658);
  });
  it("does not invent page timings for an introduction or missing data", () => {
    expect(timingPage(rows[0])).toBeUndefined();
    expect(timingAt([], 15)).toBeUndefined();
    expect(firstTimingOnPage(rows, 4)).toBeUndefined();
  });
  it("allows backwards seeking to restore the previous ayah's page", () => {
    const active = timingAt(rows, 6);
    expect(active?.ayah).toBe(1);
    expect(active && timingPage(active)).toBe(2);
  });
  it("matches only the same recording folder", () => {
    expect(normalizeAudioFolder("https://cdn.mp3quran.net/audio/reader/r1/")).toBe(normalizeAudioFolder("http://cdn.mp3quran.net/audio/reader/r1"));
    expect(normalizeAudioFolder("https://cdn.mp3quran.net/audio/reader/r1/")).not.toBe(normalizeAudioFolder("https://cdn.mp3quran.net/audio/reader/r2/"));
  });
});
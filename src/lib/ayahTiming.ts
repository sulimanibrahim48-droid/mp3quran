export interface TimingRead {
  id: number;
  name: string;
  rewaya: string;
  folder_url: string;
}

export interface AyahTiming {
  ayah: number;
  start_time: number;
  end_time: number;
  page: string | null;
  polygon?: string | null;
}

export const normalizeAudioFolder = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();

export function timingPage(timing: AyahTiming): number | undefined {
  const match = timing.page?.match(/\/(\d+)\.svg(?:\?.*)?$/);
  const page = match ? Number(match[1]) : 0;
  return page >= 1 && page <= 604 ? page : undefined;
}

export function timingAt(timings: AyahTiming[], seconds: number): AyahTiming | undefined {
  const ms = seconds * 1000;
  return timings.find((t) => t.start_time <= ms && ms < t.end_time);
}

export function firstTimingOnPage(timings: AyahTiming[], page: number): AyahTiming | undefined {
  return timings.find((t) => t.ayah > 0 && timingPage(t) === page);
}

/** Coordinates belong to the API's vector page, not the decorative JPG. */
export function ayahHighlight(timings: AyahTiming[], ayah: number | null, page: number): string | undefined {
  if (!ayah || ayah < 1) return undefined;
  const polygon = timings.find((t) => t.ayah === ayah && timingPage(t) === page)?.polygon?.trim();
  if (!polygon) return undefined;
  const points = polygon.split(/\s+/);
  if (points.length < 3 || !points.every((point) => {
    const pair = point.split(",");
    return pair.length === 2 && pair.every((n) => n.trim() !== "" && Number.isFinite(Number(n)) && Number(n) >= 0);
  })) return undefined;
  return polygon;
}
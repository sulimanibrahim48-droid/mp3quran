import { useEffect, useState } from "react";
import { mushafPageUrl } from "@/lib/mushaf";

interface Props {
  page: number;
  points?: string;
  onLoad: () => void;
}

interface AyahMarker { x: number; y: number }

// A small eight-petal seal frames the original numeral without covering it.
const markerOutline = Array.from({ length: 64 }, (_, i) => {
  const angle = i * Math.PI / 32;
  const radius = 8.2 + 0.8 * Math.cos(angle * 8);
  return `${Math.cos(angle) * radius},${Math.sin(angle) * radius}`;
}).join(" ");

/** Use the exact vector artwork that the timing polygons were measured against. */
export default function MushafAyahPage({ page, points, onLoad }: Props) {
  const url = `https://www.mp3quran.net/api/quran_pages_svg/${String(page).padStart(3, "0")}.svg`;
  const [vector, setVector] = useState<{ url: string; viewBox: string; markers: AyahMarker[] } | null>(null);
  const [failedUrl, setFailedUrl] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Page unavailable");
      const document = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
      const viewBox = document.documentElement.getAttribute("viewBox");
      const values = viewBox?.trim().split(/\s+/).map(Number);
      if (document.documentElement.localName !== "svg" || !viewBox || !values || values.length !== 4 ||
        !values.every(Number.isFinite) || values[2] <= 0 || values[3] <= 0) throw new Error("Invalid page");
      const markers = Array.from(document.querySelectorAll("#ayah_markers > g")).flatMap((marker) => {
        const xValue = marker.getAttributeNS("https://quranapp.com/svg", "x");
        const yValue = marker.getAttributeNS("https://quranapp.com/svg", "y");
        if (xValue === null || yValue === null) return [];
        const x = Number(xValue), y = Number(yValue);
        return Number.isFinite(x) && Number.isFinite(y) ? [{ x, y }] : [];
      });
      if (!controller.signal.aborted) setVector({ url, viewBox, markers });
    }).catch(() => { if (!controller.signal.aborted) setFailedUrl(url); });
    return () => controller.abort();
  }, [url]);

  if (!vector || vector.url !== url || failedUrl === url) {
    return <img src={mushafPageUrl(page)} alt={`صفحة ${page} من المصحف الشريف`} onLoad={onLoad}
      draggable={false} className="absolute inset-0 w-full h-full object-contain scale-[1.06]" />;
  }

  return <div className="absolute inset-0 mushaf-ayah-paper">
    <img src={url} alt={`صفحة ${page} من المصحف الشريف`} onLoad={onLoad} onError={() => setFailedUrl(url)}
      draggable={false} className="absolute inset-0 w-full h-full object-contain" />
    {points && <svg viewBox={vector.viewBox} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none mushaf-ayah-highlight-layer">
      <polygon points={points} className="mushaf-ayah-highlight" />
    </svg>}
    <svg viewBox={vector.viewBox} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
      {vector.markers.map((marker, i) => <g key={i} transform={`translate(${marker.x} ${marker.y})`} className="mushaf-ayah-marker">
        <polygon points={markerOutline} strokeWidth="0.65" />
        <circle r="6.8" strokeWidth="0.35" />
      </g>)}
    </svg>
  </div>;
}
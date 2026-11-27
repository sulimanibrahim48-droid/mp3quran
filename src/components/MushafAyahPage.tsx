import { useEffect, useState } from "react";
import { mushafPageUrl } from "@/lib/mushaf";

interface Props {
  page: number;
  points?: string;
  onLoad: () => void;
}

/** Use the exact vector artwork that the timing polygons were measured against. */
export default function MushafAyahPage({ page, points, onLoad }: Props) {
  const url = `https://www.mp3quran.net/api/quran_pages_svg/${String(page).padStart(3, "0")}.svg`;
  const [vector, setVector] = useState<{ url: string; viewBox: string } | null>(null);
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
      if (!controller.signal.aborted) setVector({ url, viewBox });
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
    <svg viewBox={vector.viewBox} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
      {points && <polygon points={points} className="mushaf-ayah-highlight" />}
    </svg>
  </div>;
}
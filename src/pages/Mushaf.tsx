import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, BookOpen, Headphones, Bookmark, Play, Pause, Maximize, Moon, Sun, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import Footer from "@/components/Footer";
import MushafAyahPage from "@/components/MushafAyahPage";
import { useTheme } from "@/hooks/useTheme";
import { JUZ_START_PAGES, TOTAL_PAGES, clampPage, initialReadingPage, saveReadingPage, mushafPageUrl, surahForPage } from "@/lib/mushaf";

import { type AyahTiming, type TimingRead, ayahHighlight, firstTimingOnPage, normalizeAudioFolder, timingAt, timingPage } from "@/lib/ayahTiming";

const API = "https://mp3quran.net/api/v3";
const BOOKMARK_KEY = "mushaf-bookmark";

interface Sura { id: number; name: string; start_page: number; end_page: number }
interface Moshaf { id: number; name: string; server: string; surah_list: string }
interface Reciter { id: number; name: string; moshaf: Moshaf[] }

const selectCls = "h-11 w-full rounded-xl border border-border bg-card text-foreground px-3 text-sm";

const Mushaf = () => {
  const navigate = useNavigate();
  const { isDark, toggle: toggleTheme } = useTheme();
  const [params] = useSearchParams();
  const [page, setPage] = useState(() => initialReadingPage(params.get("page")));
  const [suwar, setSuwar] = useState<Sura[]>([]);
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [listen, setListen] = useState(false);
  const [reciterKey, setReciterKey] = useState("");
  const [playing, setPlaying] = useState(false);
  const [bookmark, setBookmark] = useState<number>(Number(localStorage.getItem(BOOKMARK_KEY)) || 0);
  const [loaded, setLoaded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [audioSurah, setAudioSurah] = useState<number | null>(null);
  const [timingReads, setTimingReads] = useState<TimingRead[]>([]);
  const [timings, setTimings] = useState<AyahTiming[]>([]);
  const [syncState, setSyncState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [activeAyah, setActiveAyah] = useState<number | null>(null);
  const [audioError, setAudioError] = useState("");
  const resumeRef = useRef(false);
  const seekRef = useRef<number | null>(null);
  const requestedPage = useRef(page);
  const audioRef = useRef<HTMLAudioElement>(null);
  const touchX = useRef(0);
  const pinchDist = useRef(0);
  const viewRef = useRef<HTMLDivElement>(null);

  const ZOOM_MIN = 1, ZOOM_MAX = 3, ZOOM_STEP = 0.05;
  const zoomIn = () => setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)));
  const zoomOut = () => setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)));

  useEffect(() => {
    fetch(`${API}/suwar?language=ar`).then((r) => r.json()).then((d) => setSuwar(d.suwar || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (listen && reciters.length === 0) {
      fetch(`${API}/reciters?language=ar`).then((r) => r.json()).then((d) => setReciters(d.reciters || [])).catch(() => {});
    }
  }, [listen, reciters.length]);

  useEffect(() => {
    fetch(`${API}/ayat_timing/reads`).then((r) => r.json()).then((d) => setTimingReads(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  useEffect(() => { setLoaded(false); viewRef.current?.scrollTo(0, 0); }, [page]);

  useEffect(() => { saveReadingPage(page); }, [page]);

  const currentSura = useMemo(() => surahForPage(suwar, page), [suwar, page]);
  const currentJuz = useMemo(() => {
    let j = 1;
    JUZ_START_PAGES.forEach((p, i) => { if (page >= p) j = i + 1; });
    return j;
  }, [page]);

  const options = useMemo(() => {
    const surahId = audioSurah ?? currentSura?.id;
    if (!surahId) return [];
    return reciters.flatMap((r) =>
      r.moshaf
        .filter((m) => m.surah_list.split(",").map(Number).includes(surahId))
        .map((m) => ({
          key: `${r.id}-${m.id}`,
          label: r.moshaf.length > 1 ? `${r.name} - ${m.name}` : r.name,
          server: m.server,
          synced: timingReads.some((t) => normalizeAudioFolder(t.folder_url) === normalizeAudioFolder(m.server)),
        }))
    );
  }, [reciters, currentSura, audioSurah, timingReads]);

  const selectedOption = options.find((o) => o.key === reciterKey);
  const timingRead = timingReads.find((r) => selectedOption && normalizeAudioFolder(r.folder_url) === normalizeAudioFolder(selectedOption.server));
  const audioUrl = selectedOption && audioSurah ? `${selectedOption.server}${String(audioSurah).padStart(3, "0")}.mp3` : "";
  const highlightPoints = listen ? ayahHighlight(timings, activeAyah, page) : undefined;
  const vectorPage = listen && timings.some((t) => ayahHighlight([t], t.ayah, page));

  // Automatic page turns must not change the recording or restart its clock.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const controller = new AbortController();
    a.pause();
    a.removeAttribute("src");
    setPlaying(false);
    setActiveAyah(null);
    setTimings([]);
    setAudioError("");
    seekRef.current = null;
    if (!listen || !audioUrl || !audioSurah) { resumeRef.current = false; return; }
    setSyncState("loading");
    const prepare = async () => {
      let rows: AyahTiming[] = [];
      try {
        if (timingRead) {
          const response = await fetch(`${API}/ayat_timing?surah=${audioSurah}&read=${timingRead.id}`, { signal: controller.signal });
          if (!response.ok) throw new Error("Timing unavailable");
          const data = await response.json();
          if (Array.isArray(data)) rows = data.filter((t: AyahTiming) => Number.isFinite(t.start_time) && Number.isFinite(t.end_time));
        }
      } catch { /* Listening remains available when exact timings are missing. */ }
      if (controller.signal.aborted) return;
      setTimings(rows);
      setSyncState(rows.some((t) => timingPage(t)) ? "ready" : "unavailable");
      const first = firstTimingOnPage(rows, requestedPage.current);
      seekRef.current = first ? first.start_time / 1000 : 0;
      a.src = audioUrl;
      a.load();
    };
    void prepare();
    return () => controller.abort();
  }, [audioUrl, audioSurah, listen, timingRead?.id]);

  const go = (p: number, surahId?: number) => {
    const target = clampPage(p);
    setPage(target);
    requestedPage.current = target;
    if (!listen) return;
    const first = firstTimingOnPage(timings, target);
    if (first && (!surahId || surahId === audioSurah)) {
      if (audioRef.current) audioRef.current.currentTime = first.start_time / 1000;
      setActiveAyah(first.ayah);
    } else {
      resumeRef.current = playing;
      setAudioSurah(surahId ?? surahForPage(suwar, target)?.id ?? null);
    }
  };

  const followAudio = () => {
    const a = audioRef.current;
    if (!a || !listen || seekRef.current !== null) return;
    const active = timingAt(timings, a.currentTime);
    setActiveAyah(active && active.ayah > 0 ? active.ayah : null);
    const target = active ? timingPage(active) : undefined;
    if (target) setPage(target);
  };

  const audioReady = () => {
    const a = audioRef.current;
    if (!a) return;
    if (seekRef.current !== null) { a.currentTime = seekRef.current; seekRef.current = null; }
    if (resumeRef.current) {
      resumeRef.current = false;
      a.play().catch(() => { setPlaying(false); setAudioError("تعذر تشغيل التلاوة، حاول مرة أخرى."); });
    }
  };

  const finishSurah = () => {
    setPlaying(false);
    const nextSurah = suwar.find((s) => s.id === (audioSurah ?? 114) + 1);
    if (!nextSurah) return;
    resumeRef.current = true;
    requestedPage.current = nextSurah.start_page;
    setPage(nextSurah.start_page);
    setAudioSurah(nextSurah.id);
  };
  // RTL book: "next" moves forward in page numbers
  const next = () => go(page + 1);
  const prev = () => go(page - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
      if (e.key === "ArrowLeft") next();
      if (e.key === "ArrowRight") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // pinch-to-zoom (needs a non-passive listener to block the browser's own zoom)
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => { if (e.touches.length === 2) pinchDist.current = dist(e.touches); };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchDist.current) return;
      e.preventDefault();
      const d = dist(e.touches);
      const ratio = d / pinchDist.current;
      pinchDist.current = d;
      setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +(z * ratio).toFixed(2))));
    };
    const onEnd = () => { pinchDist.current = 0; };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
    };
  }, []);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a || !audioUrl || syncState === "loading") return;
    if (a.paused) { setAudioError(""); a.play().then(() => setPlaying(true)).catch(() => setAudioError("تعذر تشغيل التلاوة، حاول مرة أخرى.")); }
    else { a.pause(); setPlaying(false); }
  };

  const saveBookmark = () => {
    localStorage.setItem(BOOKMARK_KEY, String(page));
    setBookmark(page);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="bg-[hsl(var(--emerald))] text-white px-6 py-5 rounded-b-[40px] flex items-center justify-between">
        <Button variant="ghost" size="icon" onClick={() => navigate("/")} className="text-white hover:bg-white/10 rounded-full" aria-label="رجوع">
          <ArrowRight className="w-5 h-5" />
        </Button>
        <h1 className="text-xl font-bold">المصحف الشريف</h1>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={toggleTheme} className="text-white hover:bg-white/10 rounded-full" aria-label={isDark ? "الوضع الفاتح" : "الوضع الداكن"}>
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => viewRef.current?.requestFullscreen?.()} className="text-white hover:bg-white/10 rounded-full" aria-label="ملء الشاشة">
            <Maximize className="w-5 h-5" />
          </Button>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 max-w-3xl w-full mx-auto space-y-4">
        {/* Mode */}
        <div className="grid grid-cols-2 gap-2 bg-muted p-1 rounded-2xl">
          <Button variant="ghost" onClick={() => setListen(false)} className={`flex items-center justify-center gap-2 h-11 rounded-xl text-sm font-bold transition ${!listen ? "bg-card text-foreground shadow" : "text-muted-foreground"}`}>
            <BookOpen className="w-4 h-4" /> قراءة فقط
          </Button>
          <Button variant="ghost" onClick={() => { requestedPage.current = page; setAudioSurah(currentSura?.id ?? null); setListen(true); }} className={`flex items-center justify-center gap-2 h-11 rounded-xl text-sm font-bold transition ${listen ? "bg-card text-foreground shadow" : "text-muted-foreground"}`}>
            <Headphones className="w-4 h-4" /> قراءة مع الاستماع
          </Button>
        </div>

        {/* Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <select aria-label="السورة" className={`${selectCls} col-span-2 sm:col-span-1`} value={currentSura?.id ?? ""} onChange={(e) => { const s = suwar.find((x) => x.id === Number(e.target.value)); if (s) go(s.start_page, s.id); }}>
            {suwar.map((s) => <option key={s.id} value={s.id}>{s.id}. سورة {s.name}</option>)}
          </select>
          <select aria-label="الجزء" className={selectCls} value={currentJuz} onChange={(e) => go(JUZ_START_PAGES[Number(e.target.value) - 1])}>
            {JUZ_START_PAGES.map((_, i) => <option key={i} value={i + 1}>الجزء {i + 1}</option>)}
          </select>
          <input aria-label="رقم الصفحة" type="number" min={1} max={TOTAL_PAGES} className={selectCls} value={page} onChange={(e) => go(Number(e.target.value) || 1)} />
        </div>

        {listen && (
          <div className="bg-card border border-border rounded-2xl p-3 flex items-center gap-3">
            <Button size="icon" onClick={togglePlay} disabled={!audioUrl || syncState === "loading"} className="rounded-full shrink-0 bg-[hsl(var(--emerald))] hover:bg-[hsl(var(--emerald))]/90 text-white" aria-label={playing ? "إيقاف" : "تشغيل"}>
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </Button>
            <select aria-label="القارئ" className={selectCls} value={reciterKey} onChange={(e) => { resumeRef.current = playing; requestedPage.current = page; setReciterKey(e.target.value); }}>
              <option value="">{options.length ? "اختر القارئ" : "جاري تحميل القراء..."}</option>
              {options.some((o) => o.synced) && <optgroup label="مع تظليل الآية المسموعة">
                {options.filter((o) => o.synced).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </optgroup>}
              {options.some((o) => !o.synced) && <optgroup label="بدون تظليل">
                {options.filter((o) => !o.synced).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </optgroup>}
            </select>

          </div>
        )}

        <audio ref={audioRef} onLoadedMetadata={audioReady} onTimeUpdate={followAudio} onSeeked={followAudio} onEnded={finishSurah} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} onError={() => { setPlaying(false); setAudioError("تعذر تحميل التلاوة، تحقق من اتصال الإنترنت."); }} />
        {listen && reciterKey && <div role="status" className="text-center text-sm text-muted-foreground">
          {audioError || (syncState === "loading" ? "جاري تحميل توقيت الآيات..." : syncState === "unavailable" ? "التظليل غير متاح لهذا القارئ؛ اختر قارئًا من قائمة «مع تظليل الآية المسموعة»." : activeAyah ? `سورة ${suwar.find((s) => s.id === audioSurah)?.name ?? ""} · الآية ${activeAyah}` : "")}
        </div>}

        {/* Zoom controls */}
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="icon" onClick={zoomOut} disabled={zoom <= ZOOM_MIN} className="rounded-full" aria-label="تصغير">
            <ZoomOut className="w-5 h-5" />
          </Button>
          <Button variant="outline" onClick={() => setZoom(1)} className="min-w-[64px] h-9 px-2 rounded-xl border border-border bg-card text-sm font-bold text-foreground" aria-label="إعادة الحجم الطبيعي">
            {Math.round(zoom * 100)}٪
          </Button>
          <Button variant="outline" size="icon" onClick={zoomIn} disabled={zoom >= ZOOM_MAX} className="rounded-full" aria-label="تكبير">
            <ZoomIn className="w-5 h-5" />
          </Button>
        </div>

        {/* Page */}
        <div
          ref={viewRef}
          className="relative mx-auto w-full max-w-[min(100%,calc(80vh*0.6956))] aspect-[1252/1800] bg-card rounded-2xl overflow-auto shadow-lg border border-border touch-pan-x touch-pan-y"
          onTouchStart={(e) => { if (e.touches.length === 1) touchX.current = e.changedTouches[0].screenX; }}
          onTouchEnd={(e) => {
            if (zoom > 1) return; // while zoomed, swipes scroll the page instead of turning it
            const dx = e.changedTouches[0].screenX - touchX.current;
            if (Math.abs(dx) > 50) (dx > 0 ? next() : prev());
          }}
        >
          {!loaded && <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm">جاري تحميل الصفحة...</div>}
          <div
            className="relative"
            style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, minWidth: "100%", minHeight: "100%" }}
          >
            {vectorPage ? <MushafAyahPage key={page} page={page} points={highlightPoints} onLoad={() => setLoaded(true)} /> : <img
              key={page}
              src={mushafPageUrl(page)}
              alt={`صفحة ${page} من المصحف الشريف`}
              onLoad={() => setLoaded(true)}
              draggable={false}
              className={`absolute inset-0 w-full h-full object-contain scale-[1.06] transition-opacity ${loaded ? "opacity-100" : "opacity-0"}`}
            />}
          </div>
          {/* preload neighbours */}
          {page < TOTAL_PAGES && <link rel="prefetch" href={mushafPageUrl(page + 1)} />}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" onClick={prev} disabled={page <= 1} className="rounded-xl h-11 gap-1">
            <ChevronRight className="w-5 h-5" /> السابقة
          </Button>
          <div className="text-center text-sm">
            <div className="font-bold text-foreground">صفحة {page}</div>
            <div className="text-muted-foreground text-xs">{currentSura ? `سورة ${currentSura.name}` : ""} · الجزء {currentJuz}</div>
          </div>
          <Button variant="outline" onClick={next} disabled={page >= TOTAL_PAGES} className="rounded-xl h-11 gap-1">
            التالية <ChevronLeft className="w-5 h-5" />
          </Button>
        </div>

        <div className="flex gap-2 justify-center">
          <Button variant="outline" onClick={saveBookmark} className="rounded-xl gap-2">
            <Bookmark className={`w-4 h-4 ${bookmark === page ? "fill-current text-[hsl(var(--emerald))]" : ""}`} />
            {bookmark === page ? "تم حفظ موضع القراءة" : "حفظ موضع القراءة"}
          </Button>
          {bookmark > 0 && bookmark !== page && (
            <Button variant="ghost" onClick={() => go(bookmark)} className="rounded-xl">العودة لصفحة {bookmark}</Button>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Mushaf;

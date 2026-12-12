import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Image as ImageIcon,
  FileDown,
  Search,
  Loader2,
  Lightbulb,
  Sparkles,
  CheckCircle2,
  BookOpen,
  ImagePlus
} from "lucide-react";
import type { LessonPlan, SlideAnimationType } from "../types/lesson";
import type { LessonImagesState } from "../hooks/useLessonImages";
import { exportElementsAsMultiPagePdf } from "../utils/exportUtils";

interface SlidesViewProps {
  plan: LessonPlan;
  imagesState: LessonImagesState;
  slidesRef: React.RefObject<HTMLDivElement | null>;
  onExportPng: () => void;
  onNotify: (msg: string) => void;
}

type SlideTheme = "midnight" | "academic" | "royal";

const ANIMATION_OPTIONS: Array<{ value: SlideAnimationType; label: string }> = [
  { value: "anim-fade", label: "ظهور تدريجي" },
  { value: "anim-slide", label: "انزلاق جانبي" },
  { value: "anim-zoom", label: "تكبير هادئ" },
  { value: "anim-pulse", label: "نبض توضيحي" },
  { value: "", label: "بدون حركة" }
];

export const SlidesView: React.FC<SlidesViewProps> = ({
  plan,
  imagesState,
  slidesRef,
  onExportPng,
  onNotify
}) => {
  const fullscreenRef = useRef<HTMLDivElement | null>(null);
  const printDeckRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideTheme, setSlideTheme] = useState<SlideTheme>("midnight");
  const [slideAnimations, setSlideAnimations] = useState<Record<number, SlideAnimationType>>({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAnswerOnSlide, setShowAnswerOnSlide] = useState(false);
  const supportingSlideFileRef = useRef<HTMLInputElement | null>(null);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [customQuery, setCustomQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isAddingSupporting, setIsAddingSupporting] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const slides = useMemo(() => {
    const list = [
      {
        id: "slide-hero",
        imageId: "scene-intro",
        kind: "hero" as const,
        badge: "الشريحة 1 · غلاف الدرس",
        title: plan.title || "عنوان الدرس",
        subtitle: [plan.grade, plan.subject].filter(Boolean).join(" · ") || "عرض تقديمي تعليمي",
        body:
          plan.notes ||
          `رحلة تعليمية مبسطة لاستيعاب مفاهيم درس (${plan.title}) وتطبيقاتها العملية.`,
        example: "",
        points: plan.objectives.slice(0, 3).map((o) => o.text)
      },
      ...plan.elements.map((el, idx) => ({
        id: `slide-${el.id}`,
        imageId: el.id,
        kind: "concept" as const,
        badge: `الشريحة ${idx + 2} · محور ${idx + 1}`,
        title: el.title,
        subtitle: plan.title,
        body: el.summary,
        example: el.example || "",
        points: [] as string[]
      })),
      {
        id: "slide-assessment",
        imageId: "scene-outro",
        kind: "assessment" as const,
        badge: `الشريحة ${plan.elements.length + 2} · التقويم الختامي`,
        title: "تحقق من فهمك",
        subtitle: plan.title,
        body:
          plan.assessment.question ||
          `وضّح بأسلوبك أبرز مفهوم تعلمته اليوم في درس (${plan.title}).`,
        example: plan.assessment.answer || "يربط الطالب المفهوم بمثال صحيح.",
        points: [] as string[]
      }
    ];
    return list;
  }, [plan]);

  const safeIdx = Math.min(activeIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIdx];
  const slideImage = imagesState.getSelectedImage(currentSlide.imageId);
  const candidates = imagesState.imagesById[currentSlide.imageId] || [];

  const chosenAnim =
    slideAnimations[safeIdx] !== undefined
      ? slideAnimations[safeIdx]
      : ANIMATION_OPTIONS[safeIdx % 4].value;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setActiveIndex((i) => (i + 1) % slides.length);
      } else if (e.key === "ArrowRight") {
        setActiveIndex((i) => (i - 1 + slides.length) % slides.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides.length]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    const el = fullscreenRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleExportAllSlidesPdf = async () => {
    const container = printDeckRef.current;
    if (!container) return;
    setIsExportingPdf(true);
    try {
      onNotify("جاري تجهيز جميع الشرائح في ملف PDF...");
      const slideNodes = Array.from(
        container.querySelectorAll<HTMLElement>("[data-pdf-slide='1']")
      );
      const fileName = await exportElementsAsMultiPagePdf(
        slideNodes,
        `${plan.title || "lesson"}_slides`,
        {
          backgroundColor: slideTheme === "academic" ? "#ffffff" : "#0f172a",
          orientation: "landscape"
        }
      );
      onNotify(`تم حفظ ملف الشرائح PDF: ${fileName}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "تعذر تصدير الشرائح بصيغة PDF.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleImageSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuery.trim()) return;
    setIsSearching(true);
    try {
      const count = await imagesState.searchCustomImagesForId(
        currentSlide.imageId,
        customQuery
      );
      if (count > 0) {
        onNotify(`تم العثور على ${count} صور توضيحية للشريحة.`);
      } else {
        onNotify("لم يتم العثور على صور مطابقة، جرّب كلمة بحث أخرى.");
      }
    } catch {
      onNotify("تعذر البحث عن الصور حالياً.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddSupportingSlideFiles = async (files: FileList) => {
    if (!files || files.length === 0) return;
    setIsAddingSupporting(true);
    try {
      const count = await imagesState.addSupportingFilesForId(
        currentSlide.imageId,
        files
      );
      if (count > 0) {
        onNotify(`تم دمج ${count} صور من ملفات الدرس في هذه الشريحة.`);
      } else {
        onNotify("لم يتم العثور على صور داخل الملف المختار.");
      }
    } catch {
      onNotify("تعذر قراءة الملف المساعد حالياً.");
    } finally {
      setIsAddingSupporting(false);
    }
  };

  const themeClasses: Record<
    SlideTheme,
    { stage: string; title: string; subtitle: string; body: string; card: string }
  > = {
    midnight: {
      stage: "bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white border-slate-800",
      title: "text-white",
      subtitle: "text-indigo-300",
      body: "text-slate-200",
      card: "bg-white/10 border-white/15 text-amber-100"
    },
    academic: {
      stage: "bg-white text-slate-900 border-slate-200",
      title: "text-slate-900",
      subtitle: "text-indigo-600",
      body: "text-slate-700",
      card: "bg-amber-50 border-amber-200 text-amber-950"
    },
    royal: {
      stage: "bg-gradient-to-br from-indigo-950 via-blue-950 to-slate-900 text-white border-indigo-900",
      title: "text-white",
      subtitle: "text-sky-300",
      body: "text-slate-100",
      card: "bg-sky-950/70 border-sky-400/25 text-sky-100"
    }
  };

  const tc = themeClasses[slideTheme];

  return (
    <div
      ref={fullscreenRef}
      className={`space-y-5 ${isFullscreen ? "bg-slate-950 p-4 sm:p-6 overflow-y-auto" : ""}`}
    >
      {/* Pro Slideshow Control Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {[
              { id: "midnight" as SlideTheme, label: "داكن احترافي" },
              { id: "academic" as SlideTheme, label: "أكاديمي فاتح" },
              { id: "royal" as SlideTheme, label: "أزرق ملكي" }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSlideTheme(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  slideTheme === t.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            aria-label="حركة الشريحة"
            value={chosenAnim}
            onChange={(e) =>
              setSlideAnimations((prev) => ({
                ...prev,
                [safeIdx]: e.target.value as SlideAnimationType
              }))
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            {ANIMATION_OPTIONS.map((opt) => (
              <option key={opt.value || "none"} value={opt.value}>
                حركة: {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCustomQuery(currentSlide.title);
              setImagePickerOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold px-3 py-2 transition whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
            <span>تغيير صورة الشريحة</span>
          </button>

          <input
            ref={supportingSlideFileRef}
            type="file"
            multiple
            accept="image/*,.pdf,.docx"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleAddSupportingSlideFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => supportingSlideFileRef.current?.click()}
            disabled={isAddingSupporting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-900 text-xs font-bold px-3 py-2 transition whitespace-nowrap"
          >
            {isAddingSupporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5 text-emerald-700" />
            )}
            <span>{isAddingSupporting ? "جاري الدمج..." : "أضف صورة من الدرس"}</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>حفظ الشريحة صورة</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportAllSlidesPdf()}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? "جاري الحفظ..." : "حفظ الشرائح PDF"}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold px-3.5 py-2 transition whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? "إنهاء العرض" : "بدء العرض التقديمي"}</span>
          </button>
        </div>
      </div>

      {/* Main 16:9 Presentation Stage */}
      <div
        ref={slidesRef}
        className={`rounded-3xl border overflow-hidden shadow-xl transition-colors ${tc.stage}`}
      >
        <div
          key={`${currentSlide.id}-${safeIdx}-${slideTheme}`}
          className={`min-h-[430px] lg:min-h-[480px] grid grid-cols-1 lg:grid-cols-12 items-stretch ${chosenAnim}`}
        >
          {/* Slide Text Content Zone (7 columns) */}
          <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className={`text-xs font-bold ${tc.subtitle}`}>{currentSlide.badge}</div>
              <h2 className={`text-2xl sm:text-4xl font-extrabold leading-snug ${tc.title}`}>
                {currentSlide.title}
              </h2>
              <p className={`text-xs sm:text-sm font-semibold ${tc.subtitle}`}>
                {currentSlide.subtitle}
              </p>

              <p className={`text-sm sm:text-lg leading-loose pt-2 ${tc.body}`}>
                {currentSlide.body}
              </p>

              {currentSlide.kind === "hero" && currentSlide.points.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className={`text-xs font-extrabold ${tc.subtitle}`}>أبرز أهداف الحصة:</div>
                  <ul className="space-y-1.5">
                    {currentSlide.points.map((pt, pIdx) => (
                      <li key={pIdx} className={`flex items-start gap-2 text-xs sm:text-sm ${tc.body}`}>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {currentSlide.kind === "concept" && currentSlide.example && (
                <div className={`rounded-2xl border p-4 text-xs sm:text-sm leading-relaxed flex items-start gap-2.5 ${tc.card}`}>
                  <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>مثال تطبيقي: </strong>
                    {currentSlide.example}
                  </span>
                </div>
              )}

              {currentSlide.kind === "assessment" && (
                <div className="space-y-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAnswerOnSlide((s) => !s)}
                    className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold px-4 py-2 transition"
                  >
                    {showAnswerOnSlide ? "إخفاء الإجابة النموذجية" : "عرض الإجابة النموذجية"}
                  </button>
                  {showAnswerOnSlide && (
                    <div className={`rounded-2xl border p-4 text-xs sm:text-sm leading-relaxed anim-fade ${tc.card}`}>
                      <strong>الإجابة النموذجية: </strong>
                      {currentSlide.example}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-current/10 text-xs opacity-70 font-mono-num">
              <span>
                شريحة {safeIdx + 1} من {slides.length}
              </span>
              <span>{plan.grade || plan.subject || ""}</span>
            </div>
          </div>

          {/* Slide Illustrative Visual Zone (5 columns) */}
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-slate-900 overflow-hidden">
            {slideImage.url ? (
              <>
                <img
                  src={slideImage.url}
                  alt={currentSlide.title}
                  referrerPolicy="no-referrer"
                  onError={() => imagesState.markBroken(slideImage.url)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                {slideImage.meta && (
                  <div className="absolute bottom-3 right-4 left-4 text-[11px] text-slate-200 truncate">
                    صورة توضيحية · {slideImage.meta.sourceName}
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-indigo-200 p-6 text-center">
                <BookOpen className="w-10 h-10 mb-2 opacity-75" />
                <p className="text-xs font-bold">{currentSlide.title}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slide Navigation Controls */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setActiveIndex((i) => (i - 1 + slides.length) % slides.length)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold px-4 py-2.5 transition"
        >
          <ChevronRight className="w-4 h-4" />
          <span>الشريحة السابقة</span>
        </button>

        <div className="text-xs font-bold text-slate-500 font-mono-num">
          {safeIdx + 1} / {slides.length}
        </div>

        <button
          type="button"
          onClick={() => setActiveIndex((i) => (i + 1) % slides.length)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold px-4 py-2.5 transition"
        >
          <span>الشريحة التالية</span>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Live Image Picker for Current Slide */}
      {imagePickerOpen && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 anim-fade">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900">
              تغيير الصورة التوضيحية للشريحة الحالية
            </h4>
            <button
              type="button"
              onClick={() => setImagePickerOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              إغلاق
            </button>
          </div>
          <form onSubmit={handleImageSearch} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="ابحث عن صورة باللغة العربية أو الإنجليزية..."
              className="flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 transition whitespace-nowrap"
            >
              {isSearching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>بحث</span>
            </button>
            <button
              type="button"
              onClick={() => supportingSlideFileRef.current?.click()}
              disabled={isAddingSupporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold px-4 py-2 transition whitespace-nowrap"
            >
              {isAddingSupporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              <span>{isAddingSupporting ? "جاري الدمج..." : "أضف ملفات مساعدة"}</span>
            </button>
          </form>

          {candidates.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {candidates.map((cand) => {
                const url = cand.proxyUrl || cand.imageUrl;
                const isSelected = slideImage.url === url;
                return (
                  <button
                    key={cand.imageUrl}
                    type="button"
                    onClick={() => imagesState.selectImageForId(currentSlide.imageId, url)}
                    className={`rounded-xl overflow-hidden border-2 text-right transition ${
                      isSelected
                        ? "border-indigo-600 ring-2 ring-indigo-100"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="aspect-video bg-slate-100">
                      <img
                        src={url}
                        alt={cand.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2 text-[11px] font-semibold text-slate-700 truncate">
                      {cand.title}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Thumbnail Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {slides.map((sl, idx) => {
          const thumb = imagesState.getSelectedImage(sl.imageId);
          const active = idx === safeIdx;
          return (
            <button
              key={sl.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`text-right rounded-2xl border overflow-hidden transition ${
                active
                  ? "border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-100"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="aspect-video bg-slate-900 relative overflow-hidden">
                {thumb.url ? (
                  <img
                    src={thumb.url}
                    alt={sl.title}
                    referrerPolicy="no-referrer"
                    onError={() => imagesState.markBroken(thumb.url)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                )}
              </div>
              <div className="p-2.5 space-y-0.5">
                <div className="text-[10px] font-bold text-indigo-700 font-mono-num">
                  شريحة {idx + 1}
                </div>
                <div className="text-xs font-extrabold text-slate-900 truncate">{sl.title}</div>
              </div>
            </button>
          );
        })}
      </div>
      {/* Off-Screen Full Slide Deck for Multi-Page PDF Export */}
      <div
        ref={printDeckRef}
        data-export-offscreen="1"
        aria-hidden="true"
        className="fixed left-[-9999px] top-0 w-[1120px] pointer-events-none space-y-6"
      >
        {slides.map((sl, idx) => {
          const img = imagesState.getSelectedImage(sl.imageId);
          return (
            <div
              key={`pdf-${sl.id}`}
              data-pdf-slide="1"
              className={`rounded-3xl border overflow-hidden ${tc.stage}`}
              style={{ width: "1120px", height: "630px" }}
            >
              <div className="h-full grid grid-cols-12 items-stretch">
                <div className="col-span-7 p-10 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className={`text-xs font-bold ${tc.subtitle}`}>{sl.badge}</div>
                    <h2 className={`text-3xl font-extrabold leading-snug ${tc.title}`}>
                      {sl.title}
                    </h2>
                    <p className={`text-sm font-semibold ${tc.subtitle}`}>{sl.subtitle}</p>
                    <p className={`text-lg leading-loose pt-2 ${tc.body}`}>{sl.body}</p>

                    {sl.kind === "hero" && sl.points.length > 0 && (
                      <div className="pt-2 space-y-2">
                        <div className={`text-xs font-extrabold ${tc.subtitle}`}>أبرز أهداف الحصة:</div>
                        <ul className="space-y-1.5">
                          {sl.points.map((pt, pIdx) => (
                            <li key={pIdx} className={`text-sm ${tc.body}`}>
                              • {pt}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(sl.kind === "concept" || sl.kind === "assessment") && sl.example && (
                      <div className={`rounded-2xl border p-4 text-sm leading-relaxed ${tc.card}`}>
                        <strong>
                          {sl.kind === "assessment" ? "الإجابة النموذجية: " : "مثال تطبيقي: "}
                        </strong>
                        {sl.example}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-current/10 text-xs opacity-75 font-mono-num">
                    <span>
                      شريحة {idx + 1} من {slides.length}
                    </span>
                    <span>{plan.grade || plan.subject || ""}</span>
                  </div>
                </div>

                <div className="col-span-5 relative bg-slate-900 overflow-hidden">
                  {img.url ? (
                    <img
                      src={img.url}
                      alt={sl.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-indigo-950 text-indigo-200 p-6 text-center text-sm font-bold">
                      {sl.title}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from "react";
import {
  LayoutGrid,
  Layers,
  Eye,
  EyeOff,
  RefreshCw,
  Image as ImageIcon,
  FileDown,
  ChevronRight,
  ChevronLeft,
  RotateCw,
  Lightbulb,
  BookOpen,
  ImagePlus,
  Loader2,
  CheckCircle2
} from "lucide-react";
import type { LessonPlan } from "../types/lesson";
import type { LessonImagesState } from "../hooks/useLessonImages";
import { exportDomElementAsPdf, exportDomElementAsPng } from "../utils/exportUtils";

interface ConceptCardsViewProps {
  plan: LessonPlan;
  imagesState: LessonImagesState;
  onNotify: (msg: string) => void;
}

type CardsMode = "grid" | "flip";

const CARD_TOP_ACCENTS = [
  "bg-indigo-600",
  "bg-emerald-600",
  "bg-sky-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-teal-600"
];

export const ConceptCardsView: React.FC<ConceptCardsViewProps> = ({
  plan,
  imagesState,
  onNotify
}) => {
  const gridSheetRef = useRef<HTMLDivElement | null>(null);
  const offscreenSheetRef = useRef<HTMLDivElement | null>(null);
  const cardFileInputRef = useRef<HTMLInputElement | null>(null);
  const targetCardIdRef = useRef<string>("");

  const [mode, setMode] = useState<CardsMode>("grid");
  const [hideDetailsByDefault, setHideDetailsByDefault] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const concepts = plan.elements;
  const safeIndex = Math.min(activeIndex, Math.max(0, concepts.length - 1));
  const currentConcept = concepts[safeIndex];

  useEffect(() => {
    setActiveIndex(0);
    setIsFlipped(false);
    setRevealedIds({});
    setMasteredIds({});
  }, [plan.title, concepts.length]);

  useEffect(() => {
    if (mode !== "flip" || concepts.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setIsFlipped(false);
        setActiveIndex((i) => (i + 1) % concepts.length);
      } else if (e.key === "ArrowRight") {
        setIsFlipped(false);
        setActiveIndex((i) => (i - 1 + concepts.length) % concepts.length);
      } else if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, concepts.length]);

  const toggleCardReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleTriggerCardUpload = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    targetCardIdRef.current = id;
    cardFileInputRef.current?.click();
  };

  const handleCardFilesSelected = async (files: FileList) => {
    const id = targetCardIdRef.current;
    if (!id || !files || files.length === 0) return;
    setGeneratingId(id);
    try {
      const count = await imagesState.addSupportingFilesForId(id, files);
      if (count > 0) {
        onNotify(`تم دمج ${count} صور من ملفات الدرس في البطاقة بنجاح.`);
      } else {
        onNotify("لم يتم العثور على صور داخل الملف المختار.");
      }
    } catch {
      onNotify("تعذر إرفاق الصورة حالياً.");
    } finally {
      setGeneratingId(null);
    }
  };

  const getExportTarget = () =>
    mode === "grid" ? gridSheetRef.current : offscreenSheetRef.current;

  const handleExportPng = async () => {
    const target = getExportTarget();
    if (!target) return;
    setIsExportingPng(true);
    try {
      onNotify("جاري تجهيز صورة بطاقات المفاهيم...");
      const fileName = await exportDomElementAsPng(
        target,
        `${plan.title || "lesson"}_concept_cards`,
        "#ffffff"
      );
      onNotify(`تم حفظ الصورة: ${fileName}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "تعذر تصدير الصورة.");
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleExportPdf = async () => {
    const target = getExportTarget();
    if (!target) return;
    setIsExportingPdf(true);
    try {
      onNotify("جاري تجهيز بطاقات المفاهيم في ملف PDF...");
      const fileName = await exportDomElementAsPdf(
        target,
        `${plan.title || "lesson"}_concept_cards`,
        { backgroundColor: "#ffffff", orientation: "portrait" }
      );
      onNotify(`تم حفظ ملف PDF: ${fileName}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "تعذر تصدير ملف PDF.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const masteredCount = concepts.filter((c) => masteredIds[c.id]).length;

  const renderPrintableCardsSheet = (
    ref: React.RefObject<HTMLDivElement | null>,
    isOffscreen: boolean
  ) => (
    <div
      ref={ref}
      data-export-offscreen={isOffscreen ? "1" : undefined}
      aria-hidden={isOffscreen ? "true" : undefined}
      className={
        isOffscreen
          ? "fixed left-[-9999px] top-0 w-[1080px] pointer-events-none bg-white p-8 space-y-6"
          : "bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-6"
      }
    >
      {/* Clean Header */}
      <div className="border-b border-slate-200 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-semibold">
            <span>بطاقات مفاهيم الدرس</span>
            {plan.subject && (
              <>
                <span aria-hidden="true">·</span>
                <span>{plan.subject}</span>
              </>
            )}
            {plan.grade && (
              <>
                <span aria-hidden="true">·</span>
                <span>{plan.grade}</span>
              </>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {plan.title || "عنوان الدرس"}
          </h2>
        </div>

        <div className="text-xs font-bold text-slate-600 tabular-nums">
          {concepts.length} بطاقات مفاهيم
        </div>
      </div>

      {/* Cards Grid */}
      {concepts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">لا توجد مفاهيم مضافة بعد</p>
          <p className="text-xs text-slate-500">
            أضف مفاهيم الدرس من صفحة إعداد الدرس أو ارفع ملف الدرس لتوليد بطاقات المفاهيم.
          </p>
        </div>
      ) : (
        <div
          className={
            isOffscreen
              ? "grid grid-cols-2 gap-5"
              : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
          }
        >
          {concepts.map((el, idx) => {
            const img = imagesState.getSelectedImage(el.id);
            const topColor = CARD_TOP_ACCENTS[idx % CARD_TOP_ACCENTS.length];
            const isHidden = !isOffscreen && hideDetailsByDefault && !revealedIds[el.id];
            const isBusy = generatingId === el.id;

            return (
              <article
                key={el.id}
                onClick={() => {
                  if (!isOffscreen && hideDetailsByDefault) {
                    toggleCardReveal(el.id);
                  }
                }}
                className={`rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col transition-all ${
                  !isOffscreen && hideDetailsByDefault
                    ? "cursor-pointer hover:border-indigo-300"
                    : ""
                }`}
              >
                <div className={`h-1.5 w-full ${topColor}`} />

                {/* Card Visual Header */}
                <div className="aspect-[16/9] w-full bg-slate-100 relative overflow-hidden">
                  {img.url ? (
                    <img
                      src={img.url}
                      alt={el.title}
                      referrerPolicy="no-referrer"
                      onError={() => imagesState.markBroken(img.url)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4 text-center">
                      <BookOpen className="w-7 h-7 mb-1.5 text-slate-400" />
                      <span className="text-xs font-bold">{el.title}</span>
                    </div>
                  )}

                  {!isOffscreen && (
                    <button
                      type="button"
                      onClick={(e) => handleTriggerCardUpload(e, el.id)}
                      disabled={isBusy}
                      title="إرفاق صورة من الدرس لهذه البطاقة"
                      className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 disabled:opacity-60 text-white text-[11px] font-bold px-2.5 py-1.5 backdrop-blur-xs transition"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3 h-3" />
                      )}
                      <span>{isBusy ? "جاري الدمج..." : "أضف صورة من الدرس"}</span>
                    </button>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-semibold">
                      <span className="tabular-nums">بطاقة {idx + 1}</span>
                      {el.imageQuery && (
                        <span className="truncate max-w-[160px] text-slate-400">
                          {plan.subject || plan.title}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                      {el.title}
                    </h3>

                    {isHidden ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs font-bold text-slate-600">
                        اضغط على البطاقة لإظهار الشرح والمثال التطبيقي
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {el.summary}
                      </p>
                    )}
                  </div>

                  {!isHidden && el.example && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 leading-relaxed flex items-start gap-2">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900">مثال تطبيقي: </strong>
                        {el.example}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <input
        ref={cardFileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.docx"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleCardFilesSelected(e.target.files);
          }
          e.target.value = "";
        }}
      />
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setMode("grid")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                mode === "grid"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>جميع البطاقات</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("flip");
                setIsFlipped(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                mode === "flip"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>بطاقة تفاعلية للمراجعة</span>
            </button>
          </div>

          {mode === "grid" && (
            <button
              type="button"
              onClick={() => {
                setHideDetailsByDefault((v) => !v);
                setRevealedIds({});
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition whitespace-nowrap ${
                hideDetailsByDefault
                  ? "bg-amber-50 border-amber-300 text-amber-900"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {hideDetailsByDefault ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>{hideDetailsByDefault ? "إظهار كل الشروحات" : "اختبار الاسترجاع (إخفاء الشرح)"}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void imagesState.refreshAllImages()}
            disabled={imagesState.isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-bold px-3 py-2 transition whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${imagesState.isLoading ? "animate-spin" : ""}`} />
            <span>تحديث الصور</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={isExportingPng || concepts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{isExportingPng ? "جاري الحفظ..." : "حفظ صورة"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={isExportingPdf || concepts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? "جاري الحفظ..." : "حفظ PDF"}</span>
          </button>
        </div>
      </div>

      {/* Mode Content */}
      {mode === "grid" ? (
        renderPrintableCardsSheet(gridSheetRef, false)
      ) : concepts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">لا توجد مفاهيم مضافة بعد</p>
          <p className="text-xs text-slate-500">
            أضف مفاهيم الدرس أولاً لعرضها في بطاقات المراجعة التفاعلية.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Study Deck Progress Strip */}
          <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-slate-600">
            <div className="flex items-center gap-2">
              <span>{plan.title || "مراجعة المفاهيم"}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-slate-900">
                بطاقة {safeIndex + 1} من {concepts.length}
              </span>
            </div>
            <div className="flex items-center gap-2 text-emerald-700 tabular-nums">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                تم إتقان {masteredCount} من {concepts.length}
              </span>
            </div>
          </div>

          {/* Interactive Study Card */}
          {currentConcept && (() => {
            const img = imagesState.getSelectedImage(currentConcept.id);
            const isMastered = Boolean(masteredIds[currentConcept.id]);

            return (
              <div className="max-w-3xl mx-auto">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsFlipped((f) => !f)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setIsFlipped((f) => !f);
                    }
                  }}
                  className="cursor-pointer rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-md hover:border-indigo-300 transition select-none"
                >
                  {!isFlipped ? (
                    /* Front of Flashcard: Visual + Concept Title */
                    <div className="grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[340px]">
                      <div className="md:col-span-6 bg-slate-100 relative min-h-[220px]">
                        {img.url ? (
                          <img
                            src={img.url}
                            alt={currentConcept.title}
                            referrerPolicy="no-referrer"
                            onError={() => imagesState.markBroken(img.url)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-6">
                            <BookOpen className="w-10 h-10 mb-2" />
                            <span className="text-xs font-bold text-slate-600">
                              {currentConcept.title}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-6 p-7 sm:p-9 flex flex-col justify-between gap-6">
                        <div className="space-y-3">
                          <div className="text-xs font-bold text-indigo-700 tabular-nums">
                            الوجه الأمامي · بطاقة {safeIndex + 1}
                          </div>
                          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
                            {currentConcept.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-500">
                            حاول استرجاع تعريف المفهوم ومثالاً عليه قبل قلب البطاقة.
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700">
                            <RotateCw className="w-4 h-4" />
                            <span>اضغط لقلب البطاقة وعرض الشرح</span>
                          </span>
                          {isMastered && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>متقن</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Back of Flashcard: Explanation + Applied Example */
                    <div className="p-7 sm:p-10 min-h-[340px] flex flex-col justify-between gap-6 bg-slate-900 text-white anim-fade">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-300">
                          <span>الوجه الخلفي · الشرح والمثال</span>
                          <span className="tabular-nums">
                            بطاقة {safeIndex + 1} / {concepts.length}
                          </span>
                        </div>

                        <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                          {currentConcept.title}
                        </h3>

                        <p className="text-base sm:text-lg text-slate-100 leading-loose">
                          {currentConcept.summary}
                        </p>

                        {currentConcept.example && (
                          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-sm text-amber-100 leading-relaxed flex items-start gap-2.5">
                            <Lightbulb className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-amber-200">مثال تطبيقي: </strong>
                              {currentConcept.example}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300">
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>اضغط للعودة إلى الوجه الأمامي</span>
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMasteredIds((prev) => ({
                              ...prev,
                              [currentConcept.id]: !prev[currentConcept.id]
                            }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                            isMastered
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-white/15 hover:bg-white/25 text-white"
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isMastered ? "تم الفهم والإتقان" : "تحديد كمفهوم متقن"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Deck Navigation */}
                <div className="flex items-center justify-between gap-4 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFlipped(false);
                      setActiveIndex((i) => (i - 1 + concepts.length) % concepts.length);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold px-4 py-2.5 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>البطاقة السابقة</span>
                  </button>

                  <span className="text-xs font-bold text-slate-500 tabular-nums">
                    {safeIndex + 1} / {concepts.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setIsFlipped(false);
                      setActiveIndex((i) => (i + 1) % concepts.length);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold px-4 py-2.5 transition"
                  >
                    <span>البطاقة التالية</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Offscreen Sheet for Export when currently in Flip Mode */}
      {mode === "flip" && renderPrintableCardsSheet(offscreenSheetRef, true)}
    </div>
  );
};

import React, { useEffect, useRef, useState } from "react";
import {
  Presentation,
  Network,
  Layers,
  Film,
  Gamepad2,
  SlidersHorizontal,
  ClipboardList,
  LayoutGrid
} from "lucide-react";
import type { LessonPlan, ShowcaseTab, ViewMode } from "./types/lesson";
import { QUICK_LESSONS, createEmptyLessonPlan, presetToLessonPlan } from "./data/presets";
import { exportDomElementAsPdf, exportDomElementAsPng } from "./utils/exportUtils";
import { useLessonImages } from "./hooks/useLessonImages";
import { PlannerView } from "./components/PlannerView";
import { SmartboardView } from "./components/SmartboardView";
import { MindmapView } from "./components/MindmapView";
import { ConceptCardsView } from "./components/ConceptCardsView";
import { SlidesView } from "./components/SlidesView";
import { VideoSummaryView } from "./components/VideoSummaryView";
import { GamesView } from "./components/GamesView";
import { LessonPlanView } from "./components/LessonPlanView";

const STORAGE_KEY = "smart_lesson_planner_v2";

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>("planner");
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("smartboard");
  const [plan, setPlan] = useState<LessonPlan>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LessonPlan;
        if (parsed && typeof parsed === "object") {
          const base = createEmptyLessonPlan();
          return {
            ...base,
            ...parsed,
            objectives: Array.isArray(parsed.objectives) ? parsed.objectives : [],
            elements: Array.isArray(parsed.elements) ? parsed.elements : [],
            skills: Array.isArray(parsed.skills) ? parsed.skills : base.skills,
            values: Array.isArray(parsed.values) ? parsed.values : base.values,
            issues: Array.isArray(parsed.issues) ? parsed.issues : base.issues,
            supportingAssets: Array.isArray(parsed.supportingAssets)
              ? parsed.supportingAssets
              : []
          };
        }
      }
    } catch {
      // Ignore storage read error
    }
    return createEmptyLessonPlan();
  });

  const [toastMsg, setToastMsg] = useState("");

  const boardRef = useRef<HTMLDivElement | null>(null);
  const mindmapRef = useRef<HTMLDivElement | null>(null);
  const slidesRef = useRef<HTMLDivElement | null>(null);
  const lessonPlanRef = useRef<HTMLDivElement | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg("");
    }, 3600);
  };

  const imagesState = useLessonImages(plan, setPlan, notify);

  useEffect(() => {
    const toSave: LessonPlan = {
      ...plan,
      attachment: plan.attachment ? { ...plan.attachment, dataUrl: undefined } : null
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...toSave, supportingAssets: [] })
        );
      } catch {
        // Ignore storage quota error
      }
    }
  }, [plan]);

  const ensureLessonReady = (): boolean => {
    if (plan.title.trim() || plan.elements.length > 0) return true;
    const starter = QUICK_LESSONS[0];
    if (starter) {
      setPlan(presetToLessonPlan(starter));
      notify(`تم تحميل درس "${starter.title}" تلقائياً للمعاينة الفورية.`);
      return true;
    }
    return false;
  };

  const handleOpenShowcase = (targetTab: ShowcaseTab = activeTab) => {
    if (!ensureLessonReady()) return;
    setActiveTab(targetTab);
    setViewMode("showcase");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenLessonPlan = () => {
    if (!ensureLessonReady()) return;
    setViewMode("lessonplan");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenPlanner = () => {
    setViewMode("planner");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navActionsRef = useRef({
    planner: handleOpenPlanner,
    showcase: () => handleOpenShowcase(activeTab),
    lessonplan: handleOpenLessonPlan
  });
  navActionsRef.current = {
    planner: handleOpenPlanner,
    showcase: () => handleOpenShowcase(activeTab),
    lessonplan: handleOpenLessonPlan
  };

  useEffect(() => {
    const onKeyNav = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === "1") {
        e.preventDefault();
        navActionsRef.current.planner();
      } else if (e.key === "2") {
        e.preventDefault();
        navActionsRef.current.showcase();
      } else if (e.key === "3") {
        e.preventDefault();
        navActionsRef.current.lessonplan();
      }
    };
    window.addEventListener("keydown", onKeyNav);
    return () => window.removeEventListener("keydown", onKeyNav);
  }, []);

  const handleReset = () => {
    setPlan(createEmptyLessonPlan());
    notify("تم تفريغ حقول الدرس.");
  };

  const handleExportSection = async (
    targetRef: React.RefObject<HTMLDivElement | null>,
    suffix: string,
    bg = "#ffffff"
  ) => {
    try {
      notify("جاري تجهيز وحفظ الصورة...");
      const fileName = await exportDomElementAsPng(
        targetRef.current,
        `${plan.title || "lesson"}_${suffix}`,
        bg
      );
      notify(`تم حفظ الصورة: ${fileName}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تصدير الصورة.");
    }
  };

  const handleExportPdf = async (
    targetRef: React.RefObject<HTMLDivElement | null>,
    suffix: string,
    orientation: "portrait" | "landscape" = "landscape",
    bg = "#ffffff"
  ) => {
    try {
      notify("جاري تجهيز وحفظ ملف PDF...");
      const fileName = await exportDomElementAsPdf(
        targetRef.current,
        `${plan.title || "lesson"}_${suffix}`,
        { backgroundColor: bg, orientation }
      );
      notify(`تم حفظ ملف PDF: ${fileName}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تصدير ملف PDF.");
    }
  };

  const showcaseTabs: Array<{
    id: ShowcaseTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "smartboard", label: "السبورة التفاعلية", icon: <Presentation className="w-4 h-4" /> },
    { id: "mindmap", label: "الخريطة الذهنية", icon: <Network className="w-4 h-4" /> },
    { id: "cards", label: "بطاقات المفاهيم", icon: <LayoutGrid className="w-4 h-4" /> },
    { id: "slides", label: "الشرائح", icon: <Layers className="w-4 h-4" /> },
    { id: "video", label: "الملخص المرئي", icon: <Film className="w-4 h-4" /> },
    { id: "games", label: "الألعاب التفاعلية", icon: <Gamepad2 className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleOpenPlanner();
            }}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 group"
          >
            <svg
              width="44"
              height="44"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0 transition-transform duration-200 group-hover:scale-105"
            >
              {/* Outer Navy Book Cover */}
              <path
                d="M9 21V50C17.5 47.8 25.5 49.5 32 56C38.5 49.5 46.5 47.8 55 50V21"
                stroke="#0f294a"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Inner Emerald Book Pages */}
              <path
                d="M14 19H19.5M14 19V45.5C20.5 44.5 26.5 46.2 32 51.2C37.5 46.2 43.5 44.5 50 45.5V19H44.5"
                stroke="#0e7a52"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Hourglass Top Cap */}
              <rect x="17" y="7" width="30" height="4.6" rx="2.3" fill="#0f294a" />
              {/* Hourglass Outline */}
              <path
                d="M21 11.6C21 20.5 28.8 24.5 29.2 29.2C29.4 31.8 21 36.2 21 44.8C24.8 46.2 28.5 48.2 32 51.2C35.5 48.2 39.2 46.2 43 44.8C43 36.2 34.6 31.8 34.8 29.2C35.2 24.5 43 20.5 43 11.6"
                stroke="#0f294a"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Upper Bulb Sand Wave */}
              <path
                d="M23.8 18.2C26.5 16.4 29.3 18.8 32 18.6C34.7 18.4 37.5 16.8 40.2 18.2C39 22.8 35.5 25.4 32 25.4C28.5 25.4 25 22.8 23.8 18.2Z"
                fill="#0f294a"
              />
              {/* Falling Sand Drops */}
              <circle cx="32" cy="30.6" r="1.4" fill="#0e7a52" />
              <circle cx="32" cy="34.4" r="1.4" fill="#0e7a52" />
              {/* Lower Bulb Structured Lesson Blocks */}
              <rect x="30.3" y="38.2" width="3.4" height="11.2" rx="1" fill="#0e7a52" />
              <path d="M24.2 39.4H28.8V41.5H23.6C23.7 40.7 23.9 40 24.2 39.4Z" fill="#0f294a" />
              <path d="M23.4 42.6H28.8V44.7H23.4Z" fill="#0f294a" />
              <path d="M24 45.8H28.8V47.7C26.9 47 25.3 46.4 24 45.8Z" fill="#0f294a" />
              <path d="M35.2 39.4H39.8C40.1 40 40.3 40.7 40.4 41.5H35.2V39.4Z" fill="#0e7a52" />
              <path d="M35.2 42.6H40.6V44.7H35.2V42.6Z" fill="#0e7a52" />
              <path d="M35.2 45.8H40C38.7 46.4 37.1 47 35.2 47.7V45.8Z" fill="#0e7a52" />
            </svg>
            <span className="flex flex-col leading-snug pt-0.5 whitespace-nowrap">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0f294a]">
                نَسَق
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-[#0e7a52]">
                مساعدك الذكي لتحضير دروسك
              </span>
            </span>
          </a>

          <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="التنقل الرئيسي">
            <button
              type="button"
              onClick={handleOpenPlanner}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                viewMode === "planner"
                  ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                  : "bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100 hover:border-teal-300"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>إعداد الدرس</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleOpenShowcase(activeTab === "cards" ? "smartboard" : activeTab)
              }
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                viewMode === "showcase" && activeTab !== "cards"
                  ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                  : "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100 hover:border-amber-300"
              }`}
            >
              <Presentation className="w-4 h-4 shrink-0" />
              <span>العرض التفاعلي</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenShowcase("cards")}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                viewMode === "showcase" && activeTab === "cards"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300"
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>بطاقات المفاهيم</span>
            </button>

            <button
              type="button"
              onClick={handleOpenLessonPlan}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                viewMode === "lessonplan"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                  : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300"
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>خطة الدرس</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {viewMode === "planner" && (
          <PlannerView
            plan={plan}
            onChange={setPlan}
            onOpenShowcase={() => handleOpenShowcase("smartboard")}
            onOpenConceptCards={() => handleOpenShowcase("cards")}
            onOpenLessonPlan={handleOpenLessonPlan}
            onReset={handleReset}
            onNotify={notify}
          />
        )}

        {viewMode === "showcase" && (
          <div className="space-y-5">
            {/* Showcase Section Tabs */}
            <div className="bg-white rounded-2xl border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist">
                {showcaseTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition whitespace-nowrap shrink-0 ${
                      activeTab === tab.id
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {plan.title && (
                <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 px-2">
                  <span className="font-bold text-slate-800">{plan.title}</span>
                  {plan.grade && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{plan.grade}</span>
                    </>
                  )}
                  {plan.subject && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{plan.subject}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {activeTab === "smartboard" && (
              <SmartboardView
                plan={plan}
                onChange={setPlan}
                imagesState={imagesState}
                boardRef={boardRef}
                onExportPng={() =>
                  void handleExportSection(boardRef, "smartboard", "#143324")
                }
                onExportPdf={() =>
                  void handleExportPdf(boardRef, "smartboard", "landscape", "#143324")
                }
              />
            )}

            {activeTab === "mindmap" && (
              <MindmapView
                plan={plan}
                imagesState={imagesState}
                mindmapRef={mindmapRef}
                onExportPng={() =>
                  void handleExportSection(mindmapRef, "mindmap", "#ffffff")
                }
                onExportPdf={() =>
                  void handleExportPdf(mindmapRef, "mindmap", "landscape", "#ffffff")
                }
              />
            )}

            {activeTab === "cards" && (
              <ConceptCardsView
                plan={plan}
                imagesState={imagesState}
                onNotify={notify}
              />
            )}

            {activeTab === "slides" && (
              <SlidesView
                plan={plan}
                imagesState={imagesState}
                slidesRef={slidesRef}
                onNotify={notify}
                onExportPng={() =>
                  void handleExportSection(slidesRef, "slides", "#ffffff")
                }
              />
            )}

            {activeTab === "video" && (
              <VideoSummaryView
                plan={plan}
                imagesState={imagesState}
                onNotify={notify}
              />
            )}

            {activeTab === "games" && <GamesView plan={plan} onNotify={notify} />}
          </div>
        )}

        {viewMode === "lessonplan" && (
          <LessonPlanView
            plan={plan}
            planRef={lessonPlanRef}
            onEdit={() => setViewMode("planner")}
            onExportPng={() =>
              void handleExportSection(lessonPlanRef, "lessonplan", "#ffffff")
            }
            onExportPdf={() =>
              void handleExportPdf(lessonPlanRef, "lessonplan", "portrait", "#ffffff")
            }
          />
        )}
      </main>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs sm:text-sm font-bold px-5 py-3 rounded-2xl shadow-xl border border-slate-700 max-w-[92vw] text-center anim-fade">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

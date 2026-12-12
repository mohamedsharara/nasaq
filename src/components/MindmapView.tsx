import React, { useState } from "react";
import {
  GitFork,
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Image as ImageIcon,
  FileDown,
  ChevronDown,
  ChevronLeft,
  Lightbulb,
  RefreshCw
} from "lucide-react";
import type { LessonPlan } from "../types/lesson";
import type { LessonImagesState } from "../hooks/useLessonImages";

interface MindmapViewProps {
  plan: LessonPlan;
  imagesState: LessonImagesState;
  mindmapRef: React.RefObject<HTMLDivElement | null>;
  onExportPng: () => void;
  onExportPdf: () => void;
}

type LayoutMode = "radial" | "tree";
type ThemeMode = "light" | "dark";

const BRANCH_PALETTES = [
  { stroke: "#4f46e5", bg: "#eef2ff", border: "#c7d2fe", text: "#312e81", darkBg: "#1e1b4b", darkBorder: "#4338ca" },
  { stroke: "#059669", bg: "#ecfdf5", border: "#a7f3d0", text: "#064e3b", darkBg: "#064e3b", darkBorder: "#059669" },
  { stroke: "#0284c7", bg: "#f0f9ff", border: "#bae6fd", text: "#0c4a6e", darkBg: "#0c4a6e", darkBorder: "#0284c7" },
  { stroke: "#d97706", bg: "#fffbeb", border: "#fde68a", text: "#78350f", darkBg: "#451a03", darkBorder: "#d97706" },
  { stroke: "#e11d48", bg: "#fff1f2", border: "#fecdd3", text: "#881337", darkBg: "#4c0519", darkBorder: "#e11d48" },
  { stroke: "#7c3aed", bg: "#f5f3ff", border: "#ddd6fe", text: "#4c1d95", darkBg: "#2e1065", darkBorder: "#7c3aed" }
];

export const MindmapView: React.FC<MindmapViewProps> = ({
  plan,
  imagesState,
  mindmapRef,
  onExportPng,
  onExportPdf
}) => {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("radial");
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [zoom, setZoom] = useState<number>(100);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setActiveNodeId(id);
  };

  // ONLY Lesson Concepts (no Objectives) + illustrative image for each concept
  const branches = plan.elements.map((el, idx) => ({
    id: el.id,
    category: `مفهوم ${idx + 1}`,
    title: el.title,
    summary: el.summary,
    example: el.example,
    image: imagesState.getSelectedImage(el.id),
    palette: BRANCH_PALETTES[idx % BRANCH_PALETTES.length]
  }));

  const centralImg = imagesState.getSelectedImage("scene-intro");

  const rightBranches = branches.filter((_, i) => i % 2 === 0);
  const leftBranches = branches.filter((_, i) => i % 2 === 1);

  const maxSideCount = Math.max(rightBranches.length, leftBranches.length, 1);
  const svgHeight = Math.max(600, maxSideCount * 215 + 110);
  const svgWidth = 1180;
  const centerX = svgWidth / 2;
  const centerY = svgHeight / 2;

  const isDark = themeMode === "dark";

  const computeYPositions = (count: number) => {
    if (count === 0) return [];
    if (count === 1) return [centerY];
    const topMargin = 105;
    const bottomMargin = svgHeight - 105;
    const step = (bottomMargin - topMargin) / (count - 1);
    return Array.from({ length: count }, (_, i) => topMargin + i * step);
  };

  const rightYs = computeYPositions(rightBranches.length);
  const leftYs = computeYPositions(leftBranches.length);

  return (
    <div className="space-y-4">
      {/* Mindmap Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setLayoutMode("radial")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                layoutMode === "radial"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>خريطة شعاعية</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("tree")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                layoutMode === "tree"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              <span>خريطة شجرية</span>
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setThemeMode("light")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                themeMode === "light" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              أكاديمي فاتح
            </button>
            <button
              type="button"
              onClick={() => setThemeMode("dark")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                themeMode === "dark" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              تباين داكن
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(70, z - 10))}
              aria-label="تصغير"
              className="p-1 text-slate-600 hover:text-slate-900"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold font-mono-num text-slate-700 min-w-[42px] text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(130, z + 10))}
              aria-label="تكبير"
              className="p-1 text-slate-600 hover:text-slate-900"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              aria-label="إعادة ضبط الحجم"
              className="p-1 text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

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
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>حفظ صورة</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>حفظ PDF</span>
          </button>
        </div>
      </div>

      {/* Visual Mindmap Stage (Concepts + Illustrative Images Only) */}
      <div
        ref={mindmapRef}
        className={`rounded-3xl border p-6 sm:p-8 overflow-x-auto custom-scroll transition-colors ${
          isDark
            ? "bg-slate-950 border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
        style={{
          backgroundImage: isDark
            ? "radial-gradient(rgba(148,163,184,0.12) 1px, transparent 1px)"
            : "radial-gradient(rgba(15,23,42,0.06) 1px, transparent 1px)",
          backgroundSize: "22px 22px"
        }}
      >
        <div
          className="mx-auto transition-transform origin-top"
          style={{ transform: `scale(${zoom / 100})` }}
        >
          <div className="text-center mb-5 space-y-1">
            <div
              className={`text-xs font-semibold flex items-center justify-center gap-2 ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              <span>خريطة مفاهيم الدرس المصورة</span>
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
            <h2 className="text-xl sm:text-2xl font-extrabold">{plan.title || "موضوع الدرس"}</h2>
          </div>

          {branches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
              أضف مفاهيم الدرس لتظهر في الخريطة الذهنية المصورة.
            </div>
          ) : layoutMode === "radial" ? (
            <div className="relative mx-auto" style={{ width: `${svgWidth}px`, height: `${svgHeight}px` }}>
              <svg
                width={svgWidth}
                height={svgHeight}
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="absolute inset-0 pointer-events-none"
              >
                {rightBranches.map((b, i) => {
                  const targetX = centerX + 205;
                  const targetY = rightYs[i];
                  const c1x = centerX + 115;
                  const c2x = targetX - 75;
                  const isHighlighted = activeNodeId === b.id;
                  return (
                    <g key={b.id}>
                      <path
                        d={`M ${centerX + 110} ${centerY} C ${c1x} ${centerY}, ${c2x} ${targetY}, ${targetX} ${targetY}`}
                        fill="none"
                        stroke={b.palette.stroke}
                        strokeWidth={isHighlighted ? 4 : 2.8}
                        strokeOpacity={isHighlighted ? 1 : 0.8}
                      />
                      <circle cx={targetX} cy={targetY} r={5} fill={b.palette.stroke} />
                    </g>
                  );
                })}

                {leftBranches.map((b, i) => {
                  const targetX = centerX - 205;
                  const targetY = leftYs[i];
                  const c1x = centerX - 115;
                  const c2x = targetX + 75;
                  const isHighlighted = activeNodeId === b.id;
                  return (
                    <g key={b.id}>
                      <path
                        d={`M ${centerX - 110} ${centerY} C ${c1x} ${centerY}, ${c2x} ${targetY}, ${targetX} ${targetY}`}
                        fill="none"
                        stroke={b.palette.stroke}
                        strokeWidth={isHighlighted ? 4 : 2.8}
                        strokeOpacity={isHighlighted ? 1 : 0.8}
                      />
                      <circle cx={targetX} cy={targetY} r={5} fill={b.palette.stroke} />
                    </g>
                  );
                })}
              </svg>

              {/* Central Core Node with Lesson Illustration */}
              <div
                style={{
                  left: `${centerX}px`,
                  top: `${centerY}px`,
                  transform: "translate(-50%, -50%)",
                  width: "228px"
                }}
                className="absolute z-10 rounded-3xl bg-indigo-600 text-white overflow-hidden text-center shadow-lg border-4 border-indigo-200/40"
              >
                {centralImg.url && (
                  <div className="h-24 w-full bg-indigo-900 relative overflow-hidden">
                    <img
                      src={centralImg.url}
                      alt={plan.title}
                      referrerPolicy="no-referrer"
                      onError={() => imagesState.markBroken(centralImg.url)}
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-indigo-600 via-indigo-600/20 to-transparent" />
                  </div>
                )}
                <div className="px-4 py-3.5">
                  <div className="text-[11px] font-semibold text-indigo-200 mb-0.5">الموضوع الرئيسي</div>
                  <div className="text-sm sm:text-base font-extrabold leading-snug">
                    {plan.title || "عنوان الدرس"}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-indigo-400/40 text-[11px] text-indigo-100 font-mono-num">
                    {branches.length} مفاهيم أساسية
                  </div>
                </div>
              </div>

              {/* Right Concept Nodes with Illustrative Images */}
              {rightBranches.map((b, i) => {
                const y = rightYs[i];
                const isCollapsed = Boolean(collapsedIds[b.id]);
                return (
                  <div
                    key={b.id}
                    style={{
                      left: `${centerX + 215}px`,
                      top: `${y}px`,
                      transform: "translateY(-50%)",
                      width: "355px",
                      backgroundColor: isDark ? b.palette.darkBg : b.palette.bg,
                      borderColor: isDark ? b.palette.darkBorder : b.palette.border,
                      color: isDark ? "#f8fafc" : b.palette.text
                    }}
                    className="absolute z-10 rounded-2xl border overflow-hidden shadow-xs transition"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCollapse(b.id)}
                      className="w-full text-right flex items-center gap-3 p-3"
                    >
                      {b.image.url && (
                        <div className="w-16 h-14 rounded-xl overflow-hidden bg-slate-200 shrink-0">
                          <img
                            src={b.image.url}
                            alt={b.title}
                            referrerPolicy="no-referrer"
                            onError={() => imagesState.markBroken(b.image.url)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold opacity-75">{b.category}</div>
                        <div className="text-xs sm:text-sm font-extrabold truncate">{b.title}</div>
                      </div>
                      {isCollapsed ? (
                        <ChevronLeft className="w-4 h-4 shrink-0 opacity-70" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
                      )}
                    </button>
                    {!isCollapsed && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-black/10 space-y-1.5 text-xs leading-relaxed opacity-90">
                        <p className="line-clamp-2">{b.summary}</p>
                        {b.example && (
                          <p className="font-semibold flex items-start gap-1.5 opacity-95">
                            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">مثال: {b.example}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Left Concept Nodes with Illustrative Images */}
              {leftBranches.map((b, i) => {
                const y = leftYs[i];
                const isCollapsed = Boolean(collapsedIds[b.id]);
                return (
                  <div
                    key={b.id}
                    style={{
                      left: `${centerX - 215 - 355}px`,
                      top: `${y}px`,
                      transform: "translateY(-50%)",
                      width: "355px",
                      backgroundColor: isDark ? b.palette.darkBg : b.palette.bg,
                      borderColor: isDark ? b.palette.darkBorder : b.palette.border,
                      color: isDark ? "#f8fafc" : b.palette.text
                    }}
                    className="absolute z-10 rounded-2xl border overflow-hidden shadow-xs transition"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCollapse(b.id)}
                      className="w-full text-right flex items-center gap-3 p-3"
                    >
                      {b.image.url && (
                        <div className="w-16 h-14 rounded-xl overflow-hidden bg-slate-200 shrink-0">
                          <img
                            src={b.image.url}
                            alt={b.title}
                            referrerPolicy="no-referrer"
                            onError={() => imagesState.markBroken(b.image.url)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold opacity-75">{b.category}</div>
                        <div className="text-xs sm:text-sm font-extrabold truncate">{b.title}</div>
                      </div>
                      {isCollapsed ? (
                        <ChevronLeft className="w-4 h-4 shrink-0 opacity-70" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
                      )}
                    </button>
                    {!isCollapsed && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-black/10 space-y-1.5 text-xs leading-relaxed opacity-90">
                        <p className="line-clamp-2">{b.summary}</p>
                        {b.example && (
                          <p className="font-semibold flex items-start gap-1.5 opacity-95">
                            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">مثال: {b.example}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Hierarchical Tree Mind Map with Illustrative Images */
            <div className="flex flex-col items-center space-y-6 max-w-6xl mx-auto">
              <div className="rounded-2xl bg-indigo-600 text-white overflow-hidden text-center shadow-md max-w-sm w-full">
                {centralImg.url && (
                  <div className="h-28 w-full bg-indigo-900 relative">
                    <img
                      src={centralImg.url}
                      alt={plan.title}
                      referrerPolicy="no-referrer"
                      onError={() => imagesState.markBroken(centralImg.url)}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-indigo-600 via-transparent to-transparent" />
                  </div>
                )}
                <div className="px-6 py-3.5">
                  <div className="text-[11px] font-semibold text-indigo-200 mb-0.5">موضوع الدرس</div>
                  <div className="text-lg font-extrabold">{plan.title || "الدرس"}</div>
                </div>
              </div>

              <div className="w-full flex flex-col items-center">
                <div className={`w-0.5 h-6 ${isDark ? "bg-slate-700" : "bg-slate-300"}`} />
                <div className={`w-4/5 h-0.5 ${isDark ? "bg-slate-700" : "bg-slate-300"}`} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full">
                {branches.map((b) => {
                  const isCollapsed = Boolean(collapsedIds[b.id]);
                  return (
                    <div
                      key={b.id}
                      style={{
                        backgroundColor: isDark ? b.palette.darkBg : b.palette.bg,
                        borderColor: isDark ? b.palette.darkBorder : b.palette.border,
                        color: isDark ? "#f8fafc" : b.palette.text
                      }}
                      className="rounded-2xl border overflow-hidden flex flex-col"
                    >
                      {b.image.url && (
                        <div className="aspect-[16/9] w-full bg-slate-200 overflow-hidden">
                          <img
                            src={b.image.url}
                            alt={b.title}
                            referrerPolicy="no-referrer"
                            onError={() => imagesState.markBroken(b.image.url)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleCollapse(b.id)}
                        className="w-full text-right flex items-center justify-between gap-2 p-4"
                      >
                        <div>
                          <div className="text-[11px] font-bold opacity-75">{b.category}</div>
                          <div className="text-sm font-extrabold">{b.title}</div>
                        </div>
                        {isCollapsed ? (
                          <ChevronLeft className="w-4 h-4 shrink-0 opacity-70" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
                        )}
                      </button>

                      {!isCollapsed && (
                        <div className="px-4 pb-4 pt-2 border-t border-black/10 space-y-2 text-xs sm:text-sm leading-relaxed opacity-90">
                          <p>{b.summary}</p>
                          {b.example && (
                            <p className="text-xs font-semibold flex items-start gap-1.5">
                              <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>مثال: {b.example}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from "react";
import {
  PenTool,
  Highlighter,
  Eraser,
  MousePointer,
  Undo2,
  Trash2,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  CheckSquare,
  Square,
  ZoomIn,
  X,
  Image as ImageIcon,
  FileDown,
  MessageSquarePlus,
  Lightbulb
} from "lucide-react";
import type { LessonElement, LessonPlan } from "../types/lesson";
import type { LessonImagesState } from "../hooks/useLessonImages";

interface SmartboardViewProps {
  plan: LessonPlan;
  onChange: (updated: LessonPlan) => void;
  imagesState: LessonImagesState;
  boardRef: React.RefObject<HTMLDivElement | null>;
  onExportPng: () => void;
  onExportPdf: () => void;
}

type ToolMode = "interact" | "pen" | "highlighter" | "eraser";

interface Stroke {
  mode: Exclude<ToolMode, "interact">;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

const CHALK_COLORS = [
  { hex: "#ffffff", label: "أبيض" },
  { hex: "#fde047", label: "أصفر" },
  { hex: "#38bdf8", label: "سماوي" },
  { hex: "#4ade80", label: "زمردي" },
  { hex: "#fb7185", label: "مرجاني" }
];

function playSoftBellChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.9);
  } catch {
    // Ignore audio block
  }
}

export const SmartboardView: React.FC<SmartboardViewProps> = ({
  plan,
  onChange,
  imagesState,
  boardRef,
  onExportPng,
  onExportPdf
}) => {
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [toolMode, setToolMode] = useState<ToolMode>("interact");
  const [chalkColor, setChalkColor] = useState<string>("#fde047");
  const [lineWidth, setLineWidth] = useState<number>(3);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const isDrawingRef = useRef(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [showBoardImages, setShowBoardImages] = useState(true);
  const [showObjectivesDrawer, setShowObjectivesDrawer] = useState(false);

  // Progressive reveal
  const [stepByStep, setStepByStep] = useState(false);
  const [revealedCount, setRevealedCount] = useState<number>(Math.max(1, plan.elements.length));

  // Concept spotlight
  const [spotlightConcept, setSpotlightConcept] = useState<LessonElement | null>(null);

  // Live chalk note on board
  const [liveChalkNote, setLiveChalkNote] = useState("");
  const [showNotePad, setShowNotePad] = useState(false);

  // Classroom timer
  const [timerSeconds, setTimerSeconds] = useState(180);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    setRevealedCount(stepByStep ? 1 : plan.elements.length);
  }, [plan.elements.length, stepByStep]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playSoftBellChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const redrawCanvas = (allStrokes: Stroke[], currentStroke: Stroke | null = null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const drawOne = (s: Stroke) => {
      if (s.points.length < 2) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (s.mode === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = s.width * 6;
      } else if (s.mode === "highlighter") {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width * 5;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
      }

      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    };

    allStrokes.forEach(drawOne);
    if (currentStroke) drawOne(currentStroke);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const board = boardRef.current;
    if (!canvas || !board) return;

    const syncSize = () => {
      const rect = board.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
          canvas.width = Math.round(rect.width);
          canvas.height = Math.round(rect.height);
          redrawCanvas(strokes);
        }
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(board);
    return () => observer.disconnect();
  }, [boardRef, strokes, plan.elements.length, showAnswer, showNotePad, showBoardImages, showObjectivesDrawer]);

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (toolMode === "interact") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getRelativePoint(e);
    activeStrokeRef.current = {
      mode: toolMode,
      color: chalkColor,
      width: lineWidth,
      points: [pt]
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getRelativePoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawCanvas(strokes, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished.points.length >= 2) {
      const next = [...strokes, finished];
      setStrokes(next);
      redrawCanvas(next);
    }
  };

  const toggleFullscreen = async () => {
    const el = fullscreenContainerRef.current;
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

  const toggleObjectiveAchieved = (objId: string) => {
    onChange({
      ...plan,
      objectives: plan.objectives.map((o) =>
        o.id === objId ? { ...o, achieved: !o.achieved } : o
      )
    });
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const visibleElements = stepByStep
    ? plan.elements.slice(0, Math.min(revealedCount, plan.elements.length))
    : plan.elements;

  const achievedCount = plan.objectives.filter((o) => o.achieved).length;

  return (
    <div
      ref={fullscreenContainerRef}
      className={`space-y-4 ${isFullscreen ? "bg-slate-950 p-4 overflow-y-auto" : ""}`}
    >
      {/* Smartboard Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        {/* Chalk & Annotation Tools */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setToolMode("interact")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                toolMode === "interact"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>تفاعل</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("pen")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                toolMode === "pen"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>قلم</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("highlighter")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                toolMode === "highlighter"
                  ? "bg-amber-500 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>تظليل</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("eraser")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                toolMode === "eraser"
                  ? "bg-rose-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>ممحاة</span>
            </button>
          </div>

          <div className="flex items-center gap-1 px-1.5">
            {CHALK_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                aria-label={c.label}
                onClick={() => {
                  setChalkColor(c.hex);
                  if (toolMode === "interact" || toolMode === "eraser") setToolMode("pen");
                }}
                style={{ backgroundColor: c.hex }}
                className={`w-5 h-5 rounded-full border-2 transition ${
                  chalkColor === c.hex ? "border-slate-900 scale-110" : "border-slate-300"
                }`}
              />
            ))}
          </div>

          <select
            aria-label="سُمك القلم"
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-700 outline-none"
          >
            <option value={2}>رفيع</option>
            <option value={3}>متوسط</option>
            <option value={6}>عريض</option>
          </select>

          <button
            type="button"
            onClick={() => {
              const next = strokes.slice(0, -1);
              setStrokes(next);
              redrawCanvas(next);
            }}
            disabled={strokes.length === 0}
            title="تراجع"
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStrokes([]);
              redrawCanvas([]);
            }}
            disabled={strokes.length === 0}
            title="مسح الرسم"
            className="p-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Classroom Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Timer */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <Timer className="w-3.5 h-3.5 text-indigo-600" />
            <span
              className={`font-mono-num text-xs font-bold min-w-[44px] text-center ${
                timerSeconds === 0 ? "text-rose-600" : "text-slate-900"
              }`}
            >
              {formatTimer(timerSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? "إيقاف المؤقت" : "تشغيل المؤقت"}
              className="p-1 rounded hover:bg-white text-slate-700"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(180);
              }}
              aria-label="إعادة ضبط المؤقت"
              className="p-1 rounded hover:bg-white text-slate-600"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBoardImages((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition whitespace-nowrap ${
              showBoardImages
                ? "bg-indigo-50 border-indigo-300 text-indigo-800"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{showBoardImages ? "الصور مفعلة" : "إظهار الصور"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !stepByStep;
              setStepByStep(next);
              setRevealedCount(next ? 1 : plan.elements.length);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition whitespace-nowrap ${
              stepByStep
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {stepByStep ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>كشف تدريجي</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotePad((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition whitespace-nowrap ${
              showNotePad
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>ملاحظة</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap"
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

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-3 py-2 transition whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? "إنهاء" : "ملء الشاشة"}</span>
          </button>
        </div>
      </div>

      {/* Simplified & Clear Chalkboard Surface */}
      <div
        ref={boardRef}
        className="relative rounded-3xl bg-[#143324] text-stone-50 p-6 sm:p-8 border-[10px] border-[#6b3f1d] shadow-xl overflow-hidden select-none"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.04) 0%, transparent 55%)"
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 w-full h-full z-20 touch-none ${
            toolMode === "interact" ? "pointer-events-none" : "pointer-events-auto cursor-crosshair"
          }`}
        />

        <div className="relative z-10 space-y-6">
          {/* Clean, Uncluttered Header */}
          <div className="border-b border-emerald-200/20 pb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-200/90 font-semibold">
                {plan.subject && <span>{plan.subject}</span>}
                {plan.subject && plan.grade && <span aria-hidden="true">·</span>}
                {plan.grade && <span>{plan.grade}</span>}
                {plan.date && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{plan.date}</span>
                  </>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                {plan.title || "عنوان الدرس"}
              </h2>
            </div>

            {plan.objectives.length > 0 && (
              <button
                type="button"
                onClick={() => setShowObjectivesDrawer((v) => !v)}
                className="rounded-xl bg-[#10291d] hover:bg-[#19402d] border border-emerald-200/25 px-3.5 py-2 text-xs font-bold text-emerald-100 transition font-mono-num"
              >
                أهداف الدرس ({achievedCount}/{plan.objectives.length}) {showObjectivesDrawer ? "▲" : "▼"}
              </button>
            )}
          </div>

          {/* Collapsible Objectives Strip (keeps board clean!) */}
          {showObjectivesDrawer && plan.objectives.length > 0 && (
            <div className="rounded-2xl bg-[#10291d] border border-emerald-200/20 p-4 grid grid-cols-1 md:grid-cols-2 gap-2 anim-fade">
              {plan.objectives.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => toggleObjectiveAchieved(obj.id)}
                  className="text-right flex items-start gap-2.5 rounded-xl px-2.5 py-1.5 hover:bg-white/5 transition"
                >
                  {obj.achieved ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-emerald-200/60 shrink-0 mt-0.5" />
                  )}
                  <span
                    className={`text-xs sm:text-sm ${
                      obj.achieved ? "line-through text-emerald-200/60" : "text-stone-100"
                    }`}
                  >
                    {obj.text}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Short Lesson Idea + Live Chalk Note */}
          {(plan.notes || showNotePad) && (
            <div className="space-y-3">
              {plan.notes && (
                <p className="text-sm sm:text-base text-emerald-50/95 leading-relaxed max-w-4xl">
                  {plan.notes}
                </p>
              )}

              {showNotePad && (
                <div className="rounded-2xl bg-[#0e241a] border border-amber-300/35 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-200">
                    <span>ملاحظة سريعة من المعلم</span>
                    <button
                      type="button"
                      onClick={() => setLiveChalkNote("")}
                      className="text-emerald-200/70 hover:text-white"
                    >
                      مسح
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={liveChalkNote}
                    onChange={(e) => setLiveChalkNote(e.target.value)}
                    placeholder="اكتب مثالاً إضافياً أو نقطة مهمة للطلاب..."
                    className="w-full rounded-xl bg-white/5 border border-emerald-200/20 px-3 py-2 text-sm text-amber-100 placeholder:text-emerald-200/40 outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* Simplified Concepts Grid with Examples & Illustrative Images */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-amber-200">
                أفكار الدرس مع الأمثلة والصور (اضغط للتكبير)
              </h3>
              {stepByStep && revealedCount < plan.elements.length && (
                <button
                  type="button"
                  onClick={() => setRevealedCount((c) => Math.min(plan.elements.length, c + 1))}
                  className="rounded-xl bg-amber-300 hover:bg-amber-200 text-stone-950 text-xs font-extrabold px-3.5 py-1.5 transition"
                >
                  التالي ({revealedCount}/{plan.elements.length})
                </button>
              )}
            </div>

            {visibleElements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-emerald-200/25 p-6 text-center text-sm text-emerald-100/70">
                أضف مفاهيم الدرس لتظهر على السبورة بشكل مبسط مع الأمثلة والصور.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleElements.map((el, idx) => {
                  const img = imagesState.getSelectedImage(el.id);
                  return (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => setSpotlightConcept(el)}
                      className="text-right group rounded-2xl bg-[#102b1f] hover:bg-[#19422f] border border-emerald-200/20 hover:border-amber-300/50 overflow-hidden flex flex-col transition anim-fade"
                    >
                      {showBoardImages && img.url && (
                        <div className="aspect-[16/9] w-full bg-[#0b1f16] overflow-hidden relative">
                          <img
                            src={img.url}
                            alt={el.title}
                            referrerPolicy="no-referrer"
                            onError={() => imagesState.markBroken(img.url)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#102b1f] via-transparent to-transparent" />
                        </div>
                      )}

                      <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between w-full">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-amber-300/20 text-amber-200 text-xs font-extrabold font-mono-num flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <h4 className="text-sm sm:text-base font-extrabold text-white truncate">
                                {el.title}
                              </h4>
                            </div>
                            <ZoomIn className="w-4 h-4 text-emerald-200/50 group-hover:text-amber-200 shrink-0" />
                          </div>
                          <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
                            {el.summary}
                          </p>
                        </div>

                        {el.example && (
                          <div className="rounded-xl bg-[#0c2118] border border-emerald-300/20 px-3 py-2 text-xs text-amber-100 leading-relaxed flex items-start gap-2">
                            <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-amber-200">مثال: </strong>
                              {el.example}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Simple Quick Evaluation Question */}
          <div className="rounded-2xl bg-[#1b4632] border border-amber-300/35 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-amber-200">
                سؤال التقويم السريع
              </span>
              <button
                type="button"
                onClick={() => setShowAnswer((s) => !s)}
                className="rounded-xl bg-amber-300 hover:bg-amber-200 text-stone-950 text-xs font-extrabold px-4 py-1.5 transition"
              >
                {showAnswer ? "إخفاء الإجابة" : "إظهار الإجابة"}
              </button>
            </div>
            <p className="text-sm sm:text-base font-bold text-white leading-relaxed">
              {plan.assessment.question ||
                `اذكر مثالاً يوضح ما تعلمته اليوم في درس "${plan.title}".`}
            </p>
            {showAnswer && (
              <div className="rounded-xl bg-[#0e261b] border border-emerald-300/35 p-3.5 text-xs sm:text-sm text-emerald-100 leading-relaxed anim-fade">
                <strong className="text-amber-200">الإجابة النموذجية: </strong>
                {plan.assessment.answer || "يربط الطالب المفهوم بمثال صحيح."}
              </div>
            )}
          </div>
        </div>

        {/* Concept Spotlight Overlay with Image & Example */}
        {spotlightConcept && (
          <div
            className="absolute inset-0 z-30 bg-[#0b1f16]/90 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
            onClick={() => setSpotlightConcept(null)}
          >
            <div
              className="max-w-3xl w-full rounded-3xl bg-[#163828] border-2 border-amber-300/60 overflow-hidden shadow-2xl anim-zoom"
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const spotImg = imagesState.getSelectedImage(spotlightConcept.id);
                return spotImg.url ? (
                  <div className="aspect-[21/9] w-full bg-[#0b1f16] relative">
                    <img
                      src={spotImg.url}
                      alt={spotlightConcept.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#163828] via-transparent to-transparent" />
                  </div>
                ) : null;
              })()}

              <div className="p-6 sm:p-8 space-y-4">
                <div className="flex items-start justify-between gap-4 border-b border-emerald-200/20 pb-3">
                  <div>
                    <span className="text-xs font-bold text-amber-200">شرح مبسط للمفهوم</span>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                      {spotlightConcept.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpotlightConcept(null)}
                    className="rounded-xl bg-white/10 hover:bg-white/20 text-white p-2 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-base sm:text-lg text-emerald-50 leading-loose">
                  {spotlightConcept.summary}
                </p>

                {spotlightConcept.example && (
                  <div className="rounded-2xl bg-[#0e261b] border border-amber-300/35 p-4 text-sm sm:text-base text-amber-100 leading-relaxed flex items-start gap-2.5">
                    <Lightbulb className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-amber-200">مثال تطبيقي: </strong>
                      {spotlightConcept.example}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

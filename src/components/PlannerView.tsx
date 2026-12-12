import React, { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import {
  FileText,
  Upload,
  Plus,
  Trash2,
  Sparkles,
  Play,
  ClipboardList,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Target,
  Layers,
  LayoutGrid,
  ImagePlus
} from "lucide-react";
import type { LessonElement, LessonObjective, LessonPlan } from "../types/lesson";
import { QUICK_LESSONS, presetToLessonPlan } from "../data/presets";
import { extractSupportingFiles } from "../utils/supportingFiles";

interface PlannerViewProps {
  plan: LessonPlan;
  onChange: (updated: LessonPlan) => void;
  onOpenShowcase: () => void;
  onOpenConceptCards: () => void;
  onOpenLessonPlan: () => void;
  onReset: () => void;
  onNotify: (msg: string) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

function readFileAsBase64(file: File): Promise<{ dataUrl: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const idx = dataUrl.indexOf("base64,");
      const base64 = idx >= 0 ? dataUrl.slice(idx + 7) : "";
      resolve({ dataUrl, base64 });
    };
    reader.onerror = () => reject(new Error("تعذر قراءة الملف من الجهاز."));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("تعذر قراءة النص من الملف."));
    reader.readAsText(file, "UTF-8");
  });
}

async function extractDocxTextClientSide(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const xmlFiles = [
    "word/document.xml",
    "word/header1.xml",
    "word/header2.xml",
    "word/footer1.xml"
  ];
  const lines: string[] = [];
  for (const name of xmlFiles) {
    const entry = zip.file(name);
    if (!entry) continue;
    const xml = await entry.async("string");
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, "text/xml");
    const paragraphs = Array.from(doc.getElementsByTagName("*")).filter((el) =>
      /^(w:p|p)$/i.test(el.nodeName)
    );
    for (const p of paragraphs) {
      const text = Array.from(p.getElementsByTagName("*"))
        .filter((child) => /^(w:t|w:delText|t)$/i.test(child.nodeName))
        .map((n) => n.textContent || "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (text) lines.push(text);
    }
  }
  return Array.from(new Set(lines)).join("\n");
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  plan,
  onChange,
  onOpenShowcase,
  onOpenConceptCards,
  onOpenLessonPlan,
  onReset,
  onNotify
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const supportingInputRef = useRef<HTMLInputElement | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isProcessingSupporting, setIsProcessingSupporting] = useState(false);
  const [extractStatus, setExtractStatus] = useState<{
    kind: "idle" | "loading" | "success" | "error";
    message: string;
  }>({ kind: "idle", message: "" });
  const [retryCountdown, setRetryCountdown] = useState<number>(0);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  const [newObjectiveText, setNewObjectiveText] = useState("");
  const [newConceptTitle, setNewConceptTitle] = useState("");

  const updateField = <K extends keyof LessonPlan>(field: K, value: LessonPlan[K]) => {
    onChange({ ...plan, [field]: value });
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = QUICK_LESSONS.find((item) => item.id === presetId);
    if (!preset) return;
    onChange(presetToLessonPlan(preset));
    setExtractStatus({
      kind: "success",
      message: `تم تحميل درس "${preset.title}" بكامل أهدافه ومفاهيمه.`
    });
    onNotify(`تم تحميل درس "${preset.title}".`);
  };

  const processLessonFile = async (file: File) => {
    lastFileRef.current = file;
    setRetryCountdown(0);
    setIsExtracting(true);
    setExtractStatus({
      kind: "loading",
      message: `جاري قراءة وتحليل "${file.name}" لاستخراج العنوان والصف والمادة والأهداف والمفاهيم...`
    });

    try {
      const isImage =
        file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const isDocx =
        /\.docx$/i.test(file.name) ||
        file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const isPlainText = /\.(txt|md|csv|json)$/i.test(file.name) || file.type.startsWith("text/");

      const { dataUrl, base64 } = await readFileAsBase64(file);
      let textContent = "";

      if (isDocx) {
        try {
          textContent = await extractDocxTextClientSide(file);
        } catch {
          // Server will also attempt JSZip extraction
        }
      } else if (isPlainText) {
        textContent = await readFileAsText(file);
      }

      const response = await fetch("/api/extract-lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType:
            file.type ||
            (isPdf
              ? "application/pdf"
              : isDocx
              ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              : "text/plain"),
          base64Data: isImage || isPdf || (isDocx && !textContent) ? base64 : undefined,
          textContent: textContent || undefined
        })
      });

      const rawBody = await response.text();
      let payload: {
        ok?: boolean;
        error?: string;
        retryAfterSeconds?: number;
        extracted?: {
          title?: string;
          grade?: string;
          subject?: string;
          notes?: string;
          objectives?: string[];
          elements?: Array<{ title?: string; summary?: string; example?: string; imageQuery?: string }>;
          activeStrategies?: string[];
          teachingTools?: string[];
          skills?: string[];
          values?: string[];
          issues?: string[];
          assessment?: { question?: string; answer?: string };
        };
      } = {};
      try {
        payload = JSON.parse(rawBody);
      } catch {
        // Non-JSON upstream error
      }

      if (!response.ok || !payload.ok || !payload.extracted) {
        if (payload.retryAfterSeconds && payload.retryAfterSeconds > 0) {
          setRetryCountdown(payload.retryAfterSeconds);
        } else if (response.status === 429) {
          setRetryCountdown(20);
        }
        if (response.status === 413) {
          throw new Error("حجم ملف الدرس كبير جداً (الحد الأقصى ~18 ميجابايت). يرجى ضغط الملف أو تقليل صفحاته.");
        }
        throw new Error(payload.error || "تعذر استخراج بيانات الدرس من الملف، يرجى إعادة المحاولة.");
      }

      const ext = payload.extracted;
      const cleanObjectives: LessonObjective[] = (ext.objectives || [])
        .map((t) => String(t || "").trim())
        .filter(Boolean)
        .map((text, idx) => ({
          id: `obj-${Date.now()}-${idx}`,
          text,
          achieved: false
        }));

      const cleanElements: LessonElement[] = (ext.elements || [])
        .filter((e) => e && e.title)
        .map((e, idx) => ({
          id: `el-${Date.now()}-${idx}`,
          title: String(e.title).trim(),
          summary: String(e.summary || "").trim(),
          example: String(e.example || "").trim(),
          imageQuery: String(e.imageQuery || e.title || "").trim()
        }));

      const updatedPlan: LessonPlan = {
        ...plan,
        title: ext.title?.trim() || plan.title || file.name.replace(/\.[^.]+$/, ""),
        grade: ext.grade?.trim() || plan.grade,
        subject: ext.subject?.trim() || plan.subject,
        notes: ext.notes?.trim() || plan.notes,
        objectives: cleanObjectives.length > 0 ? cleanObjectives : plan.objectives,
        elements: cleanElements.length > 0 ? cleanElements : plan.elements,
        activeStrategies:
          Array.isArray(ext.activeStrategies) && ext.activeStrategies.length > 0
            ? ext.activeStrategies
            : plan.activeStrategies,
        teachingTools:
          Array.isArray(ext.teachingTools) && ext.teachingTools.length > 0
            ? ext.teachingTools
            : plan.teachingTools,
        skills:
          Array.isArray(ext.skills) && ext.skills.length > 0
            ? ext.skills
            : plan.skills,
        values:
          Array.isArray(ext.values) && ext.values.length > 0
            ? ext.values
            : plan.values,
        issues:
          Array.isArray(ext.issues) && ext.issues.length > 0
            ? ext.issues
            : plan.issues,
        assessment: {
          question: ext.assessment?.question?.trim() || plan.assessment.question,
          answer: ext.assessment?.answer?.trim() || plan.assessment.answer
        },
        attachment: {
          name: file.name,
          size: file.size,
          type: file.type || "ملف درس",
          dataUrl: isImage ? dataUrl : undefined,
          extracted: true
        }
      };

      onChange(updatedPlan);
      setExtractStatus({
        kind: "success",
        message: `تم الاستخراج بنجاح: "${updatedPlan.title}" · ${updatedPlan.grade || "الصف"} · ${updatedPlan.subject || "المادة"} · ${updatedPlan.objectives.length} أهداف · ${updatedPlan.elements.length} مفاهيم.`
      });
      onNotify("تم استخراج عنوان الدرس والصف والمادة والأهداف والمفاهيم بنجاح.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء تحليل الملف.";
      setExtractStatus({ kind: "error", message: msg });
      onNotify(msg);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSupportingFilesUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsProcessingSupporting(true);
    try {
      const { assets, extractedTexts } = await extractSupportingFiles(files, "auto");
      if (assets.length === 0 && extractedTexts.length === 0) {
        onNotify("لم يتم العثور على صور داخل الملفات المختارة. أرفق صوراً أو ملف PDF أو Word يحتوي على صور.");
        return;
      }

      const existing = plan.supportingAssets || [];
      const nextNotes =
        !plan.notes.trim() && extractedTexts.length > 0
          ? extractedTexts.join("\n\n").slice(0, 1200)
          : plan.notes;

      onChange({
        ...plan,
        notes: nextNotes,
        supportingAssets: [...existing, ...assets]
      });

      if (assets.length > 0) {
        onNotify(`تم دمج ${assets.length} صور من الملفات المساعدة في محاور وعرض الدرس تلقائياً.`);
      } else {
        onNotify("تم دمج النص المستخرج من الملف المساعد في ملخص الدرس.");
      }
    } catch {
      onNotify("تعذر معالجة بعض الملفات المساعدة، تأكد من صيغة الملف.");
    } finally {
      setIsProcessingSupporting(false);
    }
  };

  const updateSupportingAssignment = (assetId: string, assignedTo: string) => {
    updateField(
      "supportingAssets",
      (plan.supportingAssets || []).map((a) =>
        a.id === assetId ? { ...a, assignedTo } : a
      )
    );
  };

  const removeSupportingAsset = (assetId: string) => {
    updateField(
      "supportingAssets",
      (plan.supportingAssets || []).filter((a) => a.id !== assetId)
    );
  };

  const addObjective = () => {
    const text = newObjectiveText.trim();
    if (!text) return;
    updateField("objectives", [
      ...plan.objectives,
      { id: `obj-${Date.now()}`, text, achieved: false }
    ]);
    setNewObjectiveText("");
  };

  const updateObjective = (id: string, text: string) => {
    updateField(
      "objectives",
      plan.objectives.map((o) => (o.id === id ? { ...o, text } : o))
    );
  };

  const removeObjective = (id: string) => {
    updateField(
      "objectives",
      plan.objectives.filter((o) => o.id !== id)
    );
  };

  const addConcept = () => {
    const title = newConceptTitle.trim();
    if (!title) {
      onNotify("اكتب اسم المفهوم أولاً.");
      return;
    }
    updateField("elements", [
      ...plan.elements,
      {
        id: `el-${Date.now()}`,
        title,
        summary: `شرح وتوضيح مفهوم (${title}) وربطه بأهداف الدرس.`,
        imageQuery: title
      }
    ]);
    setNewConceptTitle("");
  };

  const updateConcept = (id: string, field: keyof LessonElement, value: string) => {
    updateField(
      "elements",
      plan.elements.map((el) => (el.id === id ? { ...el, [field]: value } : el))
    );
  };

  const removeConcept = (id: string) => {
    updateField(
      "elements",
      plan.elements.filter((el) => el.id !== id)
    );
  };

  const autoSuggestStrategiesAndAssessment = () => {
    const title = plan.title || "موضوع الدرس";
    const firstConcept = plan.elements[0]?.title || title;
    onChange({
      ...plan,
      activeStrategies: [
        "العصف الذهني لاستدعاء الخبرات السابقة",
        "فكّر - زاوج - شارك لمناقشة المفاهيم",
        "التعلم التعاوني وخرائط المفاهيم",
        "التقويم التكويني السريع"
      ],
      teachingTools: [
        "السبورة التفاعلية",
        "الخريطة الذهنية التوضيحية",
        "الملخص المرئي بالصور",
        `بطاقات مفاهيم درس (${title})`
      ],
      skills:
        plan.skills && plan.skills.length > 0
          ? plan.skills
          : [
              `تحليل مفهوم (${firstConcept}) وربطه بالتطبيق العملي`,
              "التفكير الناقد وحل المشكلات",
              "العمل التعاوني والتواصل العلمي"
            ],
      values:
        plan.values && plan.values.length > 0
          ? plan.values
          : [
              "التعاون والعمل بروح الفريق",
              "إتقان العمل والمثابرة",
              "احترام الرأي الآخر وتقدير العلم"
            ],
      issues:
        plan.issues && plan.issues.length > 0
          ? plan.issues
          : [
              `تطبيقات (${title}) في الحياة اليومية`,
              "المسؤولية المجتمعية والوعي المعرفي"
            ],
      assessment: {
        question:
          plan.assessment.question ||
          `وضّح بأسلوبك المقصود بـ (${firstConcept}) واذكر مثالاً عملياً من درس "${title}".`,
        answer:
          plan.assessment.answer ||
          `يُعد (${firstConcept}) محوراً رئيسياً في درس "${title}" ويساعد في فهم وتطبيق أهداف الحصة.`
      }
    });
    onNotify("تم تحديث الاستراتيجيات والوسائل والمهارات والقيم والقضايا وسؤال التقييم.");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Right Column: File Upload + Metadata + Objectives + Strategies */}
      <div className="lg:col-span-7 space-y-6">
        {/* Upload / Smart Extraction Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                إرفاق ملف الدرس والاستخراج التلقائي
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                أرفق ملف الدرس (صورة، PDF، أو Word) ليتم استخراج العنوان والصف والمادة والأهداف والمفاهيم فوراً
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleLoadPreset("preset-cs")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold px-3.5 py-2 transition whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>تعبئة درس تجريبي</span>
            </button>
          </div>

          {/* Drag & Drop Zone */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void processLessonFile(f);
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.pdf,.doc,.docx,image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processLessonFile(f);
                e.target.value = "";
              }}
            />
            <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
              {isExtracting ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <Upload className="w-6 h-6" />
              )}
            </div>
            <p className="text-sm font-extrabold text-slate-900">
              {isExtracting
                ? "جاري تحليل ملف الدرس واستخراج المحتوى..."
                : "اسحب ملف الدرس وأفلته هنا، أو اضغط لاختيار ملف"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              يدعم صور صفحات الكتاب، ملفات PDF، ومستندات Word (DOCX)
            </p>
          </div>

          {/* Attached File Info + Status */}
          {plan.attachment && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  {plan.attachment.dataUrl ? (
                    <img
                      src={plan.attachment.dataUrl}
                      alt={plan.attachment.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FileText className="w-5 h-5 text-indigo-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {plan.attachment.name}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-num">
                    {formatFileSize(plan.attachment.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateField("attachment", null)}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition whitespace-nowrap shrink-0"
              >
                إزالة الملف
              </button>
            </div>
          )}

          {extractStatus.kind !== "idle" && (
            <div
              className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-start gap-2.5 border ${
                extractStatus.kind === "loading"
                  ? "bg-indigo-50/70 border-indigo-200 text-indigo-900"
                  : extractStatus.kind === "success"
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-rose-50/70 border-rose-200 text-rose-900"
              }`}
            >
              {extractStatus.kind === "loading" && (
                <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" />
              )}
              {extractStatus.kind === "success" && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              {extractStatus.kind === "error" && (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                <span className="leading-relaxed">{extractStatus.message}</span>
                {extractStatus.kind === "error" && lastFileRef.current && (
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => {
                      if (lastFileRef.current) void processLessonFile(lastFileRef.current);
                    }}
                    className={`rounded-lg text-white text-xs font-bold px-3 py-1.5 transition whitespace-nowrap shrink-0 ${
                      retryCountdown > 0
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-rose-600 hover:bg-rose-700"
                    }`}
                  >
                    {retryCountdown > 0
                      ? `إعادة المحاولة (${retryCountdown} ث)`
                      : "إعادة المحاولة الآن"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Presets */}
          <div className="pt-1">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2.5">
              <span className="font-bold text-slate-700">دروس جاهزة للمعاينة الفورية</span>
              <span>انقر لتحميل الدرس مباشرة</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {QUICK_LESSONS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset.id)}
                  className="text-right rounded-xl border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40 p-3 transition space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-bold text-indigo-700">{preset.badge}</span>
                    <span className="font-mono-num">{preset.duration} د</span>
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {preset.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{preset.grade}</div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Supporting Lesson Files (Images / DOCX media / PDF pages merged automatically into the lesson) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                ملفات مساعدة للدرس (صور وتوضيحات مدمجة)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                أضف صوراً من كتاب الدرس أو ملفات Word / PDF ليتم استخراج صورها ودمجها تلقائياً في الشرائح والسبورة والخريطة الذهنية
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={supportingInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleSupportingFilesUpload(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={isProcessingSupporting}
                onClick={() => supportingInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold px-4 py-2.5 shadow-xs transition whitespace-nowrap shrink-0"
              >
                {isProcessingSupporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                <span>
                  {isProcessingSupporting ? "جاري الدمج..." : "أضف ملفات مساعدة للدرس"}
                </span>
              </button>
            </div>
          </div>

          {(!plan.supportingAssets || plan.supportingAssets.length === 0) ? (
            <button
              type="button"
              onClick={() => supportingInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/30 p-4 text-center transition space-y-1"
            >
              <p className="text-xs sm:text-sm font-bold text-slate-700">
                لا توجد ملفات مساعدة مضافة بعد
              </p>
              <p className="text-[11px] text-slate-500">
                اضغط لإضافة صور الدرس أو صفحات PDF أو مستندات Word — وسيتم توزيعها ودمجها مباشرة داخل الدرس دون الحاجة لتوليد صور
              </p>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-bold tabular-nums">
                  تم دمج {plan.supportingAssets.length} صور توضيحية من ملفات الدرس
                </span>
                <button
                  type="button"
                  onClick={() => updateField("supportingAssets", [])}
                  className="text-rose-600 hover:text-rose-700 font-bold"
                >
                  حذف جميع الصور المساعدة
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto custom-scroll pr-1">
                {plan.supportingAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 flex items-center gap-3"
                  >
                    <div className="w-16 h-14 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0">
                      <img
                        src={asset.dataUrl}
                        alt={asset.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {asset.name}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeSupportingAsset(asset.id)}
                          aria-label="حذف الصورة المساعدة"
                          className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <select
                        aria-label={`تخصيص صورة ${asset.name}`}
                        value={asset.assignedTo}
                        onChange={(e) =>
                          updateSupportingAssignment(asset.id, e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 outline-none"
                      >
                        <option value="auto">دمج وتوزيع تلقائي في الدرس</option>
                        <option value="scene-intro">غلاف الدرس والمقدمة</option>
                        {plan.elements.map((el, idx) => (
                          <option key={el.id} value={el.id}>
                            محور {idx + 1}: {el.title}
                          </option>
                        ))}
                        <option value="scene-outro">سؤال التقويم والختام</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Core Lesson Metadata */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 border-b border-slate-100 pb-3">
            بيانات الدرس الأساسية
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="lessonTitle" className="block text-xs font-bold text-slate-700 mb-1.5">
                عنوان الدرس *
              </label>
              <input
                id="lessonTitle"
                type="text"
                value={plan.title}
                onChange={(e) => updateField("title", e.target.value)}
                placeholder="مثال: دورة الماء في الطبيعة"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm font-semibold outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="lessonGrade" className="block text-xs font-bold text-slate-700 mb-1.5">
                الصف / المرحلة الدراسية
              </label>
              <input
                id="lessonGrade"
                type="text"
                value={plan.grade}
                onChange={(e) => updateField("grade", e.target.value)}
                placeholder="مثال: الصف الخامس الابتدائي"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="lessonSubject" className="block text-xs font-bold text-slate-700 mb-1.5">
                المادة الدراسية
              </label>
              <input
                id="lessonSubject"
                type="text"
                value={plan.subject}
                onChange={(e) => updateField("subject", e.target.value)}
                placeholder="مثال: العلوم"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="lessonDate" className="block text-xs font-bold text-slate-700 mb-1.5">
                تاريخ الحصة
              </label>
              <input
                id="lessonDate"
                type="date"
                value={plan.date}
                onChange={(e) => updateField("date", e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm font-mono-num outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="lessonDuration" className="block text-xs font-bold text-slate-700 mb-1.5">
                مدة الحصة (دقيقة)
              </label>
              <input
                id="lessonDuration"
                type="number"
                min={10}
                max={180}
                value={plan.duration}
                onChange={(e) => updateField("duration", Number(e.target.value) || 45)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm font-mono-num outline-none transition"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="lessonNotes" className="block text-xs font-bold text-slate-700 mb-1.5">
                ملخص الدرس والتمهيد
              </label>
              <textarea
                id="lessonNotes"
                rows={3}
                value={plan.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="اكتب ملخصاً موجزاً للدرس يظهر على السبورة وفي الخطة..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 px-4 py-2.5 text-sm outline-none transition"
              />
            </div>
          </div>

          {/* Strategies, Tools, Assessment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">استراتيجيات التعلم النشط</label>
                <button
                  type="button"
                  onClick={autoSuggestStrategiesAndAssessment}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                >
                  اقتراح تلقائي
                </button>
              </div>
              <textarea
                rows={3}
                value={plan.activeStrategies.join("، ")}
                onChange={(e) =>
                  updateField(
                    "activeStrategies",
                    e.target.value
                      .split(/[،,\n]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">الوسائل التعليمية</label>
              <textarea
                rows={3}
                value={plan.teachingTools.join("، ")}
                onChange={(e) =>
                  updateField(
                    "teachingTools",
                    e.target.value
                      .split(/[،,\n]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
              />
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  المهارات المكتسبة بالدرس
                </label>
                <textarea
                  rows={2}
                  value={(plan.skills || []).join("، ")}
                  onChange={(e) =>
                    updateField(
                      "skills",
                      e.target.value
                        .split(/[،,\n]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="مثال: التفكير الناقد، حل المشكلات..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  القيم المتضمنة
                </label>
                <textarea
                  rows={2}
                  value={(plan.values || []).join("، ")}
                  onChange={(e) =>
                    updateField(
                      "values",
                      e.target.value
                        .split(/[،,\n]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="مثال: التعاون، الأمانة، إتقان العمل..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500 px-3 py-2 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  القضايا المتضمنة بالدرس
                </label>
                <textarea
                  rows={2}
                  value={(plan.issues || []).join("، ")}
                  onChange={(e) =>
                    updateField(
                      "issues",
                      e.target.value
                        .split(/[،,\n]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="مثال: الاستدامة البيئية، المواطنة الرقمية..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  سؤال التقييم (يظهر على السبورة)
                </label>
                <input
                  type="text"
                  value={plan.assessment.question}
                  onChange={(e) =>
                    updateField("assessment", { ...plan.assessment, question: e.target.value })
                  }
                  placeholder="سؤال يقيس فهم الطلاب لمفاهيم الدرس..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  الإجابة النموذجية
                </label>
                <input
                  type="text"
                  value={plan.assessment.answer}
                  onChange={(e) =>
                    updateField("assessment", { ...plan.assessment, answer: e.target.value })
                  }
                  placeholder="الإجابة النموذجية لسؤال التقييم..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
                />
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onOpenShowcase}
              className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-extrabold px-5 py-3 shadow-sm transition active:scale-[0.98] whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>توليد العرض والسبورة</span>
            </button>
            <button
              type="button"
              onClick={onOpenConceptCards}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold px-5 py-3 shadow-sm transition active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>بطاقات المفاهيم</span>
            </button>
            <button
              type="button"
              onClick={onOpenLessonPlan}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold px-5 py-3 shadow-sm transition active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-4 h-4" />
              <span>خطة الدرس</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold px-4 py-3 transition whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>تفريغ</span>
            </button>
          </div>
        </section>
      </div>

      {/* Left Column: Extracted Objectives + Concepts */}
      <div className="lg:col-span-5 space-y-6">
        {/* Objectives Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-600" />
              <h3 className="text-base font-extrabold text-slate-900">الأهداف التعليمية للدرس</h3>
            </div>
            <span className="text-xs font-bold text-slate-500 font-mono-num">
              {plan.objectives.length} أهداف
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newObjectiveText}
              onChange={(e) => setNewObjectiveText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addObjective();
                }
              }}
              placeholder="أضف هدفاً تعليمياً (مثال: أن يشرح الطالب...)"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
            />
            <button
              type="button"
              onClick={addObjective}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </div>

          {plan.objectives.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              تُستخرج الأهداف تلقائياً عند إرفاق ملف الدرس، أو يمكنك إضافتها يدوياً.
            </div>
          ) : (
            <div className="space-y-2 max-h-[240px] overflow-y-auto custom-scroll pr-1">
              {plan.objectives.map((obj, idx) => (
                <div
                  key={obj.id}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                >
                  <span className="text-xs font-extrabold text-emerald-700 font-mono-num w-5 shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={obj.text}
                    onChange={(e) => updateObjective(obj.id, e.target.value)}
                    className="flex-1 bg-transparent text-xs sm:text-sm font-semibold text-slate-800 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeObjective(obj.id)}
                    aria-label="حذف الهدف"
                    className="text-slate-400 hover:text-rose-600 p-1 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Concepts / Elements Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <h3 className="text-base font-extrabold text-slate-900">مفاهيم ومحاور الدرس</h3>
            </div>
            <span className="text-xs font-bold text-slate-500 font-mono-num">
              {plan.elements.length} مفاهيم
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newConceptTitle}
              onChange={(e) => setNewConceptTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addConcept();
                }
              }}
              placeholder="أضف مفهوماً أو محوراً جديداً..."
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
            />
            <button
              type="button"
              onClick={addConcept}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </div>

          {plan.elements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-1">
              <p className="text-xs sm:text-sm font-bold text-slate-600">لا توجد مفاهيم مضافة بعد</p>
              <p className="text-xs text-slate-500">
                أرفق ملف الدرس أو اختر درساً جاهزاً لاستخراج المفاهيم تلقائياً
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto custom-scroll pr-1">
              {plan.elements.map((el, idx) => (
                <div
                  key={el.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-indigo-700 font-mono-num">
                      محور {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeConcept(el.id)}
                      className="text-xs font-bold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={el.title}
                    onChange={(e) => updateConcept(el.id, "title", e.target.value)}
                    placeholder="عنوان المفهوم"
                    className="w-full rounded-lg border border-slate-300 bg-white focus:border-indigo-500 px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 outline-none"
                  />
                  <textarea
                    rows={2}
                    value={el.summary}
                    onChange={(e) => updateConcept(el.id, "summary", e.target.value)}
                    placeholder="شرح مبسط للمفهوم..."
                    className="w-full rounded-lg border border-slate-300 bg-white focus:border-indigo-500 px-3 py-1.5 text-xs text-slate-700 leading-relaxed outline-none"
                  />
                  <input
                    type="text"
                    value={el.example || ""}
                    onChange={(e) => updateConcept(el.id, "example", e.target.value)}
                    placeholder="مثال توضيحي (اختياري)..."
                    className="w-full rounded-lg border border-slate-300 bg-white focus:border-emerald-500 px-3 py-1.5 text-xs text-emerald-800 outline-none"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

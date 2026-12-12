import React, { useEffect, useMemo, useState } from "react";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  RefreshCw,
  Search,
  Image as ImageIcon,
  ExternalLink,
  Loader2,
  BookOpen,
  ImagePlus
} from "lucide-react";
import type { LessonPlan, VideoScene } from "../types/lesson";
import type { LessonImagesState } from "../hooks/useLessonImages";

interface VideoSummaryViewProps {
  plan: LessonPlan;
  imagesState: LessonImagesState;
  onNotify: (msg: string) => void;
}

export const VideoSummaryView: React.FC<VideoSummaryViewProps> = ({
  plan,
  imagesState,
  onNotify
}) => {
  const scenes: VideoScene[] = useMemo(() => {
    const list: VideoScene[] = [
      {
        id: "scene-intro",
        stepLabel: "المشهد 1 · المقدمة",
        title: plan.title || "مقدمة الدرس",
        text:
          plan.notes ||
          (plan.objectives[0]?.text
            ? `هدف الدرس: ${plan.objectives[0].text}`
            : `مدخل تعريفي إلى درس ${plan.title}.`),
        queryHint: `${plan.subject || ""} ${plan.title || ""}`.trim(),
        kind: "intro"
      }
    ];

    plan.elements.forEach((el, idx) => {
      list.push({
        id: el.id,
        stepLabel: `المشهد ${idx + 2} · محور ${idx + 1}`,
        title: el.title,
        text: el.example ? `${el.summary} مثال: ${el.example}` : el.summary,
        queryHint: el.imageQuery || el.title,
        kind: "concept"
      });
    });

    list.push({
      id: "scene-outro",
      stepLabel: `المشهد ${list.length + 1} · التقويم والختام`,
      title: "خلاصة الدرس وسؤال التقييم",
      text:
        plan.assessment.question ||
        `مراجعة شاملة لأهم المفاهيم والأهداف في درس ${plan.title}.`,
      queryHint: `${plan.title || ""} education classroom`,
      kind: "assessment"
    });

    return list;
  }, [plan.title, plan.subject, plan.notes, plan.objectives, plan.elements, plan.assessment.question]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [secondsPerScene, setSecondsPerScene] = useState(6);
  const [progressPct, setProgressPct] = useState(0);

  const supportingSceneFileRef = React.useRef<HTMLInputElement | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchingCustom, setIsSearchingCustom] = useState(false);
  const [isAddingSupporting, setIsAddingSupporting] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setProgressPct(0);
  }, [plan.title, plan.elements.length]);

  useEffect(() => {
    if (!isPlaying) {
      setProgressPct(0);
      return;
    }

    const totalMs = secondsPerScene * 1000;
    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setProgressPct(pct);
      if (elapsed >= totalMs) {
        setActiveIndex((prev) => {
          if (prev + 1 >= scenes.length) {
            setIsPlaying(false);
            return 0;
          }
          return prev + 1;
        });
      }
    }, 100);

    return () => window.clearInterval(tick);
  }, [isPlaying, activeIndex, secondsPerScene, scenes.length]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    if (isPlaying && voiceEnabled) {
      const current = scenes[activeIndex];
      if (current) {
        const utter = new SpeechSynthesisUtterance(`${current.title}. ${current.text}`);
        utter.lang = "ar-SA";
        utter.rate = 0.96;
        window.speechSynthesis.speak(utter);
      }
    }
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [isPlaying, voiceEnabled, activeIndex, scenes]);

  const safeIdx = Math.min(activeIndex, Math.max(0, scenes.length - 1));
  const currentScene = scenes[safeIdx];
  const sceneCandidates = imagesState.imagesById[currentScene?.id || ""] || [];
  const activeImg = imagesState.getSelectedImage(currentScene?.id || "");

  const handleCustomImageSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || !currentScene) return;
    setIsSearchingCustom(true);
    try {
      const count = await imagesState.searchCustomImagesForId(currentScene.id, q);
      if (count > 0) {
        onNotify(`تم العثور على ${count} صور توضيحية للمشهد.`);
      } else {
        onNotify("لم يتم العثور على صور مطابقة، جرّب كلمة بحث أخرى.");
      }
    } catch {
      onNotify("تعذر البحث عن الصور حالياً.");
    } finally {
      setIsSearchingCustom(false);
    }
  };

  const handleAddSupportingSceneFiles = async (files: FileList) => {
    if (!currentScene || !files || files.length === 0) return;
    setIsAddingSupporting(true);
    try {
      const count = await imagesState.addSupportingFilesForId(
        currentScene.id,
        files
      );
      if (count > 0) {
        onNotify(`تم دمج ${count} صور من ملفات الدرس في هذا المشهد.`);
      } else {
        onNotify("لم يتم العثور على صور داخل الملف المختار.");
      }
    } catch {
      onNotify("تعذر قراءة الملف المساعد حالياً.");
    } finally {
      setIsAddingSupporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            الملخص المرئي التفاعلي (مدعوم بصور توضيحية من الإنترنت)
          </h2>
          <p className="text-xs text-slate-500">
            عرض فيديو تعليمي متسلسل لمحاور الدرس مع إمكانية اختيار الصور أو تغييرها لكل مشهد
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="مدة عرض كل مشهد"
            value={secondsPerScene}
            onChange={(e) => setSecondsPerScene(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            <option value={4}>4 ثوانٍ / مشهد</option>
            <option value={6}>6 ثوانٍ / مشهد</option>
            <option value={9}>9 ثوانٍ / مشهد</option>
          </select>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition whitespace-nowrap ${
              voiceEnabled
                ? "bg-indigo-50 border-indigo-300 text-indigo-800"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voiceEnabled ? "القراءة الصوتية مفعلة" : "قراءة صوتية"}</span>
          </button>

          <button
            type="button"
            onClick={() => void imagesState.refreshAllImages()}
            disabled={imagesState.isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-3 py-2 transition whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${imagesState.isLoading ? "animate-spin" : ""}`} />
            <span>تحديث الصور</span>
          </button>
        </div>
      </div>

      {/* 16:9 Cinema Stage */}
      <div className="bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-xl">
        <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
          {activeImg.url ? (
            <img
              key={`${currentScene.id}-${activeImg.url}-${isPlaying ? "play" : "idle"}`}
              src={activeImg.url}
              alt={currentScene.title}
              referrerPolicy="no-referrer"
              onError={() => imagesState.markBroken(activeImg.url)}
              className={`w-full h-full object-cover ${isPlaying ? "ken-burns-active" : ""}`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-slate-200 p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-4">
                {imagesState.isLoading ? (
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-300" />
                ) : (
                  <BookOpen className="w-8 h-8 text-indigo-300" />
                )}
              </div>
              <p className="text-sm font-bold text-indigo-200">
                {imagesState.isLoading
                  ? "جاري جلب صورة توضيحية من الإنترنت لهذا المشهد..."
                  : currentScene.title}
              </p>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20 pointer-events-none" />

          <div className="absolute top-4 right-4 left-4 flex flex-wrap items-center justify-between gap-2 z-10">
            <div className="rounded-lg bg-slate-950/75 backdrop-blur-xs border border-white/15 px-3 py-1.5 text-xs font-bold text-indigo-200">
              {currentScene.stepLabel}
            </div>

            <div className="flex items-center gap-2">
              {activeImg.meta && activeImg.url && (
                <a
                  href={activeImg.meta.sourcePageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-950/75 backdrop-blur-xs border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:text-white transition"
                >
                  <span>المصدر: {activeImg.meta.sourceName}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <input
                ref={supportingSceneFileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleAddSupportingSceneFiles(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => supportingSceneFileRef.current?.click()}
                disabled={isAddingSupporting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/95 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold px-3 py-1.5 transition"
              >
                {isAddingSupporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>{isAddingSupporting ? "جاري الدمج..." : "أضف صورة من الدرس"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery(currentScene.queryHint || currentScene.title);
                  setSearchOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-900 text-xs font-extrabold px-3 py-1.5 transition"
              >
                <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                <span>تغيير الصورة</span>
              </button>
            </div>
          </div>

          <div className="absolute bottom-6 right-6 left-6 z-10 space-y-2 max-w-4xl">
            <h3 className="text-xl sm:text-3xl font-extrabold text-white leading-snug">
              {currentScene.title}
            </h3>
            <p className="text-sm sm:text-base text-slate-100 leading-relaxed max-w-3xl">
              {currentScene.text}
            </p>
          </div>

          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white/15 z-20">
            <div
              className="h-full bg-indigo-500 transition-all duration-100"
              style={{
                width: `${
                  isPlaying
                    ? ((safeIdx + progressPct / 100) / scenes.length) * 100
                    : ((safeIdx + 1) / scenes.length) * 100
                }%`
              }}
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveIndex((i) => (i - 1 + scenes.length) % scenes.length);
              }}
              aria-label="المشهد السابق"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 transition"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-extrabold px-5 py-2 transition"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? "إيقاف مؤقت" : "تشغيل الفيديو"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveIndex((i) => (i + 1) % scenes.length);
              }}
              aria-label="المشهد التالي"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 transition"
            >
              <SkipBack className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs font-mono-num text-slate-300">
            مشهد {safeIdx + 1} / {scenes.length}
          </div>
        </div>
      </div>

      {searchOpen && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 anim-fade">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900">
              اختيار أو بحث صورة توضيحية لمشهد: "{currentScene.title}"
            </h4>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              إغلاق
            </button>
          </div>

          <form onSubmit={handleCustomImageSearch} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="اكتب كلمة بحث باللغة العربية أو الإنجليزية..."
              className="flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 px-3.5 py-2 text-xs sm:text-sm outline-none"
            />
            <button
              type="submit"
              disabled={isSearchingCustom}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 transition whitespace-nowrap"
            >
              {isSearchingCustom ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>بحث</span>
            </button>
            <button
              type="button"
              onClick={() => supportingSceneFileRef.current?.click()}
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

          {sceneCandidates.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {sceneCandidates.map((cand) => {
                const url = cand.proxyUrl || cand.imageUrl;
                const isSelected = activeImg.url === url;
                return (
                  <button
                    key={cand.imageUrl}
                    type="button"
                    onClick={() => imagesState.selectImageForId(currentScene.id, url)}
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
          ) : (
            <p className="text-xs text-slate-500">
              ابحث بكلمة إنجليزية أو عربية واضحة للحصول على صور توضيحية.
            </p>
          )}
        </div>
      )}

      {/* Storyboard Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {scenes.map((sc, idx) => {
          const thumb = imagesState.getSelectedImage(sc.id);
          const active = idx === safeIdx;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveIndex(idx);
              }}
              className={`text-right rounded-2xl border overflow-hidden transition flex flex-col ${
                active
                  ? "border-indigo-600 bg-indigo-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="aspect-video w-full bg-slate-900 relative overflow-hidden">
                {thumb.url ? (
                  <img
                    src={thumb.url}
                    alt={sc.title}
                    referrerPolicy="no-referrer"
                    onError={() => imagesState.markBroken(thumb.url)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                )}
              </div>
              <div className="p-3 space-y-1">
                <div className="text-[11px] font-bold text-indigo-700">{sc.stepLabel}</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-1">
                  {sc.title}
                </div>
                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">{sc.text}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

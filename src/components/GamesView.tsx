import React, { useMemo, useRef, useState } from "react";
import { RotateCcw, CheckCircle2, XCircle, Trophy, FileDown } from "lucide-react";
import type { LessonPlan } from "../types/lesson";
import { exportDomElementAsPdf } from "../utils/exportUtils";

interface GamesViewProps {
  plan: LessonPlan;
  onNotify: (msg: string) => void;
}

type GameMode = "challenge" | "truefalse" | "match";

export const GamesView: React.FC<GamesViewProps> = ({ plan, onNotify }) => {
  const printWorksheetRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>("challenge");
  const [score, setScore] = useState(0);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);

  const challengeQuestions = useMemo(() => {
    const els = plan.elements;
    if (els.length === 0) {
      return [
        {
          prompt: `ما عنوان الدرس الحالي؟`,
          options: [plan.title || "درس اليوم", "مراجعة عامة", "نشاط إثرائي"],
          correctIndex: 0
        }
      ];
    }
    return els.map((el, idx) => {
      const distractors = els.filter((_, dIdx) => dIdx !== idx).map((d) => d.title);
      while (distractors.length < 2) {
        distractors.push(`مفهوم إضافي ${distractors.length + 1}`);
      }
      const rawOptions = [el.title, distractors[0], distractors[1]];
      const rotated = rawOptions.map((_, oIdx) => rawOptions[(oIdx + idx) % rawOptions.length]);
      return {
        prompt: `أي مفهوم من مفاهيم درس "${plan.title}" يرتبط بالوصف التالي: "${el.summary}"؟`,
        options: rotated,
        correctIndex: rotated.indexOf(el.title)
      };
    });
  }, [plan.elements, plan.title]);

  const tfQuestions = useMemo(() => {
    const els = plan.elements;
    if (els.length === 0) {
      return [
        {
          statement: `عنوان الدرس الحالي هو "${plan.title}".`,
          isTrue: true,
          explanation: "عبارة صحيحة."
        }
      ];
    }
    return els.map((el, idx) => {
      const isTrue = idx % 2 === 0;
      if (isTrue) {
        return {
          statement: `في درس "${plan.title}"، يعبر محور (${el.title}) عن: "${el.summary}".`,
          isTrue: true,
          explanation: `صحيح، هذا الوصف يخص مفهوم (${el.title}).`
        };
      }
      const other = els[(idx + 1) % els.length];
      const wrongSummary =
        other && other.id !== el.id ? other.summary : "مفهوم غير مرتبط بالدرس.";
      return {
        statement: `يرتبط محور (${el.title}) بالمعنى التالي: "${wrongSummary}".`,
        isTrue: false,
        explanation: `خطأ؛ الصواب لمحور (${el.title}) هو: ${el.summary}`
      };
    });
  }, [plan.elements, plan.title]);

  const shuffledSummaries = useMemo(() => {
    return [...plan.elements].sort((a, b) => a.title.localeCompare(b.title, "ar"));
  }, [plan.elements]);

  const resetProgress = (nextMode?: GameMode) => {
    if (nextMode) setGameMode(nextMode);
    setIndex(0);
    setAnswered(false);
    setSelectedOption(null);
    setSelectedMatchId(null);
    setMatchedIds([]);
    if (!nextMode) {
      setScore(0);
      onNotify("تمت إعادة بدء الألعاب التفاعلية.");
    }
  };

  const handleAnswer = (optIdx: number) => {
    if (answered) return;
    setAnswered(true);
    setSelectedOption(optIdx);

    if (gameMode === "truefalse") {
      const q = tfQuestions[index % tfQuestions.length];
      const chosenBool = optIdx === 0;
      if (chosenBool === q.isTrue) {
        setScore((s) => s + 10);
        onNotify("إجابة صحيحة! +10 نقاط");
      } else {
        onNotify("إجابة غير صحيحة، راجع التوضيح.");
      }
    } else {
      const q = challengeQuestions[index % challengeQuestions.length];
      if (optIdx === q.correctIndex) {
        setScore((s) => s + 10);
        onNotify("إجابة صحيحة! +10 نقاط");
      } else {
        onNotify("إجابة غير صحيحة، حاول في السؤال التالي.");
      }
    }
  };

  const handleSelectSummary = (targetId: string) => {
    if (matchedIds.includes(targetId)) return;
    if (!selectedMatchId) {
      onNotify("اختر المفهوم أولاً من العمود الأيمن.");
      return;
    }
    if (selectedMatchId === targetId) {
      setMatchedIds((prev) => [...prev, targetId]);
      setSelectedMatchId(null);
      setScore((s) => s + 15);
      onNotify("ربط صحيح! +15 نقطة");
    } else {
      setSelectedMatchId(null);
      onNotify("الربط غير متطابق، جرّب مجدداً.");
    }
  };

  const currentChallenge = challengeQuestions[index % challengeQuestions.length];
  const currentTf = tfQuestions[index % tfQuestions.length];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-2.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            الألعاب التفاعلية للدرس
          </h2>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {[
              { id: "challenge" as GameMode, label: "تحدي المفاهيم" },
              { id: "truefalse" as GameMode, label: "صواب أم خطأ" },
              { id: "match" as GameMode, label: "ربط المفهوم بالوصف" }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => resetProgress(m.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                  gameMode === m.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs sm:text-sm font-extrabold text-amber-900 font-mono-num">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span>النقاط: {score}</span>
          </div>
          <button
            type="button"
            onClick={() => resetProgress()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-3.5 py-2 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة البدء</span>
          </button>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={async () => {
              setIsExportingPdf(true);
              try {
                onNotify("جاري تجهيز ملف الألعاب التفاعلية PDF...");
                const fileName = await exportDomElementAsPdf(
                  printWorksheetRef.current,
                  `${plan.title || "lesson"}_games`,
                  { backgroundColor: "#ffffff", orientation: "portrait" }
                );
                onNotify(`تم حفظ الألعاب التفاعلية PDF: ${fileName}`);
              } catch (err) {
                onNotify(err instanceof Error ? err.message : "تعذر حفظ ملف PDF.");
              } finally {
                setIsExportingPdf(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold px-3.5 py-2 transition"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? "جاري الحفظ..." : "حفظ PDF"}</span>
          </button>
        </div>
      </div>

      {gameMode === "challenge" && (
        <div className="space-y-4">
          <div className="text-xs font-bold text-slate-500 font-mono-num">
            السؤال {(index % challengeQuestions.length) + 1} من {challengeQuestions.length}
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-relaxed">
            {currentChallenge.prompt}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {currentChallenge.options.map((opt, oIdx) => {
              const isCorrect = answered && oIdx === currentChallenge.correctIndex;
              const isWrong =
                answered && oIdx === selectedOption && oIdx !== currentChallenge.correctIndex;
              return (
                <button
                  key={oIdx}
                  type="button"
                  onClick={() => handleAnswer(oIdx)}
                  className={`rounded-2xl border p-4 text-xs sm:text-sm font-extrabold text-right transition flex items-center justify-between gap-2 ${
                    isCorrect
                      ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-950"
                      : isWrong
                      ? "border-2 border-rose-500 bg-rose-50 text-rose-950"
                      : "border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-900"
                  }`}
                >
                  <span>{opt}</span>
                  {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  {isWrong && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                </button>
              );
            })}
          </div>
          {answered && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i + 1) % challengeQuestions.length);
                  setAnswered(false);
                  setSelectedOption(null);
                }}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold px-5 py-2.5 transition"
              >
                السؤال التالي
              </button>
            </div>
          )}
        </div>
      )}

      {gameMode === "truefalse" && (
        <div className="space-y-4">
          <div className="text-xs font-bold text-slate-500 font-mono-num">
            العبارة {(index % tfQuestions.length) + 1} من {tfQuestions.length}
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-relaxed">
            {currentTf.statement}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {["صواب", "خطأ"].map((lbl, oIdx) => {
              const correctIdx = currentTf.isTrue ? 0 : 1;
              const isCorrect = answered && oIdx === correctIdx;
              const isWrong = answered && oIdx === selectedOption && oIdx !== correctIdx;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => handleAnswer(oIdx)}
                  className={`rounded-2xl border p-4 text-sm font-extrabold transition flex items-center justify-center gap-2 ${
                    isCorrect
                      ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-950"
                      : isWrong
                      ? "border-2 border-rose-500 bg-rose-50 text-rose-950"
                      : "border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-900"
                  }`}
                >
                  <span>{lbl}</span>
                  {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  {isWrong && <XCircle className="w-4 h-4 text-rose-600" />}
                </button>
              );
            })}
          </div>
          {answered && (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-700 font-semibold">
                {currentTf.explanation}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setIndex((i) => (i + 1) % tfQuestions.length);
                    setAnswered(false);
                    setSelectedOption(null);
                  }}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold px-5 py-2.5 transition"
                >
                  العبارة التالية
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {gameMode === "match" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              اختر المفهوم أولاً ثم اضغط على الوصف المناسب له (
              <span className="font-mono-num font-bold">
                {matchedIds.length} / {plan.elements.length}
              </span>
              )
            </span>
            {plan.elements.length > 0 && matchedIds.length >= plan.elements.length && (
              <span className="text-emerald-700 font-extrabold">
                أحسنت! تمت مطابقة جميع المفاهيم بنجاح.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-indigo-900">المفاهيم والمحاور</div>
              {plan.elements.map((el) => {
                const isMatched = matchedIds.includes(el.id);
                const isSelected = selectedMatchId === el.id;
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => {
                      if (!isMatched) setSelectedMatchId(el.id);
                    }}
                    className={`w-full text-right rounded-xl border p-3.5 text-xs sm:text-sm font-bold transition flex items-center justify-between gap-2 ${
                      isMatched
                        ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-900"
                        : isSelected
                        ? "border-2 border-indigo-600 bg-indigo-50 text-indigo-950"
                        : "border-slate-200 bg-slate-50 hover:bg-indigo-50/50 text-slate-900"
                    }`}
                  >
                    <span>{el.title}</span>
                    {isMatched && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-emerald-900">الأوصاف والشرح</div>
              {shuffledSummaries.map((el) => {
                const isMatched = matchedIds.includes(el.id);
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => handleSelectSummary(el.id)}
                    className={`w-full text-right rounded-xl border p-3.5 text-xs sm:text-sm leading-relaxed transition ${
                      isMatched
                        ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold"
                        : "border-slate-200 bg-white hover:bg-emerald-50/50 text-slate-700"
                    }`}
                  >
                    {el.summary}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Off-Screen Printable Interactive Games Worksheet for PDF Export */}
      <div
        ref={printWorksheetRef}
        data-export-offscreen="1"
        aria-hidden="true"
        dir="rtl"
        className="fixed left-[-9999px] top-0 w-[920px] bg-white text-slate-900 p-8 space-y-6 pointer-events-none"
      >
        <div className="border-b-2 border-slate-900 pb-4 flex items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-indigo-700">ورقة الألعاب والأنشطة التفاعلية</div>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-1">
              {plan.title || "الدرس"}
            </h2>
          </div>
          <div className="text-xs font-bold text-slate-600 space-y-1 text-left">
            {plan.grade && <div>الصف: {plan.grade}</div>}
            {plan.subject && <div>المادة: {plan.subject}</div>}
          </div>
        </div>

        {/* Game 1: Concept Challenge */}
        <div className="space-y-3">
          <h3 className="text-base font-extrabold text-indigo-900">
            النشاط الأول: تحدي المفاهيم (اختر الإجابة الصحيحة)
          </h3>
          <div className="space-y-3">
            {challengeQuestions.map((q, qIdx) => (
              <div key={qIdx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="text-sm font-bold text-slate-900">
                  {qIdx + 1}. {q.prompt}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-slate-700">
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      ○ {opt}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Game 2: True or False */}
        <div className="space-y-3">
          <h3 className="text-base font-extrabold text-emerald-900">
            النشاط الثاني: ضع علامة (✓) أو (✗) أمام العبارات التالية
          </h3>
          <div className="space-y-2">
            {tfQuestions.map((tf, tIdx) => (
              <div
                key={tIdx}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-4 text-sm font-semibold"
              >
                <span>
                  {tIdx + 1}. {tf.statement}
                </span>
                <span className="font-mono-num text-xs text-slate-500 whitespace-nowrap">
                  ( صواب / خطأ )
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Game 3: Matching */}
        {plan.elements.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-base font-extrabold text-amber-900">
              النشاط الثالث: صِل كل مفهوم بالوصف المناسب له
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                {plan.elements.map((el, i) => (
                  <div
                    key={el.id}
                    className="rounded-xl border border-slate-200 bg-indigo-50/40 p-3 text-xs font-extrabold text-slate-900"
                  >
                    {i + 1}. {el.title}
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {shuffledSummaries.map((el, i) => (
                  <div
                    key={el.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed"
                  >
                    ({String.fromCharCode(1571 + i)}) {el.summary}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

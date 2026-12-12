import React from "react";
import { FileDown, Image as ImageIcon, Pencil } from "lucide-react";
import type { LessonPlan } from "../types/lesson";

interface LessonPlanViewProps {
  plan: LessonPlan;
  planRef: React.RefObject<HTMLDivElement | null>;
  onEdit: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
}

export const LessonPlanView: React.FC<LessonPlanViewProps> = ({
  plan,
  planRef,
  onEdit,
  onExportPng,
  onExportPdf
}) => {
  const totalMinutes = Number(plan.duration) || 45;
  const introMinutes = Math.max(5, Math.round(totalMinutes * 0.15));
  const evalMinutes = Math.max(5, Math.round(totalMinutes * 0.2));
  const bodyMinutes = Math.max(10, totalMinutes - introMinutes - evalMinutes);
  const perAxisMinutes =
    plan.elements.length > 0
      ? Math.max(3, Math.round(bodyMinutes / plan.elements.length))
      : bodyMinutes;

  let cursorMinute = 0;
  const formatSlot = (start: number, span: number) => `${start}–${start + span} د (${span} د)`;
  const introSlot = formatSlot(cursorMinute, introMinutes);
  cursorMinute += introMinutes;

  const elementSlots = plan.elements.map((el, idx) => {
    const span =
      idx === plan.elements.length - 1
        ? Math.max(3, bodyMinutes - perAxisMinutes * (plan.elements.length - 1))
        : perAxisMinutes;
    const slotLabel = formatSlot(cursorMinute, span);
    cursorMinute += span;
    return { el, idx, slotLabel };
  });

  const evalSlot = formatSlot(cursorMinute, evalMinutes);
  const strategies =
    plan.activeStrategies.length > 0
      ? plan.activeStrategies
      : ["العصف الذهني", "فكّر - زاوج - شارك", "التعلم التعاوني", "التقويم التكويني"];
  const tools =
    plan.teachingTools.length > 0
      ? plan.teachingTools
      : ["السبورة التفاعلية", "جهاز العرض", "بطاقات المفاهيم"];
  const skills =
    plan.skills && plan.skills.length > 0
      ? plan.skills
      : ["التفكير الناقد والتحليل", "حل المشكلات والتطبيق", "التواصل والعمل التعاوني"];
  const values =
    plan.values && plan.values.length > 0
      ? plan.values
      : ["الأمانة العلمية والإتقان", "التعاون واحترام الرأي الآخر", "تحمل المسؤولية"];
  const issues =
    plan.issues && plan.issues.length > 0
      ? plan.issues
      : [
          `توظيف مفاهيم (${plan.title || "الدرس"}) في الحياة اليومية`,
          "الوعي المعرفي والتنمية المستدامة"
        ];

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">خطة الدرس التفصيلية</h2>
          <p className="text-xs text-slate-500">
            تتضمن الأهداف السلوكية، الاستراتيجيات والوسائل، المهارات والقيم والقضايا المتضمنة، الجدول الزمني، والتقويم
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3.5 py-2 transition"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>تعديل البيانات</span>
          </button>
          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2 transition"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>حفظ صورة</span>
          </button>
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3.5 py-2 transition"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>حفظ PDF</span>
          </button>
        </div>
      </div>

      <div ref={planRef} className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6">
        {/* Header Metadata */}
        <div className="border-b border-slate-200 pb-5 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <span className="text-xs font-bold text-emerald-700">خطة درس معتمدة</span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {plan.title || "درس جديد"}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {plan.notes || `خطة متكاملة لتنفيذ درس (${plan.title}) وتحقيق أهدافه التعليمية.`}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
            <div>
              <span className="text-slate-500">الصف الدراسي: </span>
              <strong className="text-slate-900">{plan.grade || "غير محدد"}</strong>
            </div>
            <div>
              <span className="text-slate-500">المادة: </span>
              <strong className="text-slate-900">{plan.subject || "غير محددة"}</strong>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5 font-mono-num">
            <div>
              <span className="text-slate-500">التاريخ: </span>
              <strong className="text-slate-900">{plan.date || "اليوم"}</strong>
            </div>
            <div>
              <span className="text-slate-500">زمن الحصة: </span>
              <strong className="text-indigo-700">{totalMinutes} دقيقة</strong>
            </div>
          </div>
        </div>

        {/* Objectives */}
        <div className="space-y-2.5">
          <h4 className="text-base font-extrabold text-slate-900">الأهداف التعليمية للدرس</h4>
          <div className="rounded-2xl bg-indigo-50/40 border border-indigo-100 p-4">
            <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-slate-800 font-semibold">
              {plan.objectives.length > 0 ? (
                plan.objectives.map((obj) => <li key={obj.id}>{obj.text}</li>)
              ) : (
                <>
                  <li>أن يتعرف الطالب على مفهوم درس ({plan.title}) ويحدد عناصره الأساسية.</li>
                  {plan.elements.map((el) => (
                    <li key={el.id}>أن يوضح الطالب ({el.title}) ويطبقه في أمثلة مناسبة.</li>
                  ))}
                </>
              )}
            </ul>
          </div>
        </div>

        {/* Strategies & Tools */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-indigo-900">
              استراتيجيات التعلم النشط
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800">
              {strategies.map((st, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-num font-extrabold text-indigo-700">{i + 1}.</span>
                  <span>{st}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-emerald-900">
              الوسائل التعليمية والمصادر
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800">
              {tools.map((tl, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-num font-extrabold text-emerald-700">{i + 1}.</span>
                  <span>{tl}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Skills, Values & Included Lesson Issues */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-sky-900">
              المهارات المكتسبة بالدرس
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800">
              {skills.map((sk, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-num font-extrabold text-sky-700">{i + 1}.</span>
                  <span>{sk}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-amber-900">
              القيم التربوية المتضمنة
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800">
              {values.map((vl, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-num font-extrabold text-amber-700">{i + 1}.</span>
                  <span>{vl}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-rose-900">
              القضايا المتضمنة بالدرس
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800">
              {issues.map((is, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-num font-extrabold text-rose-700">{i + 1}.</span>
                  <span>{is}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Execution Table */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-extrabold text-slate-900">
              جدول تنفيذ الحصة وإدارة الوقت
            </h4>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600 font-mono-num">
              <span>التمهيد: {introMinutes} د</span>
              <span>·</span>
              <span>الشرح: {bodyMinutes} د</span>
              <span>·</span>
              <span>التقويم: {evalMinutes} د</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-right border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-800 font-extrabold border-b border-slate-200">
                  <th className="p-3.5 text-center">#</th>
                  <th className="p-3.5">مرحلة الحصة</th>
                  <th className="p-3.5">الزمن</th>
                  <th className="p-3.5">دور المعلم</th>
                  <th className="p-3.5">نشاط المتعلم</th>
                  <th className="p-3.5">الاستراتيجية والوسيلة</th>
                  <th className="p-3.5">مؤشر التحقق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="p-3.5 font-mono-num font-bold text-slate-400 text-center">1</td>
                  <td className="p-3.5 font-extrabold text-slate-900">التمهيد والتهيئة</td>
                  <td className="p-3.5 font-mono-num font-bold text-indigo-700 whitespace-nowrap">
                    {introSlot}
                  </td>
                  <td className="p-3.5 text-slate-700 leading-relaxed">
                    طرح سؤال محفز حول ({plan.title}) وربطه بالخبرات السابقة وعرض أهداف الدرس.
                  </td>
                  <td className="p-3.5 text-slate-700 leading-relaxed">
                    المشاركة في العصف الذهني وتوقع محاور الدرس.
                  </td>
                  <td className="p-3.5 text-slate-600">
                    <div className="font-bold text-slate-800">{strategies[0]}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{tools[0]}</div>
                  </td>
                  <td className="p-3.5 text-emerald-800 bg-emerald-50/30 text-xs font-semibold">
                    تفاعل الطلاب وتحديد الفكرة العامة للدرس.
                  </td>
                </tr>

                {elementSlots.map(({ el, idx, slotLabel }) => (
                  <tr key={el.id}>
                    <td className="p-3.5 font-mono-num font-bold text-slate-400 text-center">
                      {idx + 2}
                    </td>
                    <td className="p-3.5 font-extrabold text-slate-900">
                      <div>شرح محور {idx + 1}</div>
                      <div className="text-xs font-bold text-indigo-700 mt-0.5">{el.title}</div>
                    </td>
                    <td className="p-3.5 font-mono-num font-bold text-indigo-700 whitespace-nowrap">
                      {slotLabel}
                    </td>
                    <td className="p-3.5 text-slate-700 leading-relaxed">
                      شرح مفهوم ({el.title}): {el.summary}
                    </td>
                    <td className="p-3.5 text-slate-700 leading-relaxed">
                      مناقشة المحور وتدوين الملاحظات وحل الأمثلة ضمن المجموعات.
                    </td>
                    <td className="p-3.5 text-slate-600">
                      <div className="font-bold text-slate-800">
                        {strategies[(idx + 1) % strategies.length]}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {tools[idx % tools.length]}
                      </div>
                    </td>
                    <td className="p-3.5 text-emerald-800 bg-emerald-50/30 text-xs font-semibold">
                      إجابة 80% من الطلاب بدقة على أسئلة الفهم.
                    </td>
                  </tr>
                ))}

                <tr>
                  <td className="p-3.5 font-mono-num font-bold text-slate-400 text-center">
                    {elementSlots.length + 2}
                  </td>
                  <td className="p-3.5 font-extrabold text-slate-900">التقويم والغلق</td>
                  <td className="p-3.5 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                    {evalSlot}
                  </td>
                  <td className="p-3.5 text-slate-700 leading-relaxed">
                    طرح سؤال التقويم: ({plan.assessment.question || `تلخيص ${plan.title}`}) وتقديم التغذية الراجعة.
                  </td>
                  <td className="p-3.5 text-slate-700 leading-relaxed">
                    الإجابة عن سؤال التقويم وتلخيص أبرز المفاهيم.
                  </td>
                  <td className="p-3.5 text-slate-600">
                    <div className="font-bold text-slate-800">
                      {strategies[strategies.length - 1]}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {plan.assessment.answer}
                    </div>
                  </td>
                  <td className="p-3.5 text-emerald-800 bg-emerald-50/30 text-xs font-semibold">
                    تحقق أهداف الحصة بنجاح.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

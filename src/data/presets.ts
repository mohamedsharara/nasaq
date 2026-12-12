import type { LessonPlan } from "../types/lesson";

export interface QuickLessonPreset {
  id: string;
  badge: string;
  title: string;
  grade: string;
  subject: string;
  duration: number;
  notes: string;
  objectives: string[];
  strategies: string[];
  tools: string[];
  skills: string[];
  values: string[];
  issues: string[];
  elements: Array<{
    title: string;
    summary: string;
    example: string;
    imageQuery: string;
  }>;
  assessment: {
    question: string;
    answer: string;
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export const QUICK_LESSONS: QuickLessonPreset[] = [
  {
    id: "preset-cs",
    badge: "الحاسب الآلي",
    title: "مقدمة في الحاسب الآلي",
    grade: "الصف السادس الابتدائي",
    subject: "الحاسب الآلي وتكنولوجيا المعلومات",
    duration: 45,
    notes: "التعرف على مفهوم الحاسب الآلي ومكوناته المادية والبرمجية ودورة معالجة البيانات (إدخال - معالجة - إخراج).",
    objectives: [
      "أن يعرّف الطالب الحاسب الآلي بلغة علمية واضحة.",
      "أن يميّز الطالب بين المكونات المادية والبرمجيات مع ذكر أمثلة.",
      "أن يشرح الطالب مراحل دورة معالجة البيانات بالترتيب الصحيح."
    ],
    strategies: ["العصف الذهني", "فكّر - زاوج - شارك", "التعلم التعاوني", "خرائط المفاهيم"],
    tools: ["السبورة التفاعلية", "جهاز العرض", "بطاقات المكونات", "نموذج لوحة المفاتيح والفأرة"],
    skills: ["التفكير المنطقي والتحليل", "التمييز والتصنيف التقني", "مهارات استخدام الحاسب الآلي"],
    values: ["الأمانة الرقمية", "التعاون والعمل الجماعي", "إتقان العمل"],
    issues: ["المواطنة الرقمية والأمن السيبراني", "التحول الرقمي وتكنولوجيا المستقبل"],
    elements: [
      {
        title: "مفهوم الحاسب الآلي",
        summary: "جهاز إلكتروني يستقبل البيانات ويعالجها وفق تعليمات محددة لإخراج معلومات مفيدة وتخزينها.",
        example: "استخدام الحاسب في المدرسة لحساب درجات الطلاب وإصدار الشهادات تلقائياً.",
        imageQuery: "personal computer workstation"
      },
      {
        title: "المكونات المادية والبرمجية",
        summary: "المكونات المادية هي الأجزاء الملموسة كالشاشة والمعالج ولوحة المفاتيح، والبرمجيات هي الأنظمة والتطبيقات.",
        example: "لوحة المفاتيح والفأرة مكونات مادية، بينما برنامج معالج النصوص ونظام التشغيل برمجيات.",
        imageQuery: "computer motherboard hardware"
      },
      {
        title: "دورة معالجة البيانات",
        summary: "تمر البيانات بأربع مراحل مترابطة: الإدخال، ثم المعالجة داخل المعالج، ثم الإخراج، ثم التخزين.",
        example: "إدخال الأرقام (2+3) عبر لوحة المفاتيح، ثم جمعها في المعالج، ثم إظهار الناتج (5) على الشاشة.",
        imageQuery: "central processing unit microchip"
      }
    ],
    assessment: {
      question: "ما الفرق بين المكونات المادية والبرمجيات في الحاسب الآلي؟ اذكر مثالاً لكل منهما.",
      answer: "المكونات المادية هي الأجزاء الملموسة مثل الشاشة ولوحة المفاتيح، بينما البرمجيات هي البرامج غير الملموسة مثل نظام التشغيل ومتصفح الإنترنت."
    }
  },
  {
    id: "preset-sci",
    badge: "العلوم",
    title: "دورة الماء في الطبيعة",
    grade: "الصف الخامس الابتدائي",
    subject: "العلوم",
    duration: 45,
    notes: "تتبع حركة الماء المستمرة بين سطح الأرض والغلاف الجوي عبر التبخر والنتح والتكاثف والهطول.",
    objectives: [
      "أن يصف الطالب دورة الماء في الطبيعة وعلاقتها بطاقة الشمس.",
      "أن يوضّح الطالب الفرق بين عمليتي التبخر والتكاثف.",
      "أن يعدد الطالب أشكال الهطول وتأثيرها في تجديد المياه العذبة."
    ],
    strategies: ["العصف الذهني", "الاستقصاء الموجه", "التعلم التعاوني", "خرائط المفاهيم"],
    tools: ["السبورة التفاعلية", "مخطط دورة الماء", "تجربة التبخر والتكاثف", "صور طبيعية توضيحية"],
    skills: ["الملاحظة العلمية والاستنتاج", "التفسير والتعليل", "قراءة الرسوم والمخططات العلمية"],
    values: ["التأمل في عظمة الخالق", "ترشيد استهلاك المياه", "تحمل المسؤولية تجاه البيئة"],
    issues: ["الاستدامة البيئية والمحافظة على الموارد المائية", "التغيرات المناخية وأثرها على الموارد"],
    elements: [
      {
        title: "التبخر والنتح",
        summary: "تحوّل الماء السائل من البحار والمحيطات والنباتات إلى بخار ماء يتصاعد للجو بفعل حرارة الشمس.",
        example: "جفاف الملابس المبللة تحت أشعة الشمس أو تصاعد البخار من إناء ماء ساخن.",
        imageQuery: "water cycle evaporation ocean sun"
      },
      {
        title: "التكاثف وتكوّن الغيوم",
        summary: "يبرد بخار الماء في طبقات الجو العليا ويتحوّل إلى قطرات صغيرة تتجمع مكونة السحب والغيوم.",
        example: "تكوّن قطرات ماء على السطح الخارجي لكوب ماء بارد في يوم دافئ.",
        imageQuery: "cumulus clouds sky atmosphere"
      },
      {
        title: "الهطول والجريان السطحي",
        summary: "تتساقط قطرات الماء على هيئة مطر أو ثلج وتعود إلى الأنهار والبحار والمياه الجوفية.",
        example: "هطول الأمطار فوق الجبال وجريانها في الأودية والأنهار نحو البحر.",
        imageQuery: "rain precipitation river nature"
      }
    ],
    assessment: {
      question: "كيف تتكوّن السحب في الغلاف الجوي أثناء دورة الماء؟",
      answer: "يتصاعد بخار الماء الناتج عن التبخر إلى طبقات الجو الباردة فيتكاثف إلى قطرات ماء دقيقة تتجمع مكونة السحب."
    }
  },
  {
    id: "preset-math",
    badge: "الرياضيات",
    title: "الكسور الاعتيادية وتمثيلها",
    grade: "الصف الرابع الابتدائي",
    subject: "الرياضيات",
    duration: 45,
    notes: "فهم الكسر كجزء من كل متطابق والتمييز بين البسط والمقام وتمثيل الكسور بالرسم وخط الأعداد.",
    objectives: [
      "أن يميّز الطالب بين البسط والمقام في الكسر الاعتيادي.",
      "أن يمثّل الطالب الكسور البسيطة باستخدام الأشكال الهندسية المقسمة بالتساوي.",
      "أن يقرأ الطالب الكسور الاعتيادية ويكتبها بصورة صحيحة."
    ],
    strategies: ["التعلم باللعب", "فكّر - زاوج - شارك", "التعلم التعاوني", "التقويم التكويني"],
    tools: ["السبورة التفاعلية", "شرائح الكسور", "أشرطة الكسور الورقية", "بطاقات التحدي"],
    skills: ["حل المشكلات الرياضية", "التمثيل البصري والعددي", "الدقة والمقارنة"],
    values: ["العدل والإنصاف في القسمة", "الدقة والنظام", "المثابرة في الحل"],
    issues: ["الوعي المالي والاستهلاك الرشيد", "توظيف الرياضيات في الحياة اليومية"],
    elements: [
      {
        title: "مفهوم الجزء من الكل",
        summary: "تقسيم شكل كامل أو مجموعة إلى أجزاء متطابقة تماماً والتعبير عن جزء منها بكسر اعتيادي.",
        example: "تقطيع فطيرة بيتزا إلى 8 شرائح متساوية وأكل شريحة واحدة يمثل الكسر 1/8.",
        imageQuery: "pie chart fraction circle"
      },
      {
        title: "البسط والمقام",
        summary: "البسط يُكتب أعلى خط الكسر ويمثل الأجزاء المأخوذة، والمقام أسفل الخط ويمثل جميع الأجزاء المتطابقة.",
        example: "في الكسر 3/5: العدد 3 هو البسط والعدد 5 هو المقام.",
        imageQuery: "mathematics fractions chalkboard"
      },
      {
        title: "تمثيل الكسور على خط الأعداد",
        summary: "تقسيم المسافة بين الصفر والواحد إلى أجزاء متساوية لتحديد موضع الكسر بدقة.",
        example: "لتحديد الكسر 1/4 نقسّم المسافة بين 0 و 1 إلى 4 أجزاء متساوية ونقف عند العلامة الأولى.",
        imageQuery: "number line mathematics ruler"
      }
    ],
    assessment: {
      question: "في الكسر 3/4، ماذا يمثل الرقم 3 وماذا يمثل الرقم 4؟",
      answer: "يمثل الرقم 3 البسط (عدد الأجزاء المظللة أو المأخوذة)، ويمثل الرقم 4 المقام (العدد الكلي للأجزاء المتطابقة)."
    }
  }
];

export function createEmptyLessonPlan(): LessonPlan {
  return {
    title: "",
    grade: "",
    subject: "",
    date: getTodayIsoDate(),
    duration: 45,
    notes: "",
    objectives: [],
    elements: [],
    activeStrategies: [
      "العصف الذهني لاستدعاء الخبرات السابقة",
      "فكّر - زاوج - شارك لمناقشة المفاهيم",
      "التعلم التعاوني وخرائط المفاهيم",
      "التقويم التكويني الفوري"
    ],
    teachingTools: [
      "السبورة التفاعلية",
      "جهاز العرض والشرائح",
      "بطاقات المفاهيم الرقمية"
    ],
    skills: [
      "التفكير الناقد والتحليل",
      "حل المشكلات والتطبيق",
      "التواصل والعمل التعاوني"
    ],
    values: [
      "التعاون واحترام الرأي الآخر",
      "الأمانة العلمية والإتقان",
      "الانتماء وتحمل المسؤولية"
    ],
    issues: [
      "التعلم مدى الحياة",
      "التنمية المستدامة والمواطنة الإيجابية"
    ],
    assessment: {
      question: "",
      answer: ""
    },
    attachment: null,
    supportingAssets: []
  };
}

export function presetToLessonPlan(preset: QuickLessonPreset): LessonPlan {
  return {
    title: preset.title,
    grade: preset.grade,
    subject: preset.subject,
    date: getTodayIsoDate(),
    duration: preset.duration,
    notes: preset.notes,
    objectives: preset.objectives.map((text, idx) => ({
      id: `${preset.id}-obj-${idx + 1}`,
      text,
      achieved: false
    })),
    elements: preset.elements.map((el, idx) => ({
      id: `${preset.id}-el-${idx + 1}`,
      title: el.title,
      summary: el.summary,
      example: el.example,
      imageQuery: el.imageQuery
    })),
    activeStrategies: [...preset.strategies],
    teachingTools: [...preset.tools],
    skills: [...preset.skills],
    values: [...preset.values],
    issues: [...preset.issues],
    assessment: { ...preset.assessment },
    attachment: null,
    supportingAssets: []
  };
}

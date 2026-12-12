export type ViewMode = "planner" | "showcase" | "lessonplan";
export type ShowcaseTab = "smartboard" | "mindmap" | "cards" | "slides" | "video" | "games";
export type SlideAnimationType = "anim-fade" | "anim-slide" | "anim-zoom" | "anim-pulse" | "";

export interface LessonElement {
  id: string;
  title: string;
  summary: string;
  example?: string;
  imageQuery?: string;
}

export interface LessonObjective {
  id: string;
  text: string;
  achieved?: boolean;
}

export interface LessonAttachment {
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  extracted: boolean;
}

export interface LessonAssessment {
  question: string;
  answer: string;
}

export interface SupportingAsset {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  assignedTo: "auto" | string;
  sourceFile?: string;
}

export interface LessonPlan {
  title: string;
  grade: string;
  subject: string;
  date: string;
  duration: number;
  notes: string;
  objectives: LessonObjective[];
  elements: LessonElement[];
  activeStrategies: string[];
  teachingTools: string[];
  skills?: string[];
  values?: string[];
  issues?: string[];
  assessment: LessonAssessment;
  attachment: LessonAttachment | null;
  supportingAssets?: SupportingAsset[];
}

export interface IllustrativeImage {
  imageUrl: string;
  proxyUrl: string;
  thumbUrl: string;
  title: string;
  sourceName: string;
  sourcePageUrl: string;
}

export interface VideoScene {
  id: string;
  stepLabel: string;
  title: string;
  text: string;
  queryHint?: string;
  kind: "intro" | "concept" | "assessment";
}

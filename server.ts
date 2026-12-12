import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import JSZip from "jszip";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY غير مضبوط في إعدادات البيئة (Settings > Secrets).");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRawErrorInfo(error: unknown): {
  code?: number;
  status?: string;
  message: string;
  retryDelayMs?: number;
} {
  const rawMessage = error instanceof Error ? error.message : String(error || "");
  let code: number | undefined;
  let status: string | undefined;
  let message = rawMessage;
  let retryDelayMs: number | undefined;

  const anyErr = error as { status?: number; code?: number } | null;
  if (anyErr && typeof anyErr.status === "number") code = anyErr.status;
  if (anyErr && typeof anyErr.code === "number") code = anyErr.code;

  try {
    const jsonStart = rawMessage.indexOf("{");
    if (jsonStart !== -1) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ retryDelay?: string }>;
        };
      };
      if (parsed?.error) {
        code = parsed.error.code ?? code;
        status = parsed.error.status ?? status;
        message = parsed.error.message ?? message;
        const retryStr = parsed.error.details?.find((d) => typeof d.retryDelay === "string")?.retryDelay;
        if (retryStr) {
          const sec = parseFloat(retryStr.replace(/s$/i, ""));
          if (Number.isFinite(sec) && sec > 0) {
            retryDelayMs = Math.round(sec * 1000);
          }
        }
      }
    }
  } catch {
    // Keep original message
  }

  return { code, status, message, retryDelayMs };
}

function isRateLimitError(error: unknown): boolean {
  const info = extractRawErrorInfo(error);
  const msg = info.message.toLowerCase();
  return (
    info.code === 429 ||
    info.status === "RESOURCE_EXHAUSTED" ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("too many requests") ||
    msg.includes("resource_exhausted")
  );
}

function isTransientGeminiError(error: unknown): boolean {
  const info = extractRawErrorInfo(error);
  const msg = info.message.toLowerCase();
  return (
    isRateLimitError(error) ||
    info.code === 503 ||
    info.code === 500 ||
    info.code === 502 ||
    info.code === 504 ||
    info.status === "UNAVAILABLE" ||
    info.status === "INTERNAL" ||
    msg.includes("high demand") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("try again later") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout")
  );
}

function formatGeminiError(error: unknown): {
  statusCode: number;
  message: string;
  retryAfterSeconds?: number;
} {
  const info = extractRawErrorInfo(error);
  const lower = info.message.toLowerCase();
  const retryAfterSeconds = info.retryDelayMs
    ? Math.max(5, Math.min(60, Math.ceil(info.retryDelayMs / 1000)))
    : undefined;

  if (isRateLimitError(error)) {
    return {
      statusCode: 429,
      retryAfterSeconds: retryAfterSeconds || 20,
      message: `تم تجاوز حد الطلبات المؤقت لمفتاح API. يرجى الانتظار ${
        retryAfterSeconds || 20
      } ثانية ثم الضغط على إعادة المحاولة، أو التحقق من إعدادات الحصة في Settings > Secrets.`,
    };
  }
  if (info.code === 503 || info.status === "UNAVAILABLE" || lower.includes("high demand")) {
    return {
      statusCode: 503,
      retryAfterSeconds: 10,
      message:
        "تشهد خدمة تحليل الدروس ضغطاً مؤقتاً حالياً (503) رغم إعادة المحاولة تلقائياً. يرجى الانتظار بضع ثوانٍ ثم الضغط على إعادة المحاولة.",
    };
  }
  if (
    info.code === 403 ||
    info.code === 400 ||
    info.status === "PERMISSION_DENIED" ||
    lower.includes("api_key_invalid")
  ) {
    return {
      statusCode: info.code || 400,
      message: "تعذر التحقق من مفتاح GEMINI_API_KEY في Settings > Secrets.",
    };
  }

  return {
    statusCode: 500,
    message: info.message || "حدث خطأ غير متوقع أثناء تحليل ملف الدرس.",
  };
}

const modelCooldownUntil = new Map<string, number>();

function isModelInCooldown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  return Boolean(until && Date.now() < until);
}

function isGeminiQuotaCoolingDown(): boolean {
  return isModelInCooldown("gemini-4-hydrogen") && isModelInCooldown("gemini-3.1-flash-lite");
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  request: {
    contents: unknown;
    config?: Record<string, unknown>;
    preferLite?: boolean;
  }
) {
  const models = request.preferLite
    ? ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]
    : ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];

  // Put non-cooled models first
  const orderedModels = [
    ...models.filter((m) => !isModelInCooldown(m)),
    ...models.filter((m) => isModelInCooldown(m)),
  ];

  let lastError: unknown;
  for (let i = 0; i < orderedModels.length; i++) {
    const model = orderedModels[i];
    if (i > 0) {
      await sleep(700);
    }
    try {
      return await ai.models.generateContent({
        model,
        contents: request.contents as never,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          ...(request.config || {}),
        } as never,
      });
    } catch (err) {
      lastError = err;
      const info = extractRawErrorInfo(err);
      if (isRateLimitError(err)) {
        const cooldownMs = Math.max(15000, Math.min(60000, info.retryDelayMs || 25000));
        modelCooldownUntil.set(model, Date.now() + cooldownMs);
      }
      if (!isTransientGeminiError(err)) {
        throw err;
      }
    }
  }

  // One final short retry on the alternate model if retryDelay is small (<= 6s)
  const lastInfo = extractRawErrorInfo(lastError);
  if (lastInfo.retryDelayMs && lastInfo.retryDelayMs <= 6000) {
    await sleep(lastInfo.retryDelayMs + 250);
    return await ai.models.generateContent({
      model: orderedModels[orderedModels.length - 1],
      contents: request.contents as never,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        ...(request.config || {}),
      } as never,
    });
  }

  throw lastError;
}

function decodeXmlEntities(str: string): string {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractParagraphsFromWordXml(xmlString: string): string[] {
  if (!xmlString) return [];
  return xmlString
    .split(/<\/(?:w:p|p)>/i)
    .map((p) =>
      Array.from(p.matchAll(/<(?:w:t|w:delText)[^>]*>([\s\S]*?)<\/(?:w:t|w:delText)>/g))
        .map((m) => decodeXmlEntities(m[1]))
        .join("")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);
}

async function extractTextFromDocxBase64(base64Data: string): Promise<string> {
  const buffer = Buffer.from(base64Data, "base64");
  const zip = await JSZip.loadAsync(buffer);
  const candidateNames = [
    "word/document.xml",
    "word/header1.xml",
    "word/header2.xml",
    "word/footer1.xml",
  ];
  const lines: string[] = [];
  for (const name of candidateNames) {
    const file = zip.file(name);
    if (file) {
      const xml = await file.async("string");
      lines.push(...extractParagraphsFromWordXml(xml));
    }
  }
  return Array.from(new Set(lines)).join("\n");
}

interface WikimediaImageCandidate {
  imageUrl: string;
  proxyUrl: string;
  thumbUrl: string;
  title: string;
  sourceName: string;
  sourcePageUrl: string;
}

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "upload.wikimedia.org" ||
    host === "thumb.wikimedia.org" ||
    host === "commons.wikimedia.org" ||
    host === "en.wikipedia.org" ||
    host === "ar.wikipedia.org" ||
    host.endsWith(".wikimedia.org")
  );
}

async function searchWikipediaImages(query: string, lang: "en" | "ar" = "en"): Promise<WikimediaImageCandidate[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const endpoint = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    cleanQuery
  )}&gsrlimit=6&prop=pageimages|info&inprop=url&pithumbsize=1000&format=json&origin=*`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        "User-Agent": "SmartLessonPlanner/1.0 (educational web app)",
      },
    });
    clearTimeout(timeout);
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            fullurl?: string;
            thumbnail?: { source?: string; width?: number; height?: number };
          }
        >;
      };
    };

    const pages = Object.values(data?.query?.pages || {});
    const results: WikimediaImageCandidate[] = [];
    for (const p of pages) {
      const src = p.thumbnail?.source;
      if (!src) continue;
      const lower = src.toLowerCase();
      if (lower.endsWith(".svg") || lower.includes("flag_of") || lower.includes("icon")) {
        continue;
      }
      if ((p.thumbnail?.width || 0) < 180) continue;
      results.push({
        imageUrl: src,
        proxyUrl: `/api/image-proxy?url=${encodeURIComponent(src)}`,
        thumbUrl: src,
        title: p.title || cleanQuery,
        sourceName: lang === "ar" ? "ويكيبيديا العربية" : "Wikipedia",
        sourcePageUrl: p.fullurl || `https://${lang}.wikipedia.org`,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchWikimediaCommonsImages(query: string): Promise<WikimediaImageCandidate[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${cleanQuery} filetype:bitmap`
  )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1000&format=json&origin=*`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        "User-Agent": "SmartLessonPlanner/1.0 (educational web app)",
      },
    });
    clearTimeout(timeout);
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              descriptionurl?: string;
              mime?: string;
              width?: number;
            }>;
          }
        >;
      };
    };

    const pages = Object.values(data?.query?.pages || {});
    const results: WikimediaImageCandidate[] = [];
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      const src = info?.thumburl || info?.url;
      if (!src) continue;
      if (src.toLowerCase().endsWith(".svg")) continue;
      if (info?.mime && !info.mime.startsWith("image/") && !info.thumburl) continue;
      results.push({
        imageUrl: src,
        proxyUrl: `/api/image-proxy?url=${encodeURIComponent(src)}`,
        thumbUrl: src,
        title: (p.title || cleanQuery).replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
        sourceName: "Wikimedia Commons",
        sourcePageUrl: info?.descriptionurl || "https://commons.wikimedia.org",
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchWikimediaCommonsAny(query: string): Promise<WikimediaImageCandidate[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];
  const bitmap = await searchWikimediaCommonsImages(cleanQuery);
  if (bitmap.length > 0) return bitmap;

  // Also search Commons without filetype:bitmap (retrieves PNG thumbnails of SVG diagrams!)
  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    cleanQuery
  )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1000&format=json&origin=*`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: { "User-Agent": "SmartLessonPlanner/1.0 (educational web app)" },
    });
    clearTimeout(timeout);
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              descriptionurl?: string;
              mime?: string;
            }>;
          }
        >;
      };
    };
    const results: WikimediaImageCandidate[] = [];
    for (const p of Object.values(data?.query?.pages || {})) {
      const info = p.imageinfo?.[0];
      const src = info?.thumburl || info?.url;
      if (!src || src.toLowerCase().endsWith(".svg")) continue;
      results.push({
        imageUrl: src,
        proxyUrl: `/api/image-proxy?url=${encodeURIComponent(src)}`,
        thumbUrl: src,
        title: (p.title || cleanQuery).replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
        sourceName: "Wikimedia Commons",
        sourcePageUrl: info?.descriptionurl || "https://commons.wikimedia.org",
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function findIllustrativeImages(queries: string[]): Promise<WikimediaImageCandidate[]> {
  const uniqueQueries = Array.from(new Set(queries.map((q) => q.trim()).filter(Boolean)));
  for (const q of uniqueQueries) {
    const isArabic = /[\u0600-\u06FF]/.test(q);
    const wpPrimary = await searchWikipediaImages(q, isArabic ? "ar" : "en");
    if (wpPrimary.length > 0) return wpPrimary;

    const commons = await searchWikimediaCommonsAny(q);
    if (commons.length > 0) return commons;
  }
  return [];
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSvgMarkup(raw: string): string | null {
  if (!raw) return null;
  const start = raw.search(/<svg[\s>]/i);
  const end = raw.search(/<\/svg>/i);
  if (start === -1 || end === -1 || end <= start) return null;

  let svg = raw.slice(start, end + 6);
  // Strip any executable or external-linking elements/attributes
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(iframe|object|embed|link|meta)[^>]*>([\s\S]*?<\/\1>)?/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:xlink:)?href\s*=\s*("https?:[^"]*"|'https?:[^']*'|"javascript:[^"]*"|'javascript:[^']*')/gi, "");

  // Ensure explicit dimensions & namespace on root <svg> tag
  svg = svg.replace(/^<svg([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs;
    if (!/xmlns\s*=/i.test(nextAttrs)) nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
    if (!/viewBox\s*=/i.test(nextAttrs)) nextAttrs += ' viewBox="0 0 800 450"';
    if (!/\bwidth\s*=/i.test(nextAttrs)) nextAttrs += ' width="800"';
    if (!/\bheight\s*=/i.test(nextAttrs)) nextAttrs += ' height="450"';
    return `<svg${nextAttrs}>`;
  });

  return svg;
}

function buildFallbackEducationalSvg(title: string, summary: string, subject: string): string {
  const combined = `${subject} ${title} ${summary}`;
  const isScience = /(علوم|أحياء|فيزياء|كيمياء|خلية|ماء|نبات|طاقة|فضاء|شمس|جسم|science|bio|chem|phys)/i.test(combined);
  const isMath = /(رياضيات|هندسة|جبر|عدد|كسر|مثلث|دائرة|معادلة|math|geo|calc)/i.test(combined);
  const isTech = /(حاسب|تقنية|برمجة|شبكة|حاسوب|ذكاء|خوارزم|computer|tech|code|data)/i.test(combined);
  const isGeo = /(جغرافيا|خريطة|أرض|قارة|مناخ|تضاريس|تاريخ|حضارة|geo|history|earth)/i.test(combined);

  const palettes = isScience
    ? { bg1: "#064e3b", bg2: "#0f766e", accent: "#34d399", soft: "#a7f3d0" }
    : isMath
    ? { bg1: "#1e1b4b", bg2: "#1d4ed8", accent: "#60a5fa", soft: "#bfdbfe" }
    : isTech
    ? { bg1: "#0f172a", bg2: "#0369a1", accent: "#38bdf8", soft: "#bae6fd" }
    : isGeo
    ? { bg1: "#7c2d12", bg2: "#b45309", accent: "#fbbf24", soft: "#fde68a" }
    : { bg1: "#0f294a", bg2: "#0e7a52", accent: "#fde68a", soft: "#d1fae5" };

  const motif = isScience
    ? `<circle cx="400" cy="185" r="82" fill="none" stroke="${palettes.soft}" stroke-width="3" stroke-opacity="0.35"/>
       <ellipse cx="400" cy="185" rx="115" ry="42" transform="rotate(-28 400 185)" fill="none" stroke="${palettes.accent}" stroke-width="3"/>
       <ellipse cx="400" cy="185" rx="115" ry="42" transform="rotate(28 400 185)" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-opacity="0.7"/>
       <circle cx="400" cy="185" r="22" fill="${palettes.accent}"/>
       <circle cx="485" cy="135" r="9" fill="#fde68a"/>
       <circle cx="315" cy="235" r="8" fill="#ffffff"/>`
    : isMath
    ? `<polygon points="400,95 495,255 305,255" fill="${palettes.accent}" fill-opacity="0.22" stroke="${palettes.soft}" stroke-width="3.5"/>
       <circle cx="400" cy="195" r="64" fill="none" stroke="#fde68a" stroke-width="3" stroke-dasharray="8 6"/>
       <rect x="210" y="135" width="76" height="76" rx="12" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2.5"/>
       <path d="M515 245 L595 145 L625 190" fill="none" stroke="${palettes.accent}" stroke-width="4" stroke-linecap="round"/>`
    : isTech
    ? `<rect x="335" y="125" width="130" height="110" rx="18" fill="#0f172a" fill-opacity="0.7" stroke="${palettes.accent}" stroke-width="3"/>
       <circle cx="240" cy="145" r="22" fill="${palettes.accent}" fill-opacity="0.35" stroke="${palettes.soft}" stroke-width="2.5"/>
       <circle cx="240" cy="225" r="22" fill="${palettes.accent}" fill-opacity="0.35" stroke="${palettes.soft}" stroke-width="2.5"/>
       <circle cx="560" cy="185" r="26" fill="#fde68a" fill-opacity="0.35" stroke="#fde68a" stroke-width="2.5"/>
       <line x1="262" y1="145" x2="335" y2="165" stroke="${palettes.soft}" stroke-width="2.5"/>
       <line x1="262" y1="225" x2="335" y2="195" stroke="${palettes.soft}" stroke-width="2.5"/>
       <line x1="465" y1="185" x2="534" y2="185" stroke="#fde68a" stroke-width="2.5"/>
       <circle cx="400" cy="180" r="20" fill="${palettes.accent}"/>`
    : `<circle cx="400" cy="175" r="78" fill="${palettes.accent}" fill-opacity="0.2" stroke="${palettes.soft}" stroke-width="3"/>
       <path d="M295 250 Q355 155 415 220 T515 170 L535 265 L285 265 Z" fill="${palettes.accent}" fill-opacity="0.45"/>
       <circle cx="475" cy="120" r="24" fill="#fde68a" fill-opacity="0.88"/>
       <path d="M230 265 H570" stroke="#ffffff" stroke-opacity="0.4" stroke-width="3" stroke-linecap="round"/>`;

  const shortTitle = escapeXml((title || "مفهوم الدرس").slice(0, 48));
  const shortSubject = escapeXml((subject || "رسم توضيحي تعليمي").slice(0, 32));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palettes.bg1}"/>
      <stop offset="100%" stop-color="${palettes.bg2}"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect width="800" height="450" fill="url(#grid)"/>
  <circle cx="120" cy="90" r="140" fill="${palettes.accent}" fill-opacity="0.12"/>
  <circle cx="690" cy="360" r="160" fill="#ffffff" fill-opacity="0.06"/>
  ${motif}
  <rect x="130" y="302" width="540" height="96" rx="22" fill="#0f172a" fill-opacity="0.62" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1.5"/>
  <text x="400" y="338" text-anchor="middle" fill="${palettes.soft}" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="18" font-weight="700">${shortSubject}</text>
  <text x="400" y="374" text-anchor="middle" fill="#ffffff" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="28" font-weight="800">${shortTitle}</text>
</svg>`;
}

const generatedSvgStore = new Map<string, string>();
const extractLessonCache = new Map<string, unknown>();
const lessonImagesCache = new Map<string, Record<string, WikimediaImageCandidate[]>>();

const ARABIC_SUBJECT_HINTS: Array<[RegExp, string]> = [
  [/(علوم|أحياء|نبات|خلية|ماء|تبخر|تكاثف|هضم|تنفس|بيئة)/i, "biology science diagram"],
  [/(فيزياء|طاقة|كهرباء|مغناطيس|ضوء|حرارة|قوة|حركة)/i, "physics experiment diagram"],
  [/(كيمياء|ذرة|جزيء|تفاعل|عنصر|محلول)/i, "chemistry molecule laboratory"],
  [/(رياضيات|هندسة|جبر|كسر|مثلث|دائرة|معادلة|نسبة|إحصاء)/i, "mathematics geometry diagram"],
  [/(حاسب|تقنية|برمجة|خوارزم|شبكة|حاسوب|ذكاء|بيانات)/i, "computer science architecture"],
  [/(جغرافيا|خريطة|أرض|قارة|مناخ|تضاريس|كوكب|فضاء)/i, "geography earth map"],
  [/(تاريخ|حضارة|إسلام|تراث|آثار|قرآن|حديث|فقه)/i, "Islamic architecture manuscript"],
  [/(لغتي|عربي|نحو|إملاء|بلاغة|قراءة|أدب|شعر)/i, "Arabic calligraphy book"],
];

function getLocalVisualHints(text: string): string[] {
  const hints: string[] = [];
  for (const [pattern, enQuery] of ARABIC_SUBJECT_HINTS) {
    if (pattern.test(text)) hints.push(enQuery);
  }
  return hints;
}

function storeGeneratedSvg(key: string, svg: string): string {
  if (generatedSvgStore.size >= 250) {
    const firstKey = generatedSvgStore.keys().next().value;
    if (firstKey) generatedSvgStore.delete(firstKey);
  }
  generatedSvgStore.set(key, svg);
  return `/api/generated-illustration/${encodeURIComponent(key)}`;
}

async function generateAiIllustrationSvg(
  ai: GoogleGenAI | null,
  params: { key: string; title: string; summary: string; lessonTitle: string; subject: string }
): Promise<{ url: string; generatedByAi: boolean }> {
  const existing = generatedSvgStore.get(params.key);
  if (existing) {
    return { url: `/api/generated-illustration/${encodeURIComponent(params.key)}`, generatedByAi: true };
  }

  if (ai && !isGeminiQuotaCoolingDown()) {
    try {
      const prompt = `Create a clean, vibrant, classroom-ready educational vector illustration in pure SVG (width="800" height="450" viewBox="0 0 800 450") for this lesson concept:
Lesson: "${params.lessonTitle}"
Subject: "${params.subject}"
Concept: "${params.title}"
Details: "${params.summary}"

Requirements:
- Return ONLY raw valid <svg ...>...</svg> markup (no markdown fences).
- Draw rich, recognizable visual educational artwork/diagrams (shapes, gradients, icons, arrows, scenes, objects representing "${params.title}").
- Use harmonious rich colors with high contrast so it looks like a polished textbook illustration.
- Keep text minimal (you may include a concise Arabic title "${params.title}" or 1-3 short labels with font-family="Cairo, Tahoma, Arial, sans-serif").
- Do NOT use <script>, <foreignObject>, external image URLs, or event attributes.`;

      const resp = await generateContentWithRetry(ai, { contents: prompt, preferLite: true });
      const cleanSvg = sanitizeSvgMarkup((resp.text ?? "").trim());
      if (cleanSvg) {
        const url = storeGeneratedSvg(params.key, cleanSvg);
        return { url, generatedByAi: true };
      }
    } catch {
      // Fall back to deterministic themed vector illustration
    }
  }

  const fallbackSvg = buildFallbackEducationalSvg(params.title, params.summary, params.subject);
  const url = storeGeneratedSvg(params.key, fallbackSvg);
  return { url, generatedByAi: false };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Extract structured lesson metadata (title, grade, subject, objectives, concepts, strategies, tools, assessment)
  app.post("/api/extract-lesson", async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, textContent } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        textContent?: string;
      };

      if (!fileName && !textContent && !base64Data) {
        res.status(400).json({ error: "يرجى إرفاق ملف أو نص للدرس لتحليله." });
        return;
      }

      const ai = getGeminiClient();
      const safeFileName = String(fileName || "lesson");
      const safeMime = String(mimeType || "application/octet-stream");
      let extractedText = String(textContent || "").trim();

      const isDocx =
        /\.docx$/i.test(safeFileName) ||
        safeMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

      if (isDocx && base64Data && !extractedText) {
        try {
          extractedText = await extractTextFromDocxBase64(base64Data);
        } catch {
          // Keep going if zip extraction fails
        }
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      const prompt = `حلّل ملف الدرس المرفق (${safeFileName}) بدقة تربوية عالية واستخرج جميع عناصره باللغة العربية الفصحى الواضحة:
- عنوان الدرس (title)
- الصف أو المرحلة الدراسية (grade) — إن لم يُذكر صراحة استنتجه بدقة من مستوى المحتوى أو اذكر الصف الأقرب
- المادة الدراسية (subject)
- الأهداف التعليمية السلوكية للدرس (objectives): من 3 إلى 6 أهداف تبدأ بصياغة سلوكية مثل "أن يتعرف الطالب على..."
- المفاهيم والمحاور الأساسية للدرس (elements): من 3 إلى 7 مفاهيم، لكل مفهوم: عنوان المفهوم (title)، وشرحه التربوي الموجز والمبسط (summary)، ومثال تطبيقي واضح ومألوف للطلاب (example)، وكلمتا بحث بالإنجليزية مناسبتان للبحث عن صورة توضيحية على الإنترنت (imageQuery)
- ملخص وتمهيد الدرس (notes)
- استراتيجيات التعلم النشط المناسبة (activeStrategies)
- الوسائل التعليمية المناسبة (teachingTools)
- المهارات المستهدفة والمتضمنة في الدرس (skills): من 2 إلى 4 مهارات
- القيم التربوية والأخلاقية المتضمنة في الدرس (values): من 2 إلى 4 قيم
- القضايا المعاصرة أو التربوية المتضمنة بالدرس (issues): من 2 إلى 3 قضايا (مثل المواطنة الرقمية، الاستدامة البيئية، الصحة، العمل الجماعي...)
- سؤال تقييم ختامي (assessment.question) وإجابته النموذجية (assessment.answer)
${extractedText ? `\nالنص المستخرج من الملف:\n${extractedText.slice(0, 12000)}` : ""}`;

      parts.push({ text: prompt });

      const supportsInline =
        Boolean(base64Data) && (safeMime.startsWith("image/") || safeMime === "application/pdf");

      if (supportsInline && base64Data) {
        parts.push({
          inlineData: {
            mimeType: safeMime,
            data: base64Data,
          },
        });
      }

      const cacheHash = crypto
        .createHash("sha256")
        .update(`${safeFileName}|${safeMime}|${extractedText}|${base64Data || ""}`)
        .digest("hex");

      const cachedExtraction = extractLessonCache.get(cacheHash);
      if (cachedExtraction) {
        res.json({ ok: true, extracted: cachedExtraction, cached: true });
        return;
      }

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          systemInstruction:
            "أنت خبير مناهج وطرق تدريس. استخرج بيانات الدرس من الملف بدقة عالية باللغة العربية. لا تترك عنوان الدرس أو المفاهيم أو الأهداف فارغة أبداً، وقدّم صياغة تربوية مبسطة مع أمثلة واضحة جاهزة للعرض على السبورة.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "عنوان الدرس" },
              grade: { type: Type.STRING, description: "الصف أو المرحلة الدراسية" },
              subject: { type: Type.STRING, description: "المادة الدراسية" },
              notes: { type: Type.STRING, description: "ملخص وتمهيد الدرس" },
              objectives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "الأهداف التعليمية السلوكية للدرس",
              },
              elements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: "اسم المفهوم أو المحور" },
                    summary: { type: Type.STRING, description: "شرح مبسط وموجز للمفهوم" },
                    example: { type: Type.STRING, description: "مثال تطبيقي مبسط يوضح المفهوم للطلاب" },
                    imageQuery: {
                      type: Type.STRING,
                      description: "2-4 English keywords for searching an educational photo on Wikimedia/Wikipedia",
                    },
                  },
                  required: ["title", "summary", "example", "imageQuery"],
                },
                description: "قائمة المفاهيم والمحاور الأساسية في الدرس",
              },
              activeStrategies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "استراتيجيات التعلم النشط",
              },
              teachingTools: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "الوسائل التعليمية",
              },
              skills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "المهارات المستهدفة والمتضمنة بالدرس",
              },
              values: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "القيم التربوية المتضمنة بالدرس",
              },
              issues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "القضايا المتضمنة بالدرس",
              },
              assessment: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ["question", "answer"],
              },
            },
            required: ["title", "grade", "subject", "objectives", "elements", "notes", "skills", "values", "issues", "assessment"],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      if (extractLessonCache.size >= 50) {
        const firstKey = extractLessonCache.keys().next().value;
        if (firstKey) extractLessonCache.delete(firstKey);
      }
      extractLessonCache.set(cacheHash, parsed);
      res.json({ ok: true, extracted: parsed });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.statusCode).json({
        ok: false,
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  // Fetch illustrative internet images (Wikimedia-first to preserve API quota + local educational SVG fallback)
  app.post("/api/lesson-images", async (req, res) => {
    try {
      const { lessonTitle, subject, scenes } = req.body as {
        lessonTitle?: string;
        subject?: string;
        scenes?: Array<{ id: string; title: string; summary: string; queryHint?: string }>;
      };

      if (!Array.isArray(scenes) || scenes.length === 0) {
        res.status(400).json({ ok: false, error: "قائمة المشاهد مطلوبة." });
        return;
      }

      const cacheKey = `${lessonTitle || ""}|${subject || ""}|${scenes
        .map((s) => `${s.id}:${s.title}:${s.queryHint || ""}`)
        .join(",")}`;
      const cachedImages = lessonImagesCache.get(cacheKey);
      if (cachedImages) {
        res.json({ ok: true, sceneImages: cachedImages });
        return;
      }

      // Pass 1: Search Wikipedia/Wikimedia directly with local hints (consumes ZERO Gemini quota)
      const pass1Results: Record<string, WikimediaImageCandidate[]> = {};
      await Promise.all(
        scenes.map(async (scene) => {
          const localHints = getLocalVisualHints(`${subject || ""} ${lessonTitle || ""} ${scene.title}`);
          const candidates = [
            scene.queryHint || "",
            scene.title,
            lessonTitle || "",
            ...localHints,
            subject || "",
          ].filter(Boolean);
          pass1Results[scene.id] = await findIllustrativeImages(candidates);
        })
      );

      // Pass 2: Only if any scene still has 0 images AND Gemini is not in 429 cooldown, make ONE light query call
      const missingScenes = scenes.filter((s) => (pass1Results[s.id] || []).length === 0);
      if (missingScenes.length > 0 && !isGeminiQuotaCoolingDown()) {
        try {
          const ai = getGeminiClient();
          const prompt = `Lesson: "${lessonTitle || ""}" (${subject || ""})
Missing visual queries for:
${missingScenes.map((s) => `- id: "${s.id}", title: "${s.title}"`).join("\n")}

Return 2 concrete visual English Wikipedia/Wikimedia search queries per id.`;

          const aiResp = await generateContentWithRetry(ai, {
            contents: prompt,
            preferLite: true,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    queries: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ["id", "queries"],
                },
              },
            },
          });

          const parsedQueries = JSON.parse((aiResp.text ?? "[]").trim()) as Array<{
            id: string;
            queries: string[];
          }>;
          await Promise.all(
            parsedQueries.map(async (item) => {
              if (item.id && Array.isArray(item.queries) && item.queries.length > 0) {
                const extra = await findIllustrativeImages(item.queries);
                if (extra.length > 0) {
                  pass1Results[item.id] = extra;
                }
              }
            })
          );
        } catch {
          // Silently skip query refinement if Gemini is busy/rate-limited
        }
      }

      const sceneImages: Record<string, WikimediaImageCandidate[]> = {};
      for (const scene of scenes) {
        const found = pass1Results[scene.id] || [];
        const fallbackUrl = `/api/concept-illustration?title=${encodeURIComponent(
          scene.title
        )}&summary=${encodeURIComponent(scene.summary || "")}&subject=${encodeURIComponent(
          subject || lessonTitle || ""
        )}`;

        const fallbackItem: WikimediaImageCandidate = {
          imageUrl: fallbackUrl,
          proxyUrl: fallbackUrl,
          thumbUrl: fallbackUrl,
          title: `رسم توضيحي: ${scene.title}`,
          sourceName: "رسم توضيحي تعليمي",
          sourcePageUrl: "",
        };

        sceneImages[scene.id] = found.length > 0 ? [...found.slice(0, 3), fallbackItem] : [fallbackItem];
      }

      if (lessonImagesCache.size >= 100) {
        const firstKey = lessonImagesCache.keys().next().value;
        if (firstKey) lessonImagesCache.delete(firstKey);
      }
      lessonImagesCache.set(cacheKey, sceneImages);

      res.json({ ok: true, sceneImages });
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر جلب الصور التوضيحية.";
      res.status(500).json({ ok: false, error: message });
    }
  });

  // On-demand AI educational illustration generator for any slide or scene
  app.post("/api/generate-illustration", async (req, res) => {
    try {
      const { id, title, summary, lessonTitle, subject } = req.body as {
        id?: string;
        title?: string;
        summary?: string;
        lessonTitle?: string;
        subject?: string;
      };

      let ai: GoogleGenAI | null = null;
      try {
        ai = getGeminiClient();
      } catch {
        ai = null;
      }

      const key = `${id || "scene"}_${Date.now()}`;
      const generated = await generateAiIllustrationSvg(ai, {
        key,
        title: title || lessonTitle || "مفهوم الدرس",
        summary: summary || "",
        lessonTitle: lessonTitle || "",
        subject: subject || "",
      });

      const candidate: WikimediaImageCandidate = {
        imageUrl: generated.url,
        proxyUrl: generated.url,
        thumbUrl: generated.url,
        title: `رسم توضيحي: ${title || lessonTitle || "الدرس"}`,
        sourceName: generated.generatedByAi ? "رسم توضيحي ذكي للدرس" : "رسم توضيحي تعليمي",
        sourcePageUrl: "",
      };

      res.json({ ok: true, image: candidate });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.statusCode).json({ ok: false, error: formatted.message });
    }
  });

  app.get("/api/generated-illustration/:key", (req, res) => {
    const svg = generatedSvgStore.get(String(req.params.key || ""));
    if (!svg) {
      const fallback = buildFallbackEducationalSvg("رسم توضيحي", "", "");
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(fallback);
      return;
    }
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(svg);
  });

  app.get("/api/concept-illustration", (req, res) => {
    const title = String(req.query.title || "مفهوم الدرس");
    const summary = String(req.query.summary || "");
    const subject = String(req.query.subject || "");
    const svg = buildFallbackEducationalSvg(title, summary, subject);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(svg);
  });

  // Search internet images manually for a custom query
  app.get("/api/search-images", async (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      if (!q) {
        res.status(400).json({ ok: false, error: "أدخل كلمة البحث أولاً." });
        return;
      }

      const [wpAr, wpEn, commons] = await Promise.all([
        /[\u0600-\u06FF]/.test(q) ? searchWikipediaImages(q, "ar") : Promise.resolve([]),
        searchWikipediaImages(q, "en"),
        searchWikimediaCommonsImages(q),
      ]);

      const merged = [...wpAr, ...wpEn, ...commons];
      const unique = Array.from(new Map(merged.map((item) => [item.imageUrl, item])).values()).slice(0, 12);

      res.json({ ok: true, images: unique });
    } catch (error) {
      const message = error instanceof Error ? error.message : "فشل البحث عن الصور.";
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Safe image proxy for Wikimedia / Wikipedia images (enables CORS for canvas & html2canvas)
  app.get("/api/image-proxy", async (req, res) => {
    try {
      const rawUrl = String(req.query.url || "");
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" || !isAllowedImageHost(parsed.hostname)) {
        res.status(400).send("Invalid image host");
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: {
          "User-Agent": "SmartLessonPlanner/1.0 (educational web app)",
        },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(upstream.status).send("Upstream image error");
        return;
      }

      const contentType = upstream.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        res.status(415).send("Not an image");
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).send("Image proxy failed");
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

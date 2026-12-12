import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import type { LessonPlan } from "../types/lesson";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function triggerDownload(url: string, fileName: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function savePdfBlob(pdf: jsPDF, fileName: string) {
  const blob = pdf.output("blob");
  const blobUrl = URL.createObjectURL(blob);
  triggerDownload(blobUrl, fileName);
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 20000);
}

function sanitizeFileBase(fileBaseName: string): string {
  return (
    String(fileBaseName || "lesson")
      .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, "_")
      .slice(0, 48) || "lesson"
  );
}

let colorCanvasCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, string>();

function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (!colorCanvasCtx && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    colorCanvasCtx = c.getContext("2d", { willReadFrequently: true });
  }
  return colorCanvasCtx;
}

function cssColorToRgba(expr: string): string {
  const key = expr.trim();
  const cached = colorCache.get(key);
  if (cached) return cached;

  const ctx = getColorCanvasCtx();
  if (!ctx) return key;

  try {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0, 0, 0, 0)";
    ctx.fillStyle = key;
    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const alpha = Number((data[3] / 255).toFixed(3));
    const rgba = `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
    colorCache.set(key, rgba);
    return rgba;
  } catch {
    return "rgba(0, 0, 0, 0)";
  }
}

const MODERN_COLOR_FN_NAMES = ["oklch", "oklab", "lch", "lab", "hwb", "color-mix", "color"];

function isIdentChar(ch: string | undefined): boolean {
  return Boolean(ch && /[a-zA-Z0-9_-]/.test(ch));
}

function replaceModernColorFunctions(input: string, skipIfVar = false): string {
  if (!input) return input;
  let result = input;

  // Strip CSS Color 4 gradient interpolation syntax like "to top in oklab" or "(in oklab,"
  result = result.replace(
    /([(,\s])in\s+(?:oklab|oklch|lab|lch|srgb(?:-linear)?|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz(?:-d50|-d65)?|hsl|hwb)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?(?=\s*,|\s+to\s|\s+\d|\s+[a-z-]+\s*,)/gi,
    (_, prefix: string) => (prefix === "(" ? "(" : "")
  );

  const lower = result.toLowerCase();
  let out = "";
  let cursor = 0;

  while (cursor < result.length) {
    let earliestIdx = -1;
    let matchedName = "";

    for (const fn of MODERN_COLOR_FN_NAMES) {
      let searchFrom = cursor;
      while (searchFrom < lower.length) {
        const idx = lower.indexOf(fn, searchFrom);
        if (idx === -1) break;
        const prevChar = idx > 0 ? lower[idx - 1] : "";
        let afterIdx = idx + fn.length;
        while (afterIdx < lower.length && /\s/.test(lower[afterIdx])) {
          afterIdx += 1;
        }
        if (!isIdentChar(prevChar) && lower[afterIdx] === "(") {
          if (earliestIdx === -1 || idx < earliestIdx) {
            earliestIdx = idx;
            matchedName = fn;
          }
          break;
        }
        searchFrom = idx + fn.length;
      }
    }

    if (earliestIdx === -1) {
      out += result.slice(cursor);
      break;
    }

    out += result.slice(cursor, earliestIdx);

    // Find matching closing parenthesis accounting for nested calls
    const openParenIdx = result.indexOf("(", earliestIdx + matchedName.length);
    let depth = 0;
    let closeIdx = -1;
    for (let i = openParenIdx; i < result.length; i++) {
      if (result[i] === "(") depth += 1;
      else if (result[i] === ")") {
        depth -= 1;
        if (depth === 0) {
          closeIdx = i;
          break;
        }
      }
    }

    if (closeIdx === -1) {
      out += result.slice(earliestIdx);
      break;
    }

    const fullExpr = result.slice(earliestIdx, closeIdx + 1);
    if (skipIfVar && /var\s*\(/i.test(fullExpr)) {
      out += fullExpr;
    } else {
      out += cssColorToRgba(fullExpr);
    }
    cursor = closeIdx + 1;
  }

  return out;
}

const COLOR_STYLE_PROPS: Array<[string, keyof CSSStyleDeclaration]> = [
  ["color", "color"],
  ["background-color", "backgroundColor"],
  ["border-top-color", "borderTopColor"],
  ["border-right-color", "borderRightColor"],
  ["border-bottom-color", "borderBottomColor"],
  ["border-left-color", "borderLeftColor"],
  ["outline-color", "outlineColor"],
  ["text-decoration-color", "textDecorationColor"],
  ["column-rule-color", "columnRuleColor"],
  ["caret-color", "caretColor"],
  ["fill", "fill"],
  ["stroke", "stroke"],
  ["stop-color", "stopColor"],
  ["flood-color", "floodColor"],
  ["lighting-color", "lightingColor"],
  ["box-shadow", "boxShadow"],
  ["text-shadow", "textShadow"],
  ["background-image", "backgroundImage"],
  ["list-style-image", "listStyleImage"],
  ["border-image-source", "borderImageSource"],
  ["-webkit-text-stroke-color", "webkitTextStrokeColor"]
];

const UNSUPPORTED_COLOR_PATTERN = /(oklch|oklab|lch|lab|hwb|color-mix|color\(|in\s+oklab|in\s+oklch)/i;

function sanitizeClonedNodeColors(
  node: Element,
  computedView: Window
) {
  const cs = computedView.getComputedStyle(node);
  const style = (node as HTMLElement | SVGElement).style;
  if (!style) return;

  for (const [cssProp, jsProp] of COLOR_STYLE_PROPS) {
    const val = String(cs[jsProp] || cs.getPropertyValue(cssProp) || "");
    if (val && UNSUPPORTED_COLOR_PATTERN.test(val)) {
      const safeVal = replaceModernColorFunctions(val, false);
      if (safeVal && safeVal !== val) {
        style.setProperty(cssProp, safeVal, "important");
      }
    }
  }
}

function sanitizeClonedDocumentForHtml2Canvas(
  clonedDoc: Document,
  clonedEl: HTMLElement
) {
  const view = clonedDoc.defaultView || window;

  // 1. If capturing an offscreen container or child inside one, isolate cleanly at (0, 0)
  const offscreenRoot = clonedEl.closest("[data-export-offscreen='1']") as HTMLElement | null;
  if (offscreenRoot) {
    const targetToIsolate = clonedEl;
    clonedDoc.body.innerHTML = "";
    clonedDoc.body.style.margin = "0";
    clonedDoc.body.style.padding = "0";
    clonedDoc.body.style.background = "transparent";
    targetToIsolate.style.setProperty("position", "relative", "important");
    targetToIsolate.style.setProperty("left", "0px", "important");
    targetToIsolate.style.setProperty("top", "0px", "important");
    targetToIsolate.style.setProperty("opacity", "1", "important");
    targetToIsolate.style.setProperty("visibility", "visible", "important");
    targetToIsolate.style.setProperty("pointer-events", "auto", "important");
    clonedDoc.body.appendChild(targetToIsolate);
  }

  // 2. Expand scrollable/zoomed containers (e.g. wide radial mindmap) so nothing is clipped
  if (clonedEl.scrollWidth > clonedEl.clientWidth) {
    clonedEl.style.setProperty("overflow", "visible", "important");
    clonedEl.style.setProperty("width", `${clonedEl.scrollWidth}px`, "important");
  }

  // 3. Remove any broken images so canvas never taints or stalls
  const imgs = Array.from(clonedEl.querySelectorAll("img"));
  for (const img of imgs) {
    if (!img.complete || img.naturalWidth === 0) {
      img.remove();
    }
  }

  // 4. Sanitize computed colors on root, body, target element, and all descendants
  if (clonedDoc.documentElement) {
    sanitizeClonedNodeColors(clonedDoc.documentElement, view);
  }
  if (clonedDoc.body) {
    sanitizeClonedNodeColors(clonedDoc.body, view);
  }
  sanitizeClonedNodeColors(clonedEl, view);
  const descendants = clonedEl.querySelectorAll("*");
  for (let i = 0; i < descendants.length; i++) {
    sanitizeClonedNodeColors(descendants[i], view);
  }

  // 5. Also sanitize inline <style> blocks so html2canvas doesn't choke on CSS rules/vars
  const styleTags = clonedDoc.querySelectorAll("style");
  for (let i = 0; i < styleTags.length; i++) {
    const tag = styleTags[i];
    if (tag.textContent && UNSUPPORTED_COLOR_PATTERN.test(tag.textContent)) {
      tag.textContent = replaceModernColorFunctions(tag.textContent, true);
    }
  }
}

async function waitForImagesAndFonts(element: HTMLElement) {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 1200))
      ]);
    }
  } catch {
    // Ignore font wait failures
  }

  const imgs = Array.from(element.querySelectorAll("img"));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          window.setTimeout(done, 2500);
        })
    )
  );
}

async function renderElementToCanvas(
  element: HTMLElement,
  backgroundColor: string
): Promise<HTMLCanvasElement> {
  await waitForImagesAndFonts(element);

  const isOffscreen = Boolean(element.closest("[data-export-offscreen='1']"));
  const targetWidth = Math.max(element.scrollWidth, element.offsetWidth, element.clientWidth);
  const targetHeight = Math.max(element.scrollHeight, element.offsetHeight, element.clientHeight);

  return html2canvas(element, {
    scale: 2,
    useCORS: true,
    allowTaint: false,
    logging: false,
    backgroundColor,
    scrollX: 0,
    scrollY: 0,
    width: targetWidth || undefined,
    height: targetHeight || undefined,
    windowWidth: Math.max(window.innerWidth, (targetWidth || 1200) + 80),
    windowHeight: Math.max(window.innerHeight, (targetHeight || 800) + 80),
    x: isOffscreen ? 0 : undefined,
    y: isOffscreen ? 0 : undefined,
    onclone: (clonedDoc, clonedEl) => {
      sanitizeClonedDocumentForHtml2Canvas(clonedDoc, clonedEl);
    }
  });
}

export async function exportDomElementAsPng(
  element: HTMLElement | null,
  fileBaseName: string,
  backgroundColor = "#ffffff"
): Promise<string> {
  if (!element) {
    throw new Error("تعذر العثور على العنصر المطلوب تصديره.");
  }

  const fileName = `${sanitizeFileBase(fileBaseName)}.png`;
  const canvas = await renderElementToCanvas(element, backgroundColor);
  const dataUrl = canvas.toDataURL("image/png", 1.0);
  triggerDownload(dataUrl, fileName);
  return fileName;
}

export async function exportDomElementAsPdf(
  element: HTMLElement | null,
  fileBaseName: string,
  options?: {
    backgroundColor?: string;
    orientation?: "portrait" | "landscape";
  }
): Promise<string> {
  if (!element) {
    throw new Error("تعذر العثور على العنصر المطلوب حفظه بصيغة PDF.");
  }

  const backgroundColor = options?.backgroundColor || "#ffffff";
  const canvas = await renderElementToCanvas(element, backgroundColor);

  const orientation =
    options?.orientation || (canvas.width >= canvas.height ? "landscape" : "portrait");

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4"
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;

  const imgWidthMm = usableWidth;
  const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;

  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  if (imgHeightMm <= usableHeight) {
    const yOffset = margin + (usableHeight - imgHeightMm) / 2;
    pdf.addImage(imgData, "JPEG", margin, yOffset, imgWidthMm, imgHeightMm);
  } else {
    // Multi-page vertical slicing for tall content like Lesson Plan or Games worksheet
    const pxPerMm = canvas.width / imgWidthMm;
    const sliceHeightPx = Math.floor(usableHeight * pxPerMm);
    let offsetPx = 0;
    let pageIdx = 0;

    while (offsetPx < canvas.height) {
      const currentSlicePx = Math.min(sliceHeightPx, canvas.height - offsetPx);
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = currentSlicePx;
      const ctx = sliceCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          offsetPx,
          canvas.width,
          currentSlicePx,
          0,
          0,
          canvas.width,
          currentSlicePx
        );
      }

      if (pageIdx > 0) pdf.addPage();
      const sliceHeightMm = currentSlicePx / pxPerMm;
      pdf.addImage(
        sliceCanvas.toDataURL("image/jpeg", 0.95),
        "JPEG",
        margin,
        margin,
        imgWidthMm,
        sliceHeightMm
      );

      offsetPx += currentSlicePx;
      pageIdx += 1;
    }
  }

  const fileName = `${sanitizeFileBase(fileBaseName)}.pdf`;
  savePdfBlob(pdf, fileName);
  return fileName;
}

export async function exportElementsAsMultiPagePdf(
  elements: HTMLElement[],
  fileBaseName: string,
  options?: {
    backgroundColor?: string;
    orientation?: "portrait" | "landscape";
  }
): Promise<string> {
  const validElements = elements.filter(Boolean);
  if (validElements.length === 0) {
    throw new Error("لا توجد عناصر متاحة للتصدير.");
  }

  const backgroundColor = options?.backgroundColor || "#0f172a";
  const orientation = options?.orientation || "landscape";

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4"
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;

  for (let i = 0; i < validElements.length; i++) {
    const el = validElements[i];
    const canvas = await renderElementToCanvas(el, backgroundColor);

    const ratio = Math.min(usableWidth / canvas.width, usableHeight / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const x = (pageWidth - drawW) / 2;
    const y = (pageHeight - drawH) / 2;

    if (i > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", x, y, drawW, drawH);
  }

  const fileName = `${sanitizeFileBase(fileBaseName)}.pdf`;
  savePdfBlob(pdf, fileName);
  return fileName;
}

export function buildStandaloneLessonHtml(plan: LessonPlan): string {
  const objectivesHtml = (plan.objectives || [])
    .map(
      (obj, idx) =>
        `<li style="margin-bottom:6px;">${idx + 1}. ${escapeHtml(obj.text)}</li>`
    )
    .join("");

  const elementsListHtml = (plan.elements || [])
    .map(
      (el, i) => `
      <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;margin-bottom:10px;">
        <div style="font-weight:800;color:#0f172a;margin-bottom:4px;">${i + 1}. ${escapeHtml(el.title)}</div>
        <div style="font-size:14px;color:#475569;line-height:1.7;">${escapeHtml(el.summary)}</div>
      </div>
    `
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(plan.title || "خطة الدرس")}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'Cairo', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
    .box { max-width: 920px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 28px; }
    .meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; color: #475569; margin: 10px 0 18px; }
    .board { background: #143324; color: #f8fafc; border: 6px solid #78350f; border-radius: 18px; padding: 20px; margin-top: 18px; }
  </style>
</head>
<body>
  <div class="box">
    <h1 style="margin:0;font-size:24px;font-weight:800;">${escapeHtml(plan.title || "درس تعليمي")}</h1>
    <div class="meta">
      <span><strong>الصف:</strong> ${escapeHtml(plan.grade || "غير محدد")}</span>
      <span>·</span>
      <span><strong>المادة:</strong> ${escapeHtml(plan.subject || "غير محددة")}</span>
      <span>·</span>
      <span><strong>المدة:</strong> ${escapeHtml(plan.duration || 45)} دقيقة</span>
    </div>
    ${plan.notes ? `<p style="line-height:1.8;color:#334155;">${escapeHtml(plan.notes)}</p>` : ""}
    ${
      objectivesHtml
        ? `<h2 style="font-size:18px;margin-top:20px;">الأهداف التعليمية</h2><ul style="padding-right:18px;color:#1e293b;line-height:1.8;">${objectivesHtml}</ul>`
        : ""
    }
    <h2 style="font-size:18px;margin-top:20px;">مفاهيم ومحاور الدرس</h2>
    ${elementsListHtml}
    <div class="board">
      <div style="font-size:13px;color:#fde68a;font-weight:800;margin-bottom:6px;">سؤال التقييم</div>
      <div style="font-size:16px;font-weight:700;">${escapeHtml(plan.assessment?.question || "")}</div>
      ${
        plan.assessment?.answer
          ? `<div style="font-size:13px;color:#bbf7d0;margin-top:10px;">الإجابة النموذجية: ${escapeHtml(plan.assessment.answer)}</div>`
          : ""
      }
    </div>
  </div>
</body>
</html>`;
}

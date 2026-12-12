import JSZip from "jszip";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { IllustrativeImage, LessonPlan, SupportingAsset } from "../types/lesson";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedSupportingResult {
  assets: SupportingAsset[];
  extractedTexts: string[];
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("تعذر قراءة الملف المساعد."));
    reader.readAsDataURL(blob);
  });
}

async function downscaleImageDataUrl(
  dataUrl: string,
  mimeType: string,
  maxWidth = 1100
): Promise<string> {
  if (mimeType === "image/svg+xml" || dataUrl.startsWith("data:image/svg+xml")) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= maxWidth || img.naturalWidth === 0) {
        resolve(dataUrl);
        return;
      }
      const scale = maxWidth / img.naturalWidth;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const targetMime = mimeType === "image/png" ? "image/png" : "image/jpeg";
      resolve(canvas.toDataURL(targetMime, 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function decodeXmlEntities(str: string): string {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractParagraphsFromXml(xml: string): string {
  const lines: string[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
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
  if (lines.length === 0) {
    return decodeXmlEntities(xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  }
  return Array.from(new Set(lines)).join("\n");
}

function guessMimeFromExt(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}

export async function extractSupportingFiles(
  files: FileList | File[],
  defaultAssignedTo: "auto" | string = "auto"
): Promise<ExtractedSupportingResult> {
  const fileArray = Array.from(files);
  const assets: SupportingAsset[] = [];
  const extractedTexts: string[] = [];

  for (const file of fileArray) {
    const lowerName = file.name.toLowerCase();
    const isImage =
      file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(lowerName);
    const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
    const isDocx =
      lowerName.endsWith(".docx") ||
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const isPlain = /\.(txt|md)$/i.test(lowerName) || file.type.startsWith("text/");

    if (isImage) {
      const rawUrl = await readBlobAsDataUrl(file);
      const mimeType = file.type || guessMimeFromExt(file.name);
      const cleanUrl = await downscaleImageDataUrl(rawUrl, mimeType);
      assets.push({
        id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name.replace(/\.[^.]+$/, ""),
        dataUrl: cleanUrl,
        mimeType,
        assignedTo: defaultAssignedTo,
        sourceFile: file.name
      });
      continue;
    }

    if (isDocx) {
      try {
        const buf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);

        const docXml = zip.file("word/document.xml");
        if (docXml) {
          const xmlStr = await docXml.async("string");
          const txt = extractParagraphsFromXml(xmlStr);
          if (txt) extractedTexts.push(txt);
        }

        const mediaEntries = Object.keys(zip.files)
          .filter((name) => /^word\/media\/.+\.(png|jpe?g|webp|gif|svg)$/i.test(name))
          .sort();

        for (let i = 0; i < mediaEntries.length; i++) {
          const entryName = mediaEntries[i];
          const entry = zip.file(entryName);
          if (!entry) continue;
          const blob = await entry.async("blob");
          const mimeType = guessMimeFromExt(entryName);
          const rawUrl = await readBlobAsDataUrl(new Blob([blob], { type: mimeType }));
          const cleanUrl = await downscaleImageDataUrl(rawUrl, mimeType);
          assets.push({
            id: `sup-docx-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${file.name.replace(/\.[^.]+$/, "")} - صورة ${i + 1}`,
            dataUrl: cleanUrl,
            mimeType,
            assignedTo: defaultAssignedTo,
            sourceFile: file.name
          });
        }
      } catch {
        // Ignore broken docx archive
      }
      continue;
    }

    if (isPdf) {
      try {
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        const maxPages = Math.min(pdf.numPages, 10);
        const pageTexts: string[] = [];

        for (let p = 1; p <= maxPages; p++) {
          const page = await pdf.getPage(p);
          const textContent = await page.getTextContent();
          const pageTxt = textContent.items
            .map((item) => ("str" in item ? item.str : ""))
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (pageTxt) pageTexts.push(pageTxt);

          const baseViewport = page.getViewport({ scale: 1 });
          const targetWidth = 1000;
          const scale = Math.min(2, Math.max(0.8, targetWidth / Math.max(1, baseViewport.width)));
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement("canvas");
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
            assets.push({
              id: `sup-pdf-${Date.now()}-${p}-${Math.random().toString(36).slice(2, 6)}`,
              name: `${file.name.replace(/\.[^.]+$/, "")} · صفحة ${p}`,
              dataUrl,
              mimeType: "image/jpeg",
              assignedTo: defaultAssignedTo,
              sourceFile: file.name
            });
          }
        }

        if (pageTexts.length > 0) {
          extractedTexts.push(pageTexts.join("\n"));
        }
      } catch {
        // Ignore unreadable PDF
      }
      continue;
    }

    if (isPlain) {
      const text = await file.text();
      if (text.trim()) extractedTexts.push(text.trim());
    }
  }

  return { assets, extractedTexts };
}

function assetToIllustrativeImage(asset: SupportingAsset): IllustrativeImage {
  return {
    imageUrl: asset.dataUrl,
    proxyUrl: asset.dataUrl,
    thumbUrl: asset.dataUrl,
    title: asset.name,
    sourceName: asset.sourceFile ? `ملف الدرس (${asset.sourceFile})` : "صورة مرفقة للدرس",
    sourcePageUrl: ""
  };
}

function scoreKeywordOverlap(assetName: string, targetText: string): number {
  const words = targetText
    .toLowerCase()
    .split(/[\s،,.;:()\-_/]+/)
    .filter((w) => w.length >= 2);
  const haystack = assetName.toLowerCase();
  let score = 0;
  for (const w of words) {
    if (haystack.includes(w)) score += 1;
  }
  return score;
}

/**
 * Merges uploaded supporting lesson images into every lesson slot:
 * - Explicitly assigned assets go first for their target slot.
 * - "auto" assets match by filename overlap first, then distribute across unassigned slots.
 * - All uploaded supporting assets are also included as selectable candidates on every slot.
 */
export function resolveSupportingImagesForLesson(
  plan: LessonPlan
): Record<string, IllustrativeImage[]> {
  const assets = plan.supportingAssets || [];
  if (assets.length === 0) return {};

  const slotDefs = [
    { id: "scene-intro", text: `${plan.title} ${plan.subject} ${plan.notes}` },
    ...plan.elements.map((el) => ({
      id: el.id,
      text: `${el.title} ${el.imageQuery || ""} ${el.summary}`
    })),
    { id: "scene-outro", text: `${plan.title} ${plan.assessment.question}` }
  ];

  const primaryBySlot: Record<string, SupportingAsset[]> = {};
  for (const slot of slotDefs) {
    primaryBySlot[slot.id] = [];
  }

  const autoAssets: SupportingAsset[] = [];

  for (const asset of assets) {
    if (asset.assignedTo && asset.assignedTo !== "auto" && primaryBySlot[asset.assignedTo]) {
      primaryBySlot[asset.assignedTo].push(asset);
    } else {
      autoAssets.push(asset);
    }
  }

  // Match "auto" assets by filename keyword similarity first
  const remainingAuto: SupportingAsset[] = [];
  for (const asset of autoAssets) {
    let bestSlotId = "";
    let bestScore = 0;
    for (const slot of slotDefs) {
      if (primaryBySlot[slot.id].length > 0) continue;
      const score = scoreKeywordOverlap(asset.name, slot.text);
      if (score > bestScore) {
        bestScore = score;
        bestSlotId = slot.id;
      }
    }
    if (bestSlotId && bestScore > 0) {
      primaryBySlot[bestSlotId].push(asset);
    } else {
      remainingAuto.push(asset);
    }
  }

  // Distribute any remaining "auto" assets evenly across empty slots first, then cycle
  const emptySlots = slotDefs.filter((s) => primaryBySlot[s.id].length === 0);
  remainingAuto.forEach((asset, idx) => {
    const target =
      emptySlots[idx] || slotDefs[idx % Math.max(1, slotDefs.length)];
    if (target) {
      primaryBySlot[target.id].push(asset);
    }
  });

  const allImages = assets.map(assetToIllustrativeImage);
  const result: Record<string, IllustrativeImage[]> = {};

  for (const slot of slotDefs) {
    const assigned = primaryBySlot[slot.id].map(assetToIllustrativeImage);
    const assignedUrls = new Set(assigned.map((i) => i.imageUrl));
    const others = allImages.filter((i) => !assignedUrls.has(i.imageUrl));
    result[slot.id] = [...assigned, ...others];
  }

  return result;
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IllustrativeImage, LessonPlan } from "../types/lesson";
import {
  extractSupportingFiles,
  resolveSupportingImagesForLesson
} from "../utils/supportingFiles";

export interface LessonImagesState {
  imagesById: Record<string, IllustrativeImage[]>;
  selectedUrlById: Record<string, string>;
  brokenUrls: Record<string, boolean>;
  isLoading: boolean;
  getSelectedImage: (id: string) => { url: string; meta?: IllustrativeImage };
  selectImageForId: (id: string, url: string) => void;
  markBroken: (url: string) => void;
  refreshAllImages: () => Promise<void>;
  searchCustomImagesForId: (id: string, query: string) => Promise<number>;
  addSupportingFilesForId: (id: string, files: FileList | File[]) => Promise<number>;
}

function buildFallbackCandidate(
  title: string,
  summary: string,
  subject: string
): IllustrativeImage {
  const url = `/api/concept-illustration?title=${encodeURIComponent(
    title || "مفهوم الدرس"
  )}&summary=${encodeURIComponent(summary || "")}&subject=${encodeURIComponent(subject || "")}`;
  return {
    imageUrl: url,
    proxyUrl: url,
    thumbUrl: url,
    title: `رسم توضيحي: ${title || "مفهوم الدرس"}`,
    sourceName: "رسم توضيحي تعليمي",
    sourcePageUrl: ""
  };
}

export function useLessonImages(
  plan: LessonPlan,
  onUpdatePlan: React.Dispatch<React.SetStateAction<LessonPlan>>,
  onNotify?: (msg: string) => void
): LessonImagesState {
  const [webImagesById, setWebImagesById] = useState<Record<string, IllustrativeImage[]>>({});
  const [selectedUrlById, setSelectedUrlById] = useState<Record<string, string>>({});
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(false);

  const signature = `${plan.title}|${plan.subject}|${plan.elements
    .map((e) => `${e.id}:${e.title}:${e.imageQuery || ""}`)
    .join(",")}`;
  const prevSignatureRef = useRef<string>("");

  const supportingImagesById = useMemo(() => resolveSupportingImagesForLesson(plan), [plan]);

  const supportingSig = useMemo(
    () =>
      (plan.supportingAssets || [])
        .map((a) => `${a.id}:${a.assignedTo}`)
        .join(","),
    [plan.supportingAssets]
  );

  // Combine uploaded lesson images FIRST, then Wikimedia internet images
  const imagesById = useMemo(() => {
    const allIds = new Set([
      ...Object.keys(supportingImagesById),
      ...Object.keys(webImagesById)
    ]);
    const merged: Record<string, IllustrativeImage[]> = {};
    for (const id of allIds) {
      const localList = supportingImagesById[id] || [];
      const webList = webImagesById[id] || [];
      const seen = new Set(localList.map((i) => i.imageUrl));
      merged[id] = [...localList, ...webList.filter((i) => !seen.has(i.imageUrl))];
    }
    return merged;
  }, [supportingImagesById, webImagesById]);

  // Whenever supporting lesson files are added or reassigned, prioritize them cleanly
  useEffect(() => {
    if (!supportingSig) return;
    setSelectedUrlById((prev) => {
      const next = { ...prev };
      for (const [id, list] of Object.entries(supportingImagesById)) {
        if (list.length > 0) {
          const topSupporting = list[0].proxyUrl || list[0].imageUrl;
          // If current selection isn't already one of the supporting files, switch to the newly merged supporting image
          const currentIsSupporting = list.some(
            (item) => (item.proxyUrl || item.imageUrl) === prev[id]
          );
          if (!currentIsSupporting) {
            next[id] = topSupporting;
          }
        }
      }
      return next;
    });
  }, [supportingSig, supportingImagesById]);

  const refreshAllImages = useCallback(async () => {
    if (!plan.title.trim() && plan.elements.length === 0) return;

    const signatureChanged = prevSignatureRef.current !== signature;
    prevSignatureRef.current = signature;

    const scenes = [
      {
        id: "scene-intro",
        title: plan.title || "مقدمة الدرس",
        summary: plan.notes || plan.title,
        queryHint: `${plan.subject || ""} ${plan.title || ""}`.trim()
      },
      ...plan.elements.map((el) => ({
        id: el.id,
        title: el.title,
        summary: el.summary,
        queryHint: el.imageQuery || el.title
      })),
      {
        id: "scene-outro",
        title: plan.title || "تقويم الدرس",
        summary: plan.assessment.question || plan.title,
        queryHint: `${plan.title || ""} classroom learning`.trim()
      }
    ];

    setIsLoading(true);
    if (!signatureChanged) {
      setBrokenUrls({});
    }

    try {
      const resp = await fetch("/api/lesson-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonTitle: plan.title,
          subject: plan.subject,
          scenes
        })
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        sceneImages?: Record<string, IllustrativeImage[]>;
      };

      if (resp.ok && data.ok && data.sceneImages) {
        setWebImagesById(data.sceneImages);
        setBrokenUrls({});
        setSelectedUrlById((prev) => {
          const next: Record<string, string> = signatureChanged ? {} : { ...prev };
          for (const [id, imgs] of Object.entries(data.sceneImages!)) {
            const supList = supportingImagesById[id] || [];
            if (supList.length > 0) {
              const current = next[id];
              const isStillSup = supList.some(
                (item) => (item.proxyUrl || item.imageUrl) === current
              );
              if (!isStillSup) {
                next[id] = supList[0].proxyUrl || supList[0].imageUrl;
              }
              continue;
            }
            if (!imgs || imgs.length === 0) continue;
            const current = next[id];
            const stillExists =
              Boolean(current) &&
              imgs.some((item) => (item.proxyUrl || item.imageUrl) === current);
            if (!stillExists) {
              next[id] = imgs[0].proxyUrl || imgs[0].imageUrl;
            }
          }
          return next;
        });
        return;
      }
      throw new Error("failed");
    } catch {
      const fallbackMap: Record<string, IllustrativeImage[]> = {};
      for (const sc of scenes) {
        const fb = buildFallbackCandidate(sc.title, sc.summary, plan.subject || plan.title);
        fallbackMap[sc.id] = [fb];
      }
      setWebImagesById(fallbackMap);
      onNotify?.("تم تجهيز صور بديلة لعناصر الدرس.");
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    void refreshAllImages();
  }, [refreshAllImages]);

  const searchCustomImagesForId = useCallback(
    async (id: string, query: string): Promise<number> => {
      const clean = query.trim();
      if (!clean) return 0;
      const resp = await fetch(`/api/search-images?q=${encodeURIComponent(clean)}`);
      const data = (await resp.json()) as {
        ok?: boolean;
        images?: IllustrativeImage[];
      };
      if (resp.ok && data.ok && data.images && data.images.length > 0) {
        const fb = buildFallbackCandidate(clean, "", plan.subject || plan.title);
        const list = [...data.images, fb];
        setWebImagesById((prev) => ({ ...prev, [id]: list }));
        const firstUrl = list[0].proxyUrl || list[0].imageUrl;
        setSelectedUrlById((prev) => ({ ...prev, [id]: firstUrl }));
        return data.images.length;
      }
      return 0;
    },
    [plan.subject, plan.title]
  );

  const addSupportingFilesForId = useCallback(
    async (id: string, files: FileList | File[]): Promise<number> => {
      const { assets, extractedTexts } = await extractSupportingFiles(files, id);
      if (assets.length === 0 && extractedTexts.length === 0) {
        return 0;
      }

      onUpdatePlan((prev) => {
        const existingAssets = prev.supportingAssets || [];
        const updatedNotes =
          !prev.notes.trim() && extractedTexts.length > 0
            ? extractedTexts.join("\n\n").slice(0, 1200)
            : prev.notes;
        return {
          ...prev,
          notes: updatedNotes,
          supportingAssets: [...existingAssets, ...assets]
        };
      });

      if (assets[0]) {
        setSelectedUrlById((prev) => ({ ...prev, [id]: assets[0].dataUrl }));
      }
      return assets.length;
    },
    [onUpdatePlan]
  );

  const selectImageForId = useCallback((id: string, url: string) => {
    setSelectedUrlById((prev) => ({ ...prev, [id]: url }));
  }, []);

  const markBroken = useCallback((url: string) => {
    if (!url) return;
    setBrokenUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const getSelectedImage = useCallback(
    (id: string) => {
      const list = imagesById[id] || [];
      const chosenUrl = selectedUrlById[id];
      const chosenMeta = chosenUrl
        ? list.find((item) => (item.proxyUrl || item.imageUrl) === chosenUrl)
        : undefined;

      if (chosenUrl && chosenMeta && !brokenUrls[chosenUrl]) {
        return { url: chosenUrl, meta: chosenMeta };
      }

      const fallbackMeta = list.find((item) => {
        const u = item.proxyUrl || item.imageUrl;
        return Boolean(u) && !brokenUrls[u];
      });
      const fallbackUrl = fallbackMeta ? fallbackMeta.proxyUrl || fallbackMeta.imageUrl : "";
      return { url: fallbackUrl, meta: fallbackMeta };
    },
    [imagesById, selectedUrlById, brokenUrls]
  );

  return {
    imagesById,
    selectedUrlById,
    brokenUrls,
    isLoading,
    getSelectedImage,
    selectImageForId,
    markBroken,
    refreshAllImages,
    searchCustomImagesForId,
    addSupportingFilesForId
  };
}

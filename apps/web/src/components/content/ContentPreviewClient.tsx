"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { fetchApi } from "@/lib/api";

type Slide = {
  id: string;
  order: number;
  role: string;
  headline: string | null;
  subheadline: string | null;
  body: string | null;
  keyPoint: string | null;
  claimLevel: string;
  evidenceNote: string | null;
  visualDirection: Record<string, unknown> | null;
};

type ContentImage = {
  id: string;
  slideId: string | null;
  role: string;
  publicUrl: string | null;
  pipelineStatus: string | null;
};

type ContentDetail = {
  id: string;
  type: string;
  status: string;
  imagePipelineStatus: string;
  title: string | null;
  hook: string | null;
  caption: string | null;
  hashtags: string[];
  cta: string | null;
  attributionText: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  model: string | null;
  provider: string | null;
  totalEstimatedCost: number | null;
  editedByHuman: boolean;
  slides: Slide[];
  images: ContentImage[];
  newsId: string | null;
};

const claimColor: Record<string, string> = {
  FACT: "bg-emerald-50 border-emerald-200",
  INFERENCE: "bg-sky-50 border-sky-200",
  MIXED: "bg-violet-50 border-violet-200",
  NONE: "bg-slate-50 border-slate-200",
};

export function ContentPreviewClient({ contentId }: { contentId: string }) {
  const [content, setContent] = useState<ContentDetail | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchApi<ContentDetail>(`/contents/${contentId}`);
      setContent(data);
      setIndex(0);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    }
  }, [contentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveMeta() {
    if (!content) return;
    setSaving(true);
    try {
      const updated = await fetchApi<ContentDetail>(`/contents/${content.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: content.title,
          caption: content.caption,
          hashtags: content.hashtags,
          cta: content.cta,
          attributionText: content.attributionText,
        }),
      });
      setContent(updated);
    } catch (err) {
      alert(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  }

  async function regenerate(mode: "full" | "writing") {
    setBusy(true);
    try {
      const path =
        mode === "full"
          ? `/contents/${contentId}/regenerate`
          : `/contents/${contentId}/regenerate-writing`;
      const result = await fetchApi<{ content?: ContentDetail } | ContentDetail>(
        path,
        { method: "POST", body: "{}" },
      );
      const next =
        "content" in (result as { content?: ContentDetail }) &&
        (result as { content?: ContentDetail }).content
          ? (result as { content: ContentDetail }).content
          : (result as ContentDetail);
      setContent(next);
    } catch (err) {
      alert(err instanceof Error ? err.message : "재생성 실패");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function generateImages() {
    setImageBusy("generate");
    try {
      await fetchApi(`/contents/${contentId}/images/generate`, {
        method: "POST",
        body: "{}",
      });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "이미지 생성 실패");
    } finally {
      setImageBusy(null);
    }
  }

  async function renderImages() {
    setImageBusy("render");
    try {
      await fetchApi(`/contents/${contentId}/images/render`, {
        method: "POST",
        body: "{}",
      });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "렌더 실패");
    } finally {
      setImageBusy(null);
    }
  }

  async function regenerateSlideImage(slideId: string) {
    setImageBusy(`slide-${slideId}`);
    try {
      await fetchApi(
        `/contents/${contentId}/slides/${slideId}/images/regenerate`,
        { method: "POST", body: "{}" },
      );
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "슬라이드 이미지 재생성 실패");
    } finally {
      setImageBusy(null);
    }
  }

  if (!content) {
    return (
      <p className="text-sm text-[var(--muted)]">{error || "불러오는 중…"}</p>
    );
  }

  const slide = content.slides[index];
  const slideImage =
    content.images.find(
      (img) =>
        img.slideId === slide?.id &&
        (img.role === "RENDERED" || img.role === "BACKGROUND"),
    ) ?? null;
  const previewUrl =
    content.images.find(
      (img) => img.slideId === slide?.id && img.role === "RENDERED",
    )?.publicUrl ??
    content.images.find(
      (img) => img.slideId === slide?.id && img.role === "BACKGROUND",
    )?.publicUrl ??
    null;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="space-y-3">
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] border border-[var(--border)] bg-black text-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-xs">
            <div className="h-7 w-7 rounded-full bg-white/20" />
            <div>
              <p className="font-semibold">instagram_preview</p>
              <p className="text-white/60">
                {content.type} · {content.imagePipelineStatus}
              </p>
            </div>
          </div>
          <div className="relative aspect-square bg-gradient-to-br from-slate-800 to-slate-950">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={`Slide ${index + 1}`}
                className="h-full w-full object-cover"
              />
            ) : slide ? (
              <div className="flex h-full flex-col justify-between p-5">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-emerald-300">
                    {slide.claimLevel}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold leading-snug">
                    {slide.headline}
                  </h3>
                  {slide.subheadline ? (
                    <p className="mt-2 text-sm text-white/70">{slide.subheadline}</p>
                  ) : null}
                  <p className="mt-4 text-sm leading-relaxed text-white/85">
                    {slide.body}
                  </p>
                </div>
                {slide.keyPoint ? (
                  <p className="rounded-lg bg-white/10 px-3 py-2 text-xs">
                    {slide.keyPoint}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="p-5 text-sm text-white/60">슬라이드 없음</p>
            )}
          </div>
          <div className="flex items-center justify-between px-4 py-3 text-xs">
            <button
              type="button"
              disabled={index <= 0}
              onClick={() => setIndex((v) => Math.max(0, v - 1))}
              className="disabled:opacity-40"
            >
              이전
            </button>
            <span>
              {index + 1} / {content.slides.length || 1}
            </span>
            <button
              type="button"
              disabled={index >= content.slides.length - 1}
              onClick={() =>
                setIndex((v) => Math.min(content.slides.length - 1, v + 1))
              }
              className="disabled:opacity-40"
            >
              다음
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void regenerate("full")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            전체 재생성
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void regenerate("writing")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            문장만 재생성
          </button>
          <button
            type="button"
            disabled={imageBusy !== null}
            onClick={() => void generateImages()}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            {imageBusy === "generate" ? "이미지 생성 중…" : "이미지 생성"}
          </button>
          <button
            type="button"
            disabled={imageBusy !== null}
            onClick={() => void renderImages()}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            {imageBusy === "render" ? "렌더 중…" : "텍스트 렌더"}
          </button>
          {content.newsId ? (
            <Link
              href={`/news/${content.newsId}`}
              className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm"
            >
              뉴스
            </Link>
          ) : null}
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid gap-2 md:grid-cols-2">
          <Meta label="Status" value={content.status} />
          <Meta label="Image Pipeline" value={content.imagePipelineStatus} />
          <Meta label="Type" value={content.type} />
          <Meta
            label="Model"
            value={`${content.provider ?? "-"} / ${content.model ?? "-"}`}
          />
          <Meta
            label="AI Cost"
            value={
              content.totalEstimatedCost != null
                ? `$${content.totalEstimatedCost}`
                : "-"
            }
          />
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Title</span>
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={content.title ?? ""}
            onChange={(e) => setContent({ ...content, title: e.target.value })}
          />
        </label>

        <div className="space-y-2">
          <h3 className="font-semibold">Slides</h3>
          {content.slides.map((item) => (
            <div
              key={item.id}
              className={`rounded-md border px-3 py-2 text-sm ${claimColor[item.claimLevel] ?? claimColor.NONE}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold">
                  #{item.order} {item.role} · {item.claimLevel}
                </p>
                <button
                  type="button"
                  disabled={imageBusy !== null}
                  onClick={() => void regenerateSlideImage(item.id)}
                  className="text-xs text-[var(--accent)] disabled:opacity-50"
                >
                  {imageBusy === `slide-${item.id}` ? "재생성…" : "이미지 재생성"}
                </button>
              </div>
              <p className="mt-1 font-medium">{item.headline}</p>
              <p className="mt-1 whitespace-pre-wrap">{item.body}</p>
              {item.evidenceNote ? (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  evidence: {item.evidenceNote}
                </p>
              ) : null}
              {slideImage?.slideId === item.id ? (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  image: {slideImage.role} ({slideImage.pipelineStatus ?? "n/a"})
                </p>
              ) : null}
            </div>
          ))}
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Caption</span>
          <textarea
            className="min-h-40 w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={content.caption ?? ""}
            onChange={(e) => setContent({ ...content, caption: e.target.value })}
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Hashtags (space separated)</span>
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={content.hashtags.join(" ")}
            onChange={(e) =>
              setContent({
                ...content,
                hashtags: e.target.value
                  .split(/\s+/)
                  .map((v) => v.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>

        <p className="text-sm text-[var(--muted)]">
          Source: {content.attributionText || content.sourceName || "-"}{" "}
          {content.sourceUrl ? `(${content.sourceUrl})` : ""}
        </p>

        <button
          type="button"
          disabled={saving}
          onClick={() => void saveMeta()}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "저장 중…" : "수정 저장 (EDITED)"}
        </button>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-[#f8fafc] px-3 py-2 text-sm">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

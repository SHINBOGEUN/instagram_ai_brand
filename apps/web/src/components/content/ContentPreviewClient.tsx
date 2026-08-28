"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";

type SlideImage = {
  id: string;
  assetRole: string;
  status: string;
  publicUrl: string | null;
  width: number | null;
  height: number | null;
  isLatest: boolean;
  errorMessage: string | null;
};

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
  images: SlideImage[];
};

type ContentDetail = {
  id: string;
  type: string;
  status: string;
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
  imagePipelineStatus: string;
  imageEstimatedCost: number | null;
  editedByHuman: boolean;
  slides: Slide[];
  newsId: string | null;
};

const claimColor: Record<string, string> = {
  FACT: "bg-emerald-50 border-emerald-200",
  INFERENCE: "bg-sky-50 border-sky-200",
  MIXED: "bg-violet-50 border-violet-200",
  NONE: "bg-slate-50 border-slate-200",
};

const pipelineBadge: Record<string, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700",
  GENERATING: "bg-amber-100 text-amber-800",
  PARTIAL: "bg-orange-100 text-orange-800",
  READY: "bg-emerald-100 text-emerald-800",
  FAILED: "bg-red-100 text-red-800",
};

export function ContentPreviewClient({ contentId }: { contentId: string }) {
  const [content, setContent] = useState<ContentDetail | null>(null);
  const [index, setIndex] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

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
      const updated = await adminApi<ContentDetail>(`/contents/${content.id}`, {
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
    const costNote =
      mode === "full"
        ? "전체 재생성은 LLM을 다시 호출하며 비용이 발생합니다. 진행할까요?"
        : "문장 재생성은 LLM을 다시 호출하며 비용이 발생합니다. 진행할까요?";
    if (!window.confirm(costNote)) return;

    setBusy(true);
    try {
      const path =
        mode === "full"
          ? `/contents/${contentId}/regenerate`
          : `/contents/${contentId}/regenerate-writing`;
      const result = await adminApi<{ content?: ContentDetail } | ContentDetail>(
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

  async function imageAction(
    action: "generateAll" | "generateSlide" | "renderAll" | "renderSlide",
  ) {
    if (action === "generateAll" || action === "generateSlide") {
      const providerHint =
        "이미지 생성은 현재 IMAGE_PROVIDER(Gemini/FLUX/Mock)를 호출합니다. 유료 provider면 비용이 발생합니다. 진행할까요?";
      if (!window.confirm(providerHint)) return;
    }

    setImageBusy(true);
    try {
      const slide = content?.slides[index];
      let path = "";
      if (action === "generateAll") path = `/contents/${contentId}/images/generate`;
      if (action === "generateSlide" && slide)
        path = `/contents/${contentId}/slides/${slide.id}/images/generate`;
      if (action === "renderAll") path = `/contents/${contentId}/images/render`;
      if (action === "renderSlide" && slide)
        path = `/contents/${contentId}/slides/${slide.id}/images/render`;
      if (!path) return;

      const updated = await adminApi<ContentDetail>(path, {
        method: "POST",
        body: "{}",
      });
      setContent(updated);
    } catch (err) {
      alert(err instanceof Error ? err.message : "이미지 작업 실패");
      await load();
    } finally {
      setImageBusy(false);
    }
  }

  if (!content) {
    return (
      <p className="text-sm text-[var(--muted)]">{error || "불러오는 중…"}</p>
    );
  }

  const slide = content.slides[index];
  const rendered = slide?.images?.find(
    (img) => img.assetRole === "RENDERED" && img.isLatest,
  );
  const original = slide?.images?.find(
    (img) => img.assetRole === "ORIGINAL" && img.isLatest,
  );
  const displayImage =
    showOriginal && original?.publicUrl
      ? original
      : rendered?.publicUrl
        ? rendered
        : original;
  const imageGenerating =
    content.imagePipelineStatus === "GENERATING" || imageBusy;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="space-y-3">
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] border border-[var(--border)] bg-black text-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-xs">
            <div className="h-7 w-7 rounded-full bg-white/20" />
            <div>
              <p className="font-semibold">instagram_preview</p>
              <p className="text-white/60">{content.type}</p>
            </div>
          </div>

          {displayImage?.publicUrl ? (
            <Image
              src={displayImage.publicUrl}
              alt={`slide ${index + 1}`}
              width={1080}
              height={1080}
              unoptimized
              className="aspect-square w-full object-cover"
            />
          ) : (
            <div className="aspect-square bg-gradient-to-br from-slate-800 to-slate-950 p-5">
              {slide ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-emerald-300">
                      {slide.claimLevel}
                    </p>
                    <h3 className="mt-2 text-xl font-semibold leading-snug">
                      {slide.headline}
                    </h3>
                    {slide.subheadline ? (
                      <p className="mt-2 text-sm text-white/70">
                        {slide.subheadline}
                      </p>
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
                <p className="text-sm text-white/60">슬라이드 없음</p>
              )}
            </div>
          )}

          <div className="px-4 py-3 text-xs text-white/80">
            <p className="line-clamp-4">{content.caption}</p>
            {content.hashtags.length > 0 ? (
              <p className="mt-2 text-sky-300">
                {content.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}
              </p>
            ) : null}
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
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const pubRes = await fetch(
                  `/api/admin/contents/${contentId}/publications`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ actor: "admin" }),
                  },
                );
                if (!pubRes.ok) {
                  throw new Error(`Publication create failed: ${pubRes.status}`);
                }
                const pub = (await pubRes.json()) as { id: string };
                const submitRes = await fetch(
                  `/api/admin/publications/${pub.id}/submit-review`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ actor: "admin" }),
                  },
                );
                if (!submitRes.ok) {
                  throw new Error(`Submit review failed: ${submitRes.status}`);
                }
                window.location.href = "/publications";
              } catch (err) {
                setError(err instanceof Error ? err.message : "검토 요청 실패");
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            게시 검토 요청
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
            disabled={imageGenerating}
            onClick={() => void imageAction("generateAll")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            전체 이미지 생성
          </button>
          <button
            type="button"
            disabled={imageGenerating || !slide}
            onClick={() => void imageAction("generateSlide")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            이 슬라이드 이미지 재생성
          </button>
          <button
            type="button"
            disabled={imageGenerating}
            onClick={() => void imageAction("renderAll")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            전체 Re-render
          </button>
          <button
            type="button"
            disabled={imageGenerating || !slide}
            onClick={() => void imageAction("renderSlide")}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm disabled:opacity-50"
          >
            이 슬라이드 Re-render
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

        <div className="flex flex-wrap gap-2 text-xs">
          <span
            className={`rounded px-2 py-1 ${pipelineBadge[content.imagePipelineStatus] ?? pipelineBadge.NOT_STARTED}`}
          >
            images: {content.imagePipelineStatus}
          </span>
          {original?.publicUrl ? (
            <button
              type="button"
              className="rounded border px-2 py-1"
              onClick={() => setShowOriginal((v) => !v)}
            >
              {showOriginal ? "RENDERED 보기" : "ORIGINAL 보기"}
            </button>
          ) : null}
        </div>

        {(rendered?.errorMessage || original?.errorMessage) && (
          <p className="text-xs text-red-600">
            {rendered?.errorMessage || original?.errorMessage}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <div className="grid gap-2 md:grid-cols-2">
          <Meta label="Status" value={content.status} />
          <Meta label="Type" value={content.type} />
          <Meta
            label="LLM Model"
            value={`${content.provider ?? "-"} / ${content.model ?? "-"}`}
          />
          <Meta
            label="LLM Cost"
            value={
              content.totalEstimatedCost != null
                ? `$${content.totalEstimatedCost.toFixed(4)}`
                : "-"
            }
          />
          <Meta
            label="Image Cost"
            value={
              content.imageEstimatedCost != null
                ? `$${content.imageEstimatedCost.toFixed(4)}`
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
              <p className="text-xs font-semibold">
                #{item.order} {item.role} · {item.claimLevel}
                {item.images?.some((i) => i.status === "SUCCEEDED")
                  ? " · img ✓"
                  : ""}
              </p>
              <p className="mt-1 font-medium">{item.headline}</p>
              <p className="mt-1 whitespace-pre-wrap">{item.body}</p>
              {item.evidenceNote ? (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  evidence: {item.evidenceNote}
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
          <span className="mb-1 block text-[var(--muted)]">
            Hashtags (space separated)
          </span>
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

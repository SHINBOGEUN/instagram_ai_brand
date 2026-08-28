"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";

type Slide = {
  id: string;
  order: number;
  headline: string | null;
  subheadline: string | null;
  body: string | null;
  keyPoint: string | null;
};

type ImageRow = {
  id: string;
  slideId: string | null;
  assetRole: string;
  status: string;
  isLatest: boolean;
  storagePath: string | null;
};

type Publication = {
  id: string;
  status: string;
  approvedAt: string | null;
  approvedBy: string | null;
  publishedAt: string | null;
  igMediaId: string | null;
  igContainerId: string | null;
  errorMessage: string | null;
  rawResponse?: { permalink?: string } | null;
  content: {
    id: string;
    version: number;
    title: string | null;
    caption: string | null;
    hashtags: string[];
    sourceName: string | null;
    sourceUrl: string | null;
    attributionText: string | null;
    slides: Slide[];
    images: ImageRow[];
    news?: {
      id: string;
      title: string;
      sourceUrl: string | null;
      newsSource?: { name: string; ingestRole: string } | null;
    } | null;
    newsAnalysis?: {
      id: string;
      summary: string | null;
      event: string | null;
      status: string;
    } | null;
  };
  auditLogs?: Array<{
    id: string;
    action: string;
    actor: string;
    result: string;
    createdAt: string;
    errorMessage: string | null;
  }>;
};

type FinalPreviewResponse = {
  publicationId: string;
  status: string;
  payload: {
    caption: string;
    sourceName: string | null;
    sourceUrl: string | null;
    attributionText: string | null;
    aiGeneratedLabelEnabled: boolean;
    aiGeneratedLabelText: string;
    primaryRenderedImageId: string | null;
    captionFingerprint: string;
    renderedImages: Array<{
      imageId: string;
      slideId: string;
      storagePath: string;
      width: number | null;
      height: number | null;
    }>;
  };
  preview: {
    accountName: string;
    caption: string;
    sourceLabel: string | null;
    sourceUrl: string | null;
    aiGeneratedLabel: string | null;
    images: Array<{
      imageId: string;
      slideId: string;
      width: number;
      height: number;
      previewAssetPath: string;
    }>;
  };
};

type PreflightResponse = {
  status: "PASS";
  confirmationToken: string;
  expiresAt: string;
  checks: Record<string, unknown>;
  payload: FinalPreviewResponse["payload"];
  preview: {
    caption: string;
    sourceName: string | null;
    sourceUrl: string | null;
    aiGeneratedLabel: string | null;
    primaryRenderedImageId: string | null;
    imageCount: number;
  };
  reportText?: string;
  connectionPanelText?: string;
  readyForRealPublish?: boolean;
  readyForTestPublish?: boolean;
  graphMediaCalls?: number;
  graphMediaPublishCalls?: number;
  instagramApiCalls: number;
  note: string;
};

type MetaPreflightResponse = {
  connectionPanelText: string;
  reportText: string;
  readyForTestPublish: boolean;
  readyForRealPublish: boolean;
  metaConfig: {
    publisher: string;
    allowRealPublish: boolean;
    accessTokenConfigured: boolean;
    businessAccountIdConfigured: boolean;
    connected: boolean;
  };
  checks: Record<string, string>;
  graphMediaCalls: number;
  graphMediaPublishCalls: number;
  graphReadOnlyCalls: number;
};

function assetUrlFromPath(contentId: string, storagePath: string): string {
  const parts = storagePath.replace(/\\/g, "/").split("/");
  const filename = parts[parts.length - 1];
  const slideId = parts[parts.length - 2] || "unknown";
  return `${API_URL}/assets/images/${contentId}/${slideId}/${filename}`;
}

function assetUrl(contentId: string, img: ImageRow): string | null {
  if (!img.storagePath) return null;
  return assetUrlFromPath(contentId, img.storagePath);
}

export function PublicationsClient() {
  const [items, setItems] = useState<Publication[]>([]);
  const [selected, setSelected] = useState<Publication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finalPreview, setFinalPreview] = useState<FinalPreviewResponse | null>(
    null,
  );
  const [preflight, setPreflight] = useState<PreflightResponse | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [metaConnection, setMetaConnection] =
    useState<MetaPreflightResponse | null>(null);

  async function loadMetaConnection() {
    try {
      const data = await adminApi<MetaPreflightResponse>(
        "/instagram/meta-preflight",
      );
      setMetaConnection(data);
    } catch {
      setMetaConnection(null);
    }
  }

  async function load() {
    setError(null);
    try {
      const data = await adminApi<Publication[]>("/publications");
      setItems(data);
      if (selected) {
        const fresh = data.find((p) => p.id === selected.id);
        setSelected(fresh ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    }
  }

  useEffect(() => {
    void load();
    void loadMetaConnection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(path: string, body?: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await adminApi(path, {
        method: "POST",
        body: JSON.stringify({ actor: "admin", ...(body ?? {}) }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "요청 실패");
    } finally {
      setBusy(false);
    }
  }

  async function loadFinalPreview() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setPreflight(null);
    setConfirmPublish(false);
    try {
      const data = await adminApi<FinalPreviewResponse>(
        `/publications/${selected.id}/final-preview`,
      );
      setFinalPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Final Preview 실패");
      setFinalPreview(null);
    } finally {
      setBusy(false);
    }
  }

  async function runPreflight() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      if (!finalPreview) {
        await loadFinalPreview();
      }
      const data = await adminApi<PreflightResponse>(
        `/publications/${selected.id}/preflight`,
        {
          method: "POST",
          body: JSON.stringify({ actor: "admin" }),
        },
      );
      setPreflight(data);
      setConfirmPublish(true);
      void loadMetaConnection();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preflight 실패");
      setPreflight(null);
      setConfirmPublish(false);
    } finally {
      setBusy(false);
    }
  }

  async function doPublish() {
    if (!selected || !preflight?.confirmationToken) return;
    const publisher = String(preflight.checks?.instagramPublisher ?? "mock");
    const blockGraph =
      publisher === "graph" &&
      !(preflight.readyForTestPublish || preflight.readyForRealPublish);
    if (blockGraph) {
      setError(
        "Graph 게시 조건 미충족 (Preflight READY FOR TEST PUBLISH=NO). media/media_publish 호출을 차단했습니다.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi(`/publications/${selected.id}/publish`, {
        method: "POST",
        body: JSON.stringify({
          actor: "admin",
          confirmationToken: preflight.confirmationToken,
        }),
      });
      setConfirmPublish(false);
      setPreflight(null);
      setFinalPreview(null);
      await load();
      void loadMetaConnection();
    } catch (err) {
      setError(err instanceof Error ? err.message : "게시 실패");
    } finally {
      setBusy(false);
    }
  }

  const originals =
    selected?.content.images.filter(
      (i) => i.assetRole === "ORIGINAL" && i.isLatest,
    ) ?? [];
  const rendered =
    selected?.content.images.filter(
      (i) => i.assetRole === "RENDERED" && i.isLatest,
    ) ?? [];

  const newsTitle =
    selected?.content.news?.title || selected?.content.title || "Untitled";
  const sourceLabel =
    selected?.content.attributionText ||
    selected?.content.sourceName ||
    selected?.content.news?.newsSource?.name ||
    "-";
  const sourceUrl =
    selected?.content.sourceUrl || selected?.content.news?.sourceUrl || null;
  const permalink =
    selected?.rawResponse &&
    typeof selected.rawResponse === "object" &&
    "permalink" in selected.rawResponse
      ? String(
          (selected.rawResponse as { permalink?: string }).permalink ?? "",
        )
      : "";

  const canFinalPreview =
    selected?.status === "APPROVED" || selected?.status === "FAILED";

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-3">
        <p className="text-xs text-[var(--muted)]">
          Final Preview → Preflight → 실제 Instagram에 게시 (자동 게시 없음)
        </p>
        <ul className="max-h-[70vh] space-y-1 overflow-auto text-sm">
          {items.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(p);
                  setFinalPreview(null);
                  setPreflight(null);
                  setConfirmPublish(false);
                }}
                className={`w-full rounded px-2 py-2 text-left ${
                  selected?.id === p.id
                    ? "bg-[var(--accent)] text-white"
                    : "hover:bg-black/5"
                }`}
              >
                <div className="font-medium truncate">
                  {p.content.news?.title || p.content.title || p.content.id}
                </div>
                <div className="text-xs opacity-80">{p.status}</div>
              </button>
            </li>
          ))}
          {items.length === 0 ? (
            <li className="text-xs text-[var(--muted)] px-2 py-4">
              Publication이 없습니다.
            </li>
          ) : null}
        </ul>
      </aside>

      <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
        {metaConnection ? (
          <div className="rounded border border-[var(--border)] bg-black/[0.02] p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">Instagram Connection</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void loadMetaConnection()}
                className="rounded border border-[var(--border)] px-2 py-1 text-xs"
              >
                Refresh Preflight
              </button>
            </div>
            <p className="text-xs text-[var(--muted)]">
              {metaConnection.metaConfig.connected
                ? "Connected"
                : "Not Connected"}{" "}
              · Token{" "}
              {metaConnection.metaConfig.accessTokenConfigured
                ? "configured"
                : "missing"}{" "}
              · Business Account{" "}
              {metaConnection.metaConfig.businessAccountIdConfigured
                ? "configured"
                : "missing"}{" "}
              (값은 표시하지 않음)
            </p>
            <pre className="overflow-x-auto text-xs whitespace-pre-wrap">
              {metaConnection.connectionPanelText}
            </pre>
            <p className="text-xs text-[var(--muted)]">
              Graph media: {metaConnection.graphMediaCalls} · media_publish:{" "}
              {metaConnection.graphMediaPublishCalls} · read-only:{" "}
              {metaConnection.graphReadOnlyCalls}
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
            {error}
          </div>
        ) : null}

        {confirmPublish && selected && preflight && finalPreview ? (
          <div className="rounded border border-emerald-800 bg-emerald-50 p-4 text-sm space-y-3">
            <p className="font-semibold text-base">
              ⚠️ Instagram에 실제 게시됩니다.
            </p>
            <div className="rounded border border-emerald-200 bg-white p-3 space-y-2">
              <p className="text-xs text-[var(--muted)]">[최종 Instagram Preview]</p>
              <p>
                이미지 {finalPreview.preview.images[0]?.width ?? 1080} ×{" "}
                {finalPreview.preview.images[0]?.height ?? 1080}
              </p>
              <p className="whitespace-pre-wrap">{preflight.preview.caption}</p>
              <p>
                출처: {preflight.preview.sourceName || "-"}
              </p>
              <p>
                AI Generated:{" "}
                {preflight.preview.aiGeneratedLabel ? "YES" : "NO"}
              </p>
            </div>
            <p>
              현재 승인된 콘텐츠와 이미지가 일치합니다. Preflight PASS · token
              만료 {new Date(preflight.expiresAt).toLocaleString()}
            </p>
            <p className="text-xs text-[var(--muted)]">{preflight.note}</p>
            {preflight.reportText ? (
              <pre className="overflow-x-auto rounded border border-emerald-200 bg-white p-3 text-xs whitespace-pre-wrap">
                {preflight.reportText}
              </pre>
            ) : null}
            {preflight.connectionPanelText ? (
              <pre className="overflow-x-auto rounded border border-emerald-200 bg-white p-3 text-xs whitespace-pre-wrap">
                {preflight.connectionPanelText}
              </pre>
            ) : null}
            <p className="text-xs text-[var(--muted)]">
              Graph media: {preflight.graphMediaCalls ?? 0} · media_publish:{" "}
              {preflight.graphMediaPublishCalls ?? 0} · READY:{" "}
              {preflight.readyForTestPublish || preflight.readyForRealPublish
                ? "YES"
                : "NO"}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmPublish(false);
                  setPreflight(null);
                }}
                className="rounded border border-[var(--border)] px-3 py-1.5"
              >
                취소
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  (String(preflight.checks?.instagramPublisher ?? "mock") ===
                    "graph" &&
                    !(
                      preflight.readyForTestPublish ||
                      preflight.readyForRealPublish
                    ))
                }
                onClick={() => void doPublish()}
                className="rounded bg-emerald-800 px-3 py-1.5 text-white disabled:opacity-40"
              >
                실제 Instagram에 게시
              </button>
            </div>
          </div>
        ) : null}

        {!selected ? (
          <p className="text-[var(--muted)] text-sm">
            좌측에서 항목을 선택하세요.
          </p>
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold">{newsTitle}</h3>
                <p className="text-sm text-[var(--muted)]">
                  상태: <strong>{selected.status}</strong> · content v
                  {selected.content.version}
                </p>
                <p className="text-sm text-[var(--muted)]">
                  승인자: {selected.approvedBy || "-"} · 승인 시간:{" "}
                  {selected.approvedAt
                    ? new Date(selected.approvedAt).toLocaleString()
                    : "-"}
                </p>
                {selected.status === "PUBLISHED" ? (
                  <div className="text-sm text-emerald-800 space-y-0.5">
                    <p>
                      게시 완료 ·{" "}
                      {selected.publishedAt
                        ? new Date(selected.publishedAt).toLocaleString()
                        : "-"}
                    </p>
                    <p>Instagram media ID: {selected.igMediaId || "-"}</p>
                    {permalink ? (
                      <p>
                        게시 URL:{" "}
                        <a
                          href={permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          {permalink}
                        </a>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {(selected.status === "DRAFT" ||
                  selected.status === "REJECTED") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(`/publications/${selected.id}/submit-review`)
                    }
                    className="rounded border border-[var(--border)] px-3 py-1.5 text-sm"
                  >
                    검토 요청
                  </button>
                )}
                {selected.status === "READY_FOR_REVIEW" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(`/publications/${selected.id}/approve`)
                      }
                      className="rounded bg-[var(--accent)] px-3 py-1.5 text-sm text-white"
                    >
                      승인
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(`/publications/${selected.id}/reject`, {
                          reason: "Admin rejected",
                        })
                      }
                      className="rounded border border-[var(--border)] px-3 py-1.5 text-sm"
                    >
                      반려
                    </button>
                  </>
                )}
                {canFinalPreview && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void loadFinalPreview()}
                      className="rounded border border-[var(--border)] px-3 py-1.5 text-sm"
                    >
                      Instagram 최종 미리보기
                    </button>
                    <button
                      type="button"
                      disabled={busy || !finalPreview}
                      onClick={() => void runPreflight()}
                      className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                    >
                      Preflight 실행
                    </button>
                    {selected.status === "APPROVED" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            `/publications/${selected.id}/revoke-approval`,
                          )
                        }
                        className="rounded border border-[var(--border)] px-3 py-1.5 text-sm"
                      >
                        승인 취소 / 재검토
                      </button>
                    )}
                  </>
                )}
                {selected.status === "PUBLISHING" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        `/publications/${selected.id}/recover-publishing`,
                      )
                    }
                    className="rounded border border-[var(--border)] px-3 py-1.5 text-sm"
                  >
                    stuck 복구
                  </button>
                )}
              </div>
            </header>

            {finalPreview ? (
              <div className="space-y-2">
                <h4 className="text-sm font-medium">
                  Instagram 최종 미리보기
                </h4>
                <p className="text-xs text-[var(--muted)]">
                  Preview caption == 실제 publish caption (동일 payload builder)
                </p>
                <div className="mx-auto max-w-sm rounded-xl border border-[var(--border)] bg-white shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 text-sm">
                    <div className="h-8 w-8 rounded-full bg-neutral-200" />
                    <div>
                      <div className="font-medium">
                        {finalPreview.preview.accountName}
                      </div>
                      <div className="text-[10px] text-[var(--muted)]">
                        Instagram Preview
                      </div>
                    </div>
                  </div>
                  {finalPreview.preview.images.map((img) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={img.imageId}
                      src={assetUrlFromPath(
                        selected.content.id,
                        img.previewAssetPath,
                      )}
                      alt="Final RENDERED"
                      className="aspect-square w-full object-cover"
                    />
                  ))}
                  <div className="space-y-2 px-3 py-3 text-sm">
                    <div className="flex gap-3 text-lg leading-none">
                      <span>♡</span>
                      <span>💬</span>
                      <span>↗</span>
                    </div>
                    <p className="font-medium">
                      {finalPreview.preview.accountName}
                    </p>
                    <p className="whitespace-pre-wrap">
                      {finalPreview.preview.caption}
                    </p>
                    {finalPreview.preview.sourceLabel ? (
                      <p className="text-xs text-[var(--muted)]">
                        {finalPreview.preview.sourceLabel}
                        {finalPreview.preview.sourceUrl
                          ? `\n${finalPreview.preview.sourceUrl}`
                          : ""}
                      </p>
                    ) : null}
                    {finalPreview.preview.aiGeneratedLabel ? (
                      <p className="text-xs font-medium text-neutral-600">
                        {finalPreview.preview.aiGeneratedLabel}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="rounded border border-[var(--border)] p-3 text-sm space-y-1">
              <p>
                <span className="text-[var(--muted)]">뉴스 제목:</span>{" "}
                {newsTitle}
              </p>
              <p>
                <span className="text-[var(--muted)]">출처:</span> {sourceLabel}
              </p>
              <p className="truncate">
                <span className="text-[var(--muted)]">원문 링크:</span>{" "}
                {sourceUrl ? (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {sourceUrl}
                  </a>
                ) : (
                  "-"
                )}
              </p>
              <p>
                <span className="text-[var(--muted)]">AI 분석 요약:</span>{" "}
                {selected.content.newsAnalysis?.summary ||
                  selected.content.newsAnalysis?.event ||
                  "-"}
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {[...originals, ...rendered].map((img) => {
                const url = assetUrl(selected.content.id, img);
                return (
                  <figure
                    key={img.id}
                    className="overflow-hidden rounded border border-[var(--border)]"
                  >
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={`${img.assetRole} preview`}
                        className="aspect-square w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-square items-center justify-center text-xs text-[var(--muted)]">
                        no preview
                      </div>
                    )}
                    <figcaption className="px-2 py-1 text-xs text-[var(--muted)]">
                      {img.assetRole} · {img.status}
                      {img.assetRole === "RENDERED" ? " · AI Generated" : ""}
                    </figcaption>
                  </figure>
                );
              })}
            </div>

            <div className="space-y-2 text-sm">
              {selected.content.slides.map((s) => (
                <div
                  key={s.id}
                  className="rounded border border-[var(--border)] p-3"
                >
                  <p className="font-medium">
                    #{s.order} headline: {s.headline || "-"}
                  </p>
                  <p>subheadline: {s.subheadline || "-"}</p>
                  <p className="text-[var(--muted)]">
                    keyPoint: {s.keyPoint || "-"}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <h4 className="mb-2 text-sm font-medium">Audit</h4>
              <ul className="space-y-1 text-xs text-[var(--muted)]">
                {(selected.auditLogs ?? []).map((log) => (
                  <li key={log.id}>
                    {new Date(log.createdAt).toLocaleString()} · {log.action} ·{" "}
                    {log.actor} · {log.result}
                    {log.errorMessage ? ` · ${log.errorMessage}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

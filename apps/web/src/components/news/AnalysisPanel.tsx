"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";

type Claim = { text: string; evidence?: string | null; basis?: string | null; reason?: string | null };
type Entity = { name: string; type: string; role?: string | null };

type Analysis = {
  id: string;
  version: number;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  isLatest: boolean;
  summary?: string | null;
  event?: string | null;
  whyItMatters?: string | null;
  background?: string | null;
  keyFacts?: string[] | null;
  facts?: Claim[] | null;
  inferences?: Claim[] | null;
  uncertainties?: Claim[] | null;
  affectedEntities?: Entity[] | null;
  impact?: string[] | null;
  keywords?: string[] | null;
  importanceScore?: number | null;
  scoreBreakdown?: {
    ai?: Record<string, number>;
    finalScore?: number;
  } | null;
  sourceReliability?: number | null;
  provider?: string | null;
  model?: string | null;
  promptKey?: string | null;
  promptVersion?: number | null;
  analyzedAt?: string | null;
  errorMessage?: string | null;
};

export function AnalysisPanel({ newsId }: { newsId: string }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [history, setHistory] = useState<Analysis[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [latest, hist] = await Promise.all([
        fetchApi<Analysis | null>(`/news/${newsId}/analysis`),
        fetchApi<Analysis[]>(`/news/${newsId}/analysis/history`),
      ]);
      setAnalysis(latest);
      setHistory(hist);
    } catch (err) {
      setError(err instanceof Error ? err.message : "분석 로드 실패");
    } finally {
      setLoading(false);
    }
  }, [newsId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAnalyze(force: boolean) {
    if (
      !window.confirm(
        force
          ? "강제 재분석은 LLM을 다시 호출하며 비용이 발생합니다. 진행할까요?"
          : "AI 분석은 LLM 호출로 비용이 발생할 수 있습니다. 진행할까요?",
      )
    ) {
      return;
    }
    setRunning(true);
    setError(null);
    try {
      await adminApi(`/news/${newsId}/analyze`, {
        method: "POST",
        body: JSON.stringify({ force }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "분석 실패");
      await load();
    } finally {
      setRunning(false);
    }
  }

  const hasSuccess = analysis?.status === "SUCCEEDED";

  return (
    <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">AI Analysis</h3>
          <p className="text-sm text-[var(--muted)]">
            Phase 4 콘텐츠 생성에 재사용할 구조화 결과
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={running || analysis?.status === "RUNNING"}
            onClick={() => void runAnalyze(hasSuccess)}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {running || analysis?.status === "RUNNING"
              ? "분석 중…"
              : hasSuccess
                ? "AI 재분석"
                : "AI 분석 실행"}
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
            onClick={() => setShowHistory((v) => !v)}
          >
            이력
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-[var(--muted)]">불러오는 중…</p>
      ) : !analysis ? (
        <p className="text-sm text-[var(--muted)]">아직 분석 결과가 없습니다.</p>
      ) : (
        <div className="space-y-4 text-sm">
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
            <Meta label="상태" value={analysis.status} />
            <Meta
              label="분석 시각"
              value={
                analysis.analyzedAt
                  ? new Date(analysis.analyzedAt).toLocaleString("ko-KR")
                  : "-"
              }
            />
            <Meta
              label="모델"
              value={`${analysis.provider ?? "-"} / ${analysis.model ?? "-"}`}
            />
            <Meta
              label="Prompt"
              value={`${analysis.promptKey ?? "-"} v${analysis.promptVersion ?? "-"}`}
            />
          </div>

          {analysis.status === "FAILED" ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2">
              실패: {analysis.errorMessage}
            </div>
          ) : null}

          {analysis.status === "SUCCEEDED" ? (
            <>
              <Block title="Summary" body={analysis.summary} />
              <Block title="Event" body={analysis.event} />
              <ListBlock title="Key Facts" items={analysis.keyFacts ?? []} />
              <ClaimBlock title="FACT" items={analysis.facts ?? []} secondary="evidence" tone="fact" />
              <ClaimBlock
                title="INFERENCE"
                items={analysis.inferences ?? []}
                secondary="basis"
                tone="inference"
              />
              <ClaimBlock
                title="UNCERTAIN"
                items={analysis.uncertainties ?? []}
                secondary="reason"
                tone="uncertain"
              />
              <Block title="Why It Matters" body={analysis.whyItMatters} />
              <Block title="Background" body={analysis.background} />
              <ListBlock title="Impact" items={analysis.impact ?? []} />
              <ListBlock title="Keywords" items={analysis.keywords ?? []} />
              <div>
                <h4 className="mb-2 font-semibold">Importance Score</h4>
                <p className="text-2xl font-semibold">
                  {analysis.importanceScore ?? "-"}
                </p>
                {analysis.scoreBreakdown?.ai ? (
                  <ul className="mt-2 grid gap-1 md:grid-cols-3">
                    {Object.entries(analysis.scoreBreakdown.ai).map(([k, v]) => (
                      <li key={k} className="rounded bg-[#f8fafc] px-2 py-1">
                        {k}: {v}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-2 text-xs text-[var(--muted)]">
                  sourceReliability는 제공된 출처/기사 신호 평가이며, 사건 진위
                  검증이 아닙니다.
                </p>
              </div>
            </>
          ) : null}
        </div>
      )}

      {showHistory ? (
        <div className="border-t border-[var(--border)] pt-3">
          <h4 className="mb-2 font-semibold">Analysis History</h4>
          <ul className="space-y-1 text-sm">
            {history.map((item) => (
              <li key={item.id} className="flex justify-between gap-2">
                <span>
                  v{item.version} · {item.status}
                  {item.isLatest ? " · latest" : ""}
                </span>
                <span className="text-[var(--muted)]">
                  {item.analyzedAt
                    ? new Date(item.analyzedAt).toLocaleString("ko-KR")
                    : "-"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-[#f8fafc] px-3 py-2">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function Block({ title, body }: { title: string; body?: string | null }) {
  return (
    <div>
      <h4 className="mb-1 font-semibold">{title}</h4>
      <p className="whitespace-pre-wrap text-[var(--foreground)]">{body || "-"}</p>
    </div>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h4 className="mb-1 font-semibold">{title}</h4>
      {items.length === 0 ? (
        <p>-</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ClaimBlock({
  title,
  items,
  secondary,
  tone,
}: {
  title: string;
  items: Claim[];
  secondary: "evidence" | "basis" | "reason";
  tone: "fact" | "inference" | "uncertain";
}) {
  const color =
    tone === "fact"
      ? "border-emerald-200 bg-emerald-50"
      : tone === "inference"
        ? "border-sky-200 bg-sky-50"
        : "border-amber-200 bg-amber-50";
  return (
    <div>
      <h4 className="mb-2 font-semibold">{title}</h4>
      <div className="space-y-2">
        {items.length === 0 ? (
          <p>-</p>
        ) : (
          items.map((item, idx) => (
            <div key={`${title}-${idx}`} className={`rounded border px-3 py-2 ${color}`}>
              <p>{item.text}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {secondary}: {(item as Record<string, string | null | undefined>)[secondary] || "-"}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

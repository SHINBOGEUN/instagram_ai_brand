"use client";

import { FormEvent, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";
import { NewsSource } from "@/lib/types";

type CollectRunResult = {
  ranAt: string;
  sourceCount: number;
  totals: {
    fetched: number;
    inserted: number;
    skipped: number;
    failedSources: number;
  };
  results: Array<{
    sourceId: string;
    sourceName: string;
    fetched: number;
    inserted: number;
    skipped: number;
    error?: string;
  }>;
};

const SOURCE_TYPES = ["MANUAL", "RSS", "NEWS_API"] as const;

export function NewsSourcesClient() {
  const [items, setItems] = useState<NewsSource[]>([]);
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof SOURCE_TYPES)[number]>("RSS");
  const [baseUrl, setBaseUrl] = useState("");
  const [feedUrl, setFeedUrl] = useState(
    "https://feeds.bbci.co.uk/news/world/rss.xml",
  );
  const [ingestRole, setIngestRole] = useState<"PUBLISHER" | "DISCOVERY">(
    "PUBLISHER",
  );
  const [newsApiQuery, setNewsApiQuery] = useState("반도체");
  const [error, setError] = useState<string | null>(null);
  const [collectLog, setCollectLog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try {
      const data = await fetchApi<NewsSource[]>("/news-sources");
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        type,
        baseUrl: baseUrl.trim() || undefined,
        ingestRole: type === "RSS" || type === "NEWS_API" ? ingestRole : undefined,
        isActive: true,
      };
      if (type === "RSS") {
        body.feedUrl = feedUrl.trim();
      }
      if (type === "NEWS_API") {
        body.configJson = {
          endpoint: "everything",
          query: newsApiQuery.trim() || "AI",
          language: "ko",
        };
      }
      await adminApi("/news-sources", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "생성 실패");
    }
  }

  async function toggleActive(source: NewsSource) {
    try {
      await adminApi(`/news-sources/${source.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !source.isActive }),
      });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "업데이트 실패");
    }
  }

  async function collectOne(source: NewsSource) {
    setBusy(true);
    setCollectLog(null);
    setError(null);
    try {
      const result = await adminApi<CollectRunResult>(
        `/news-sources/${source.id}/collect`,
        { method: "POST" },
      );
      setCollectLog(
        `${source.name}: fetched=${result.totals.fetched} inserted=${result.totals.inserted} skipped=${result.totals.skipped}` +
          (result.results[0]?.error ? ` error=${result.results[0].error}` : ""),
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "수집 실패");
    } finally {
      setBusy(false);
    }
  }

  async function collectAll() {
    setBusy(true);
    setCollectLog(null);
    setError(null);
    try {
      const result = await adminApi<CollectRunResult>("/news/collect", {
        method: "POST",
      });
      setCollectLog(
        `전체 수집: sources=${result.sourceCount} fetched=${result.totals.fetched} inserted=${result.totals.inserted} skipped=${result.totals.skipped} failed=${result.totals.failedSources}`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "수집 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void collectAll()}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          활성 소스 전체 수집
        </button>
        <p className="text-xs text-[var(--muted)]">
          RSS / NewsAPI만 외부 피드를 호출합니다. 수집은 News 메타데이터 저장까지이며
          분석·이미지 생성은 자동 실행되지 않습니다. Google News 등 aggregator는
          DISCOVERY(링크 발견용)로 두세요.
        </p>
      </div>

      <form
        onSubmit={onCreate}
        className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 md:grid-cols-2"
      >
        <input
          required
          className="rounded-md border border-[var(--border)] px-3 py-2"
          placeholder="Source 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          className="rounded-md border border-[var(--border)] px-3 py-2"
          value={type}
          onChange={(e) =>
            setType(e.target.value as (typeof SOURCE_TYPES)[number])
          }
        >
          {SOURCE_TYPES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <input
          className="rounded-md border border-[var(--border)] px-3 py-2 md:col-span-2"
          placeholder="Homepage baseUrl (선택)"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
        />
        {type === "RSS" ? (
          <>
            <input
              required
              className="rounded-md border border-[var(--border)] px-3 py-2 md:col-span-2"
              placeholder="RSS feedUrl *"
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
            />
            <select
              className="rounded-md border border-[var(--border)] px-3 py-2 md:col-span-2"
              value={ingestRole}
              onChange={(e) =>
                setIngestRole(e.target.value as "PUBLISHER" | "DISCOVERY")
              }
            >
              <option value="PUBLISHER">PUBLISHER (공식/매체 피드)</option>
              <option value="DISCOVERY">DISCOVERY (aggregator / 링크 발견)</option>
            </select>
          </>
        ) : null}
        {type === "NEWS_API" ? (
          <input
            required
            className="rounded-md border border-[var(--border)] px-3 py-2 md:col-span-2"
            placeholder="NewsAPI query (예: 반도체 OR AI)"
            value={newsApiQuery}
            onChange={(e) => setNewsApiQuery(e.target.value)}
          />
        ) : null}
        <button
          type="submit"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white md:col-span-2"
        >
          Source 추가
        </button>
      </form>

      {error ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}
      {collectLog ? (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
          {collectLog}
        </div>
      ) : null}

      <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--panel)]">
        {items.map((source) => (
          <li
            key={source.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">{source.name}</p>
              <p className="truncate text-[var(--muted)]">
                {source.type}
                {source.ingestRole ? ` · ${source.ingestRole}` : ""}
                {source.feedUrl ? ` · feed ${source.feedUrl}` : ""}
                {source.baseUrl ? ` · ${source.baseUrl}` : ""}
              </p>
              {source.lastCollectedAt ? (
                <p className="text-xs text-[var(--muted)]">
                  last: {new Date(source.lastCollectedAt).toLocaleString()} ·
                  +{source.lastCollectInserted ?? 0} / skip{" "}
                  {source.lastCollectSkipped ?? 0}
                  {source.lastCollectError
                    ? ` · err: ${source.lastCollectError}`
                    : ""}
                </p>
              ) : null}
            </div>
            <div className="flex gap-2">
              {source.type === "RSS" || source.type === "NEWS_API" ? (
                <button
                  type="button"
                  disabled={busy || !source.isActive}
                  onClick={() => void collectOne(source)}
                  className="rounded border border-[var(--border)] px-3 py-1 text-xs disabled:opacity-50"
                >
                  수집
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void toggleActive(source)}
                className="rounded border border-[var(--border)] px-3 py-1 text-xs"
              >
                {source.isActive ? "활성" : "비활성"} (토글)
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

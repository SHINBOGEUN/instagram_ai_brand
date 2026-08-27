"use client";

import { FormEvent, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { NewsSource } from "@/lib/types";

export function NewsSourcesClient() {
  const [items, setItems] = useState<NewsSource[]>([]);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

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
      await fetchApi("/news-sources", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          type: "MANUAL",
          baseUrl: baseUrl.trim() || undefined,
        }),
      });
      setName("");
      setBaseUrl("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "생성 실패");
    }
  }

  async function toggleActive(source: NewsSource) {
    try {
      await fetchApi(`/news-sources/${source.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !source.isActive }),
      });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "업데이트 실패");
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={onCreate}
        className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 md:grid-cols-3"
      >
        <input
          required
          className="rounded-md border border-[var(--border)] px-3 py-2"
          placeholder="Source 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="rounded-md border border-[var(--border)] px-3 py-2"
          placeholder="Base URL (선택)"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
        >
          Source 추가
        </button>
      </form>

      {error ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}

      <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--panel)]">
        {items.map((source) => (
          <li
            key={source.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <div>
              <p className="font-medium">{source.name}</p>
              <p className="text-[var(--muted)]">
                {source.type}
                {source.baseUrl ? ` · ${source.baseUrl}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void toggleActive(source)}
              className="rounded border border-[var(--border)] px-3 py-1 text-xs"
            >
              {source.isActive ? "활성" : "비활성"} (토글)
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";
import { NewsItem, NewsStatus } from "@/lib/types";

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("ko-KR");
}

export function NewsListClient() {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [status, setStatus] = useState<string>("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (search.trim()) params.set("search", search.trim());
      const query = params.toString();
      const data = await fetchApi<NewsItem[]>(
        `/news${query ? `?${query}` : ""}`,
      );
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onDelete(id: string) {
    if (!confirm("이 뉴스를 삭제할까요?")) return;
    try {
      await adminApi(`/news/${id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "삭제 실패");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">상태</span>
          <select
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">전체</option>
            {(
              [
                "COLLECTED",
                "DEDUPED",
                "ANALYZED",
                "REJECTED",
                "ARCHIVED",
              ] as NewsStatus[]
            ).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">검색</span>
          <input
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="제목/설명"
          />
        </label>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
        >
          조회
        </button>
        <Link
          href="/news/new"
          className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm"
        >
          뉴스 등록
        </Link>
        <Link
          href="/news/sources"
          className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm"
        >
          News Sources
        </Link>
      </div>

      {error ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--panel)]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[#f8fafc] text-[var(--muted)]">
            <tr>
              <th className="px-3 py-2 font-medium">제목</th>
              <th className="px-3 py-2 font-medium">출처</th>
              <th className="px-3 py-2 font-medium">게시일</th>
              <th className="px-3 py-2 font-medium">수집일</th>
              <th className="px-3 py-2 font-medium">상태</th>
              <th className="px-3 py-2 font-medium">등록일</th>
              <th className="px-3 py-2 font-medium">액션</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-3 py-4 text-[var(--muted)]" colSpan={7}>
                  불러오는 중…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="px-3 py-4 text-[var(--muted)]" colSpan={7}>
                  등록된 뉴스가 없습니다.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-t border-[var(--border)]">
                  <td className="px-3 py-2">
                    <Link
                      href={`/news/${item.id}`}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      {item.title}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{item.newsSource?.name ?? "-"}</td>
                  <td className="px-3 py-2">{formatDate(item.publishedAt)}</td>
                  <td className="px-3 py-2">{formatDate(item.collectedAt)}</td>
                  <td className="px-3 py-2">
                    <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-xs">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">{formatDate(item.createdAt)}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-xs text-red-700 hover:underline"
                      onClick={() => void onDelete(item.id)}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

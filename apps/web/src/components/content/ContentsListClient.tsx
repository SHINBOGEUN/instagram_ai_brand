"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";

type ContentRow = {
  id: string;
  type: string;
  status: string;
  title: string | null;
  createdAt: string;
  model: string | null;
  totalEstimatedCost: number | null;
  news?: { id: string; title: string } | null;
};

export function ContentsListClient() {
  const [items, setItems] = useState<ContentRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<ContentRow[]>("/contents")
      .then(setItems)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "로드 실패"),
      );
  }, []);

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--panel)]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[#f8fafc] text-[var(--muted)]">
            <tr>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">News</th>
              <th className="px-3 py-2">Model</th>
              <th className="px-3 py-2">Cost</th>
              <th className="px-3 py-2">Created</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-2">
                  <Link
                    className="font-medium text-[var(--accent)] hover:underline"
                    href={`/contents/${item.id}`}
                  >
                    {item.title || "(untitled)"}
                  </Link>
                </td>
                <td className="px-3 py-2">{item.type}</td>
                <td className="px-3 py-2">{item.status}</td>
                <td className="px-3 py-2">{item.news?.title ?? "-"}</td>
                <td className="px-3 py-2">{item.model ?? "-"}</td>
                <td className="px-3 py-2">
                  {item.totalEstimatedCost != null
                    ? `$${item.totalEstimatedCost}`
                    : "-"}
                </td>
                <td className="px-3 py-2">
                  {new Date(item.createdAt).toLocaleString("ko-KR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi } from "@/lib/admin-api";

export function GenerateContentButton({ newsId }: { newsId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onGenerate(force: boolean) {
    if (
      !window.confirm(
        force
          ? "강제 재생성은 LLM을 다시 호출하며 비용이 발생합니다. 진행할까요?"
          : "AI 콘텐츠 생성은 Planning+Writing LLM 호출로 비용이 발생할 수 있습니다. 진행할까요?",
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await adminApi<{
        reused: boolean;
        content: { id: string };
      }>(`/news/${newsId}/contents/generate`, {
        method: "POST",
        body: JSON.stringify({ force, contentType: "CAROUSEL" }),
      });
      setMessage(
        result.reused
          ? "기존 콘텐츠를 재사용했습니다."
          : "콘텐츠가 생성되었습니다.",
      );
      window.location.href = `/contents/${result.content.id}`;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "생성 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">AI Content Generation</h3>
          <p className="text-sm text-[var(--muted)]">
            최신 SUCCEEDED 분석이 필요합니다. Planning + Writing 2회 호출.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onGenerate(false)}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? "생성 중…" : "AI 콘텐츠 생성"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onGenerate(true)}
            className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm disabled:opacity-50"
          >
            강제 재생성
          </button>
          <Link
            href="/contents"
            className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm"
          >
            목록
          </Link>
        </div>
      </div>
      {message ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{message}</p>
      ) : null}
    </div>
  );
}

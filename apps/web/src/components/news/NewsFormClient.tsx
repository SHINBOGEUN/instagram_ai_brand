"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";
import { NEWS_STATUSES, NewsItem, NewsSource, NewsStatus } from "@/lib/types";

type Props = {
  mode: "create" | "edit";
  newsId?: string;
};

const emptyForm = {
  title: "",
  description: "",
  content: "",
  sourceId: "",
  sourceUrl: "",
  author: "",
  publishedAt: "",
  category: "",
  language: "ko",
  imageUrl: "",
  status: "COLLECTED" as NewsStatus,
};

export function NewsFormClient({ mode, newsId }: Props) {
  const router = useRouter();
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function bootstrap() {
      try {
        const sourceList = await fetchApi<NewsSource[]>(
          "/news-sources?activeOnly=true",
        );
        setSources(sourceList);

        if (mode === "edit" && newsId) {
          const news = await fetchApi<NewsItem>(`/news/${newsId}`);
          setForm({
            title: news.title,
            description: news.description ?? "",
            content: news.content ?? "",
            sourceId: news.sourceId,
            sourceUrl: news.sourceUrl ?? "",
            author: news.author ?? "",
            publishedAt: news.publishedAt
              ? news.publishedAt.slice(0, 16)
              : "",
            category: news.category ?? "",
            language: news.language ?? "ko",
            imageUrl: news.imageUrl ?? "",
            status: news.status,
          });
        } else if (sourceList[0]) {
          setForm((prev) => ({ ...prev, sourceId: sourceList[0].id }));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "초기화 실패");
      }
    }
    void bootstrap();
  }, [mode, newsId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      content: form.content.trim() || undefined,
      sourceId: form.sourceId,
      sourceUrl: form.sourceUrl.trim() || undefined,
      author: form.author.trim() || undefined,
      publishedAt: form.publishedAt
        ? new Date(form.publishedAt).toISOString()
        : undefined,
      category: form.category.trim() || undefined,
      language: form.language || "ko",
      imageUrl: form.imageUrl.trim() || undefined,
      status: form.status,
    };

    try {
      if (mode === "create") {
        const created = await adminApi<NewsItem>("/news", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.push(`/news/${created.id}`);
      } else if (newsId) {
        await adminApi<NewsItem>(`/news/${newsId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        router.push(`/news/${newsId}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {sources.length === 0 ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          활성 News Source가 없습니다.{" "}
          <Link href="/news/sources" className="underline">
            Source를 먼저 등록
          </Link>
          하세요.
        </div>
      ) : null}

      <Field label="제목 *">
        <input
          required
          className="w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </Field>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="출처 (NewsSource) *">
          <select
            required
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.sourceId}
            onChange={(e) => setForm({ ...form, sourceId: e.target.value })}
          >
            <option value="">선택</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="상태">
          <select
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.status}
            onChange={(e) =>
              setForm({ ...form, status: e.target.value as NewsStatus })
            }
          >
            {NEWS_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="원문 URL (중복 방지 키)">
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.sourceUrl}
            onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
            placeholder="https://..."
          />
        </Field>
        <Field label="게시일">
          <input
            type="datetime-local"
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.publishedAt}
            onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
          />
        </Field>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="작성자">
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.author}
            onChange={(e) => setForm({ ...form, author: e.target.value })}
          />
        </Field>
        <Field label="카테고리">
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
        </Field>
        <Field label="언어">
          <input
            className="w-full rounded-md border border-[var(--border)] px-3 py-2"
            value={form.language}
            onChange={(e) => setForm({ ...form, language: e.target.value })}
          />
        </Field>
      </div>

      <Field label="이미지 URL">
        <input
          className="w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={form.imageUrl}
          onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
        />
      </Field>

      <Field label="요약">
        <textarea
          className="min-h-20 w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>

      <Field label="본문">
        <textarea
          className="min-h-40 w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={form.content}
          onChange={(e) => setForm({ ...form, content: e.target.value })}
        />
      </Field>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || sources.length === 0}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "저장 중…" : mode === "create" ? "등록" : "저장"}
        </button>
        <Link
          href="/news"
          className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm"
        >
          목록
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[var(--muted)]">{label}</span>
      {children}
    </label>
  );
}

import { NewsFormClient } from "@/components/news/NewsFormClient";

export default function NewNewsPage() {
  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">뉴스 등록</h2>
        <p className="mt-1 text-[var(--muted)]">
          sourceUrl이 있으면 중복 등록이 거부됩니다.
        </p>
      </header>
      <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
        <NewsFormClient mode="create" />
      </div>
    </div>
  );
}

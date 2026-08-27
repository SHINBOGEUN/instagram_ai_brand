import { NewsFormClient } from "@/components/news/NewsFormClient";
import { AnalysisPanel } from "@/components/news/AnalysisPanel";
import { GenerateContentButton } from "@/components/content/GenerateContentButton";

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">뉴스 상세/수정</h2>
        <p className="mt-1 text-[var(--muted)]">ID: {id}</p>
      </header>
      <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
        <NewsFormClient mode="edit" newsId={id} />
      </div>
      <AnalysisPanel newsId={id} />
      <GenerateContentButton newsId={id} />
    </div>
  );
}

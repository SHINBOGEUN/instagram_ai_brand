import { ContentsListClient } from "@/components/content/ContentsListClient";

export default function ContentsPage() {
  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Contents</h2>
        <p className="mt-1 text-[var(--muted)]">
          AI 생성 Instagram 콘텐츠 초안 목록
        </p>
      </header>
      <ContentsListClient />
    </div>
  );
}

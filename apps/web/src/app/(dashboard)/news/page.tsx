import { NewsListClient } from "@/components/news/NewsListClient";

export default function NewsPage() {
  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">News</h2>
        <p className="mt-1 text-[var(--muted)]">
          수동 등록 + RSS/NewsAPI 자동 수집 결과. 출처는 NewsSource 관계를
          사용합니다.
        </p>
      </header>
      <NewsListClient />
    </div>
  );
}

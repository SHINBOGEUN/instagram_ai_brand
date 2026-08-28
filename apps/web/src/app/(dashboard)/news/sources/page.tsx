import Link from "next/link";
import { NewsSourcesClient } from "@/components/news/NewsSourcesClient";

export default function NewsSourcesPage() {
  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">News Sources</h2>
          <p className="mt-1 text-[var(--muted)]">
            RSS / NewsAPI 소스에서 실제 피드를 수집하거나, MANUAL 출처를
            등록합니다. 수집 결과는 News로 저장됩니다.
          </p>
        </div>
        <Link
          href="/news"
          className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm"
        >
          뉴스 목록
        </Link>
      </header>
      <NewsSourcesClient />
    </div>
  );
}

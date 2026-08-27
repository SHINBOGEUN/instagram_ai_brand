import Link from "next/link";
import { NewsSourcesClient } from "@/components/news/NewsSourcesClient";

export default function NewsSourcesPage() {
  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">News Sources</h2>
          <p className="mt-1 text-[var(--muted)]">
            뉴스 출처는 NewsSource로만 관리합니다. News에 출처 문자열을 중복
            저장하지 않습니다.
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

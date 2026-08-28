import { PublicationsClient } from "@/components/publications/PublicationsClient";

export default function PublicationsPage() {
  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Publications</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Instagram 자동 게시 없음. 검토 → <strong>게시 승인</strong> → 별도{" "}
          <strong>Instagram에 게시</strong> 2단계만 허용합니다.
        </p>
      </header>
      <PublicationsClient />
    </div>
  );
}

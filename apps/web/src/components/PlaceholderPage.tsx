export default function PlaceholderPage({
  title,
  phase,
}: {
  title: string;
  phase: string;
}) {
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="text-[var(--muted)]">
        이 메뉴는 {phase}에서 구현됩니다. Phase 1에서는 네비게이션 골격만
        준비합니다.
      </p>
    </div>
  );
}

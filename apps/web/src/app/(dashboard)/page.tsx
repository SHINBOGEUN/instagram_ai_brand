import { API_URL, fetchApi } from "@/lib/api";

type HealthResponse = {
  status: string;
  service: string;
  timestamp: string;
  database: string;
  providers: {
    llm: string;
    llmModel: string;
    image: string;
    imageModel: string;
  };
};

type ProvidersResponse = {
  llm: {
    active: string;
    model: string;
    available: string[];
    implemented: string[];
  };
  image: {
    active: string;
    model: string;
    available: string[];
    implemented: string[];
  };
};

async function loadDashboard() {
  try {
    const [health, providers] = await Promise.all([
      fetchApi<HealthResponse>("/health"),
      fetchApi<ProvidersResponse>("/providers"),
    ]);
    return { health, providers, error: null as string | null };
  } catch (error) {
    return {
      health: null,
      providers: null,
      error: error instanceof Error ? error.message : "API 연결 실패",
    };
  }
}

export default async function DashboardPage() {
  const { health, providers, error } = await loadDashboard();

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
        <p className="mt-1 text-[var(--muted)]">
          Phase 1 기반 구축 상태와 Provider 설정을 확인합니다.
        </p>
      </header>

      {error ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          API에 연결할 수 없습니다 ({error}). API를 먼저 실행하세요.
          <div className="mt-1 font-mono text-xs">{API_URL}</div>
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="API Status"
          value={health?.status ?? "unknown"}
          hint={health?.service ?? "offline"}
        />
        <StatCard
          label="Database"
          value={health?.database ?? "unknown"}
          hint="PostgreSQL"
        />
        <StatCard
          label="Phase"
          value="1"
          hint="Foundation only"
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            LLM Provider
          </h3>
          <p className="mt-2 text-xl font-semibold">
            {providers?.llm.active ?? health?.providers.llm ?? "-"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            model: {providers?.llm.model ?? health?.providers.llmModel ?? "-"}
          </p>
          <p className="mt-3 text-sm">
            implemented: {(providers?.llm.implemented ?? []).join(", ") || "-"}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Image Provider
          </h3>
          <p className="mt-2 text-xl font-semibold">
            {providers?.image.active ?? health?.providers.image ?? "-"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            model:{" "}
            {providers?.image.model ?? health?.providers.imageModel ?? "-"}
          </p>
          <p className="mt-3 text-sm">
            implemented:{" "}
            {(providers?.image.implemented ?? []).join(", ") || "-"}
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
        <h3 className="font-semibold">MVP Pipeline (이후 Phase)</h3>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
          <li>뉴스 입력</li>
          <li>AI 분석</li>
          <li>Instagram 게시물 생성</li>
          <li>이미지 생성/등록</li>
          <li>관리자 Preview → 승인</li>
          <li>Instagram 공식 API 게시</li>
        </ol>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold capitalize">{value}</p>
      <p className="mt-1 text-sm text-[var(--muted)]">{hint}</p>
    </div>
  );
}

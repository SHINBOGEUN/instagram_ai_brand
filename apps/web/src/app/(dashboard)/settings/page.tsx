import { fetchApi } from "@/lib/api";

type RuntimeSettings = {
  llmProvider: string;
  llmModel: string;
  imageProvider: string;
  imageModel: string;
  flags: Record<string, boolean>;
  systemSettings: Record<string, unknown>;
};

export default async function SettingsPage() {
  let settings: RuntimeSettings | null = null;
  let error: string | null = null;

  try {
    settings = await fetchApi<RuntimeSettings>("/settings/runtime");
  } catch (err) {
    error = err instanceof Error ? err.message : "API 연결 실패";
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
        <p className="mt-1 text-[var(--muted)]">
          환경변수 기반 런타임 설정을 표시합니다. (편집 UI는 이후 Phase)
        </p>
      </header>

      {error ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm">
          {error}
        </div>
      ) : (
        <pre className="overflow-auto rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">
          {JSON.stringify(settings, null, 2)}
        </pre>
      )}
    </div>
  );
}

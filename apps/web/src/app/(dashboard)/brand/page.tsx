"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";

type BrandGuide = {
  id: string;
  brandName: string;
  brandDescription: string | null;
  targetAudience: string | null;
  toneOfVoice: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  fontFamily: string | null;
  ctaStyle: string | null;
  contentRules: string | null;
  preferredExpressions: string[];
  prohibitedExpressions: string[];
  imageStyle: Record<string, unknown> | null;
};

export default function BrandGuidePage() {
  const [brand, setBrand] = useState<BrandGuide | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchApi<BrandGuide>("/brand-guide");
      setBrand(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!brand) return;
    setSaving(true);
    try {
      const updated = await fetchApi<BrandGuide>(`/brand-guide/${brand.id}`, {
        method: "PUT",
        body: JSON.stringify({
          brandName: brand.brandName,
          brandDescription: brand.brandDescription,
          targetAudience: brand.targetAudience,
          toneOfVoice: brand.toneOfVoice,
          primaryColor: brand.primaryColor,
          secondaryColor: brand.secondaryColor,
          accentColor: brand.accentColor,
          fontFamily: brand.fontFamily,
          ctaStyle: brand.ctaStyle,
          contentRules: brand.contentRules,
          preferredExpressions: brand.preferredExpressions,
          prohibitedExpressions: brand.prohibitedExpressions,
          imageStyle: brand.imageStyle,
        }),
      });
      setBrand(updated);
    } catch (err) {
      alert(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  }

  if (!brand) {
    return <p className="text-sm text-[var(--muted)]">{error || "불러오는 중…"}</p>;
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Brand Guide</h2>
        <p className="mt-1 text-[var(--muted)]">
          Phase 5 — 이미지 프롬프트와 렌더 스타일에 사용됩니다.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Brand Name" value={brand.brandName} onChange={(v) => setBrand({ ...brand, brandName: v })} />
        <Field label="Font Family" value={brand.fontFamily ?? ""} onChange={(v) => setBrand({ ...brand, fontFamily: v })} />
        <Field label="Primary Color" value={brand.primaryColor ?? ""} onChange={(v) => setBrand({ ...brand, primaryColor: v })} />
        <Field label="Secondary Color" value={brand.secondaryColor ?? ""} onChange={(v) => setBrand({ ...brand, secondaryColor: v })} />
        <Field label="Accent Color" value={brand.accentColor ?? ""} onChange={(v) => setBrand({ ...brand, accentColor: v })} />
        <Field label="Tone of Voice" value={brand.toneOfVoice ?? ""} onChange={(v) => setBrand({ ...brand, toneOfVoice: v })} />
      </div>

      <TextArea label="Brand Description" value={brand.brandDescription ?? ""} onChange={(v) => setBrand({ ...brand, brandDescription: v })} />
      <TextArea label="Target Audience" value={brand.targetAudience ?? ""} onChange={(v) => setBrand({ ...brand, targetAudience: v })} />
      <TextArea label="CTA Style" value={brand.ctaStyle ?? ""} onChange={(v) => setBrand({ ...brand, ctaStyle: v })} />
      <TextArea label="Content Rules" value={brand.contentRules ?? ""} onChange={(v) => setBrand({ ...brand, contentRules: v })} />
      <TextArea
        label="Image Style (JSON)"
        value={JSON.stringify(brand.imageStyle ?? {}, null, 2)}
        onChange={(v) => {
          try {
            setBrand({ ...brand, imageStyle: JSON.parse(v) as Record<string, unknown> });
          } catch {
            // keep typing
          }
        }}
      />
      <TextArea
        label="Preferred Expressions (comma separated)"
        value={brand.preferredExpressions.join(", ")}
        onChange={(v) =>
          setBrand({
            ...brand,
            preferredExpressions: v.split(",").map((s) => s.trim()).filter(Boolean),
          })
        }
      />
      <TextArea
        label="Prohibited Expressions (comma separated)"
        value={brand.prohibitedExpressions.join(", ")}
        onChange={(v) =>
          setBrand({
            ...brand,
            prohibitedExpressions: v.split(",").map((s) => s.trim()).filter(Boolean),
          })
        }
      />

      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {saving ? "저장 중…" : "저장"}
      </button>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[var(--muted)]">{label}</span>
      <input
        className="w-full rounded-md border border-[var(--border)] px-3 py-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[var(--muted)]">{label}</span>
      <textarea
        className="min-h-24 w-full rounded-md border border-[var(--border)] px-3 py-2 font-mono text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

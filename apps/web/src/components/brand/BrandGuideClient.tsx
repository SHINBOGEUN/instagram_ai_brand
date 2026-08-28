"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { adminApi } from "@/lib/admin-api";

type JsonRecord = Record<string, unknown>;

export type BrandGuide = {
  id: string;
  brandName: string;
  brandDescription: string | null;
  targetAudience: string | null;
  toneOfVoice: string | null;
  ctaStyle: string | null;
  contentRules: string | null;
  preferredExpressions: string[];
  prohibitedExpressions: string[];
  emojiPolicy: JsonRecord | null;
  hashtagPolicy: JsonRecord | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  fontFamily: string | null;
  imageStyle: JsonRecord | null;
  carouselStyle: JsonRecord | null;
  headlineStyle: JsonRecord | null;
  bodyStyle: JsonRecord | null;
};

type FormState = {
  brandName: string;
  toneOfVoice: string;
  targetAudience: string;
  ctaStyle: string;
  contentRules: string;
  preferredExpressions: string;
  prohibitedExpressions: string;
  emojiEnabled: boolean;
  emojiMaxPerCaption: number;
  hashtagMin: number;
  hashtagMax: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: string;
  imageStyleJson: string;
  carouselStyleJson: string;
  headlineStyleJson: string;
  bodyStyleJson: string;
};

function parseJsonField(value: unknown, fallback: JsonRecord): JsonRecord {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as JsonRecord;
  }
  return fallback;
}

function stringifyJson(value: unknown, fallback: JsonRecord): string {
  const obj = parseJsonField(value, fallback);
  return JSON.stringify(obj, null, 2);
}

function parseTagList(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function BrandGuideClient() {
  const [guide, setGuide] = useState<BrandGuide | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchApi<BrandGuide>("/brand-guide");
      setGuide(data);
      const emoji = parseJsonField(data.emojiPolicy, {
        enabled: false,
        maxPerCaption: 0,
      });
      const hashtag = parseJsonField(data.hashtagPolicy, {
        min: 5,
        max: 10,
        avoidGeneric: true,
      });
      setForm({
        brandName: data.brandName,
        toneOfVoice: data.toneOfVoice ?? "",
        targetAudience: data.targetAudience ?? "",
        ctaStyle: data.ctaStyle ?? "",
        contentRules: data.contentRules ?? "",
        preferredExpressions: (data.preferredExpressions ?? []).join(", "),
        prohibitedExpressions: (data.prohibitedExpressions ?? []).join(", "),
        emojiEnabled: Boolean(emoji.enabled),
        emojiMaxPerCaption: Number(emoji.maxPerCaption ?? 0),
        hashtagMin: Number(hashtag.min ?? 5),
        hashtagMax: Number(hashtag.max ?? 10),
        primaryColor: data.primaryColor ?? "#0F6E56",
        secondaryColor: data.secondaryColor ?? "#10233F",
        accentColor: data.accentColor ?? "#E7F5F0",
        fontFamily: data.fontFamily ?? "sans-serif",
        imageStyleJson: stringifyJson(data.imageStyle, { mood: "clean editorial" }),
        carouselStyleJson: stringifyJson(data.carouselStyle, {
          padding: 48,
          headlineSize: 42,
        }),
        headlineStyleJson: stringifyJson(data.headlineStyle, { weight: "bold" }),
        bodyStyleJson: stringifyJson(data.bodyStyle, { size: 18 }),
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!guide || !form) return;
    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      const parseOrThrow = (label: string, raw: string): JsonRecord => {
        try {
          const parsed = JSON.parse(raw) as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error(`${label} must be a JSON object`);
          }
          return parsed as JsonRecord;
        } catch (err) {
          throw new Error(
            err instanceof Error ? err.message : `${label} JSON invalid`,
          );
        }
      };

      const payload = {
        brandName: form.brandName.trim(),
        toneOfVoice: form.toneOfVoice.trim() || undefined,
        targetAudience: form.targetAudience.trim() || undefined,
        ctaStyle: form.ctaStyle.trim() || undefined,
        contentRules: form.contentRules.trim() || undefined,
        preferredExpressions: parseTagList(form.preferredExpressions),
        prohibitedExpressions: parseTagList(form.prohibitedExpressions),
        emojiPolicy: {
          enabled: form.emojiEnabled,
          maxPerCaption: form.emojiMaxPerCaption,
        },
        hashtagPolicy: {
          min: form.hashtagMin,
          max: form.hashtagMax,
          avoidGeneric: true,
        },
        primaryColor: form.primaryColor,
        secondaryColor: form.secondaryColor,
        accentColor: form.accentColor,
        fontFamily: form.fontFamily.trim() || undefined,
        imageStyle: parseOrThrow("imageStyle", form.imageStyleJson),
        carouselStyle: parseOrThrow("carouselStyle", form.carouselStyleJson),
        headlineStyle: parseOrThrow("headlineStyle", form.headlineStyleJson),
        bodyStyle: parseOrThrow("bodyStyle", form.bodyStyleJson),
      };

      const updated = await adminApi<BrandGuide>(`/brand-guide/${guide.id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setGuide(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return (
      <p className="text-sm text-[var(--muted)]">{error || "불러오는 중…"}</p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-8">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Brand Guide</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          콘텐츠·이미지 생성에 적용되는 브랜드 가이드를 편집합니다.
        </p>
      </div>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {saved && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          저장되었습니다.
        </p>
      )}

      <section className="space-y-4 rounded-lg border border-[var(--border)] p-5">
        <h3 className="font-medium">기본</h3>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">brandName</span>
          <input
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            value={form.brandName}
            onChange={(e) => setForm({ ...form, brandName: e.target.value })}
            required
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">toneOfVoice</span>
          <input
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            value={form.toneOfVoice}
            onChange={(e) => setForm({ ...form, toneOfVoice: e.target.value })}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">targetAudience</span>
          <input
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            value={form.targetAudience}
            onChange={(e) =>
              setForm({ ...form, targetAudience: e.target.value })
            }
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-[var(--border)] p-5">
        <h3 className="font-medium">표현</h3>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">
            preferredExpressions (쉼표 또는 줄바꿈)
          </span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            rows={2}
            value={form.preferredExpressions}
            onChange={(e) =>
              setForm({ ...form, preferredExpressions: e.target.value })
            }
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">
            prohibitedExpressions (쉼표 또는 줄바꿈)
          </span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            rows={2}
            value={form.prohibitedExpressions}
            onChange={(e) =>
              setForm({ ...form, prohibitedExpressions: e.target.value })
            }
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-[var(--border)] p-5">
        <h3 className="font-medium">정책</h3>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.emojiEnabled}
              onChange={(e) =>
                setForm({ ...form, emojiEnabled: e.target.checked })
              }
            />
            emojiPolicy.enabled
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">maxPerCaption</span>
            <input
              type="number"
              min={0}
              className="rounded border border-[var(--border)] px-3 py-2 text-sm"
              value={form.emojiMaxPerCaption}
              onChange={(e) =>
                setForm({
                  ...form,
                  emojiMaxPerCaption: Number(e.target.value),
                })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">hashtag min</span>
            <input
              type="number"
              min={0}
              className="rounded border border-[var(--border)] px-3 py-2 text-sm"
              value={form.hashtagMin}
              onChange={(e) =>
                setForm({ ...form, hashtagMin: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">hashtag max</span>
            <input
              type="number"
              min={0}
              className="rounded border border-[var(--border)] px-3 py-2 text-sm"
              value={form.hashtagMax}
              onChange={(e) =>
                setForm({ ...form, hashtagMax: Number(e.target.value) })
              }
            />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-[var(--border)] p-5">
        <h3 className="font-medium">CTA / Content Rules</h3>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">ctaStyle</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            rows={2}
            value={form.ctaStyle}
            onChange={(e) => setForm({ ...form, ctaStyle: e.target.value })}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">contentRules</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
            rows={3}
            value={form.contentRules}
            onChange={(e) =>
              setForm({ ...form, contentRules: e.target.value })
            }
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-[var(--border)] p-5">
        <h3 className="font-medium">Visual (이미지·렌더링)</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">primaryColor</span>
            <input
              type="color"
              className="h-10 w-full rounded border border-[var(--border)]"
              value={form.primaryColor}
              onChange={(e) =>
                setForm({ ...form, primaryColor: e.target.value })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">secondaryColor</span>
            <input
              type="color"
              className="h-10 w-full rounded border border-[var(--border)]"
              value={form.secondaryColor}
              onChange={(e) =>
                setForm({ ...form, secondaryColor: e.target.value })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">accentColor</span>
            <input
              type="color"
              className="h-10 w-full rounded border border-[var(--border)]"
              value={form.accentColor}
              onChange={(e) =>
                setForm({ ...form, accentColor: e.target.value })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-[var(--muted)]">fontFamily</span>
            <input
              className="w-full rounded border border-[var(--border)] px-3 py-2 text-sm"
              value={form.fontFamily}
              onChange={(e) =>
                setForm({ ...form, fontFamily: e.target.value })
              }
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">imageStyle (JSON)</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 font-mono text-xs"
            rows={4}
            value={form.imageStyleJson}
            onChange={(e) =>
              setForm({ ...form, imageStyleJson: e.target.value })
            }
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">carouselStyle (JSON)</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 font-mono text-xs"
            rows={4}
            value={form.carouselStyleJson}
            onChange={(e) =>
              setForm({ ...form, carouselStyleJson: e.target.value })
            }
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">headlineStyle (JSON)</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 font-mono text-xs"
            rows={3}
            value={form.headlineStyleJson}
            onChange={(e) =>
              setForm({ ...form, headlineStyleJson: e.target.value })
            }
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-[var(--muted)]">bodyStyle (JSON)</span>
          <textarea
            className="w-full rounded border border-[var(--border)] px-3 py-2 font-mono text-xs"
            rows={3}
            value={form.bodyStyleJson}
            onChange={(e) =>
              setForm({ ...form, bodyStyleJson: e.target.value })
            }
          />
        </label>
      </section>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-[var(--sidebar)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "저장 중…" : "저장"}
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md border border-[var(--border)] px-4 py-2 text-sm"
        >
          다시 불러오기
        </button>
      </div>
    </form>
  );
}

import { existsSync } from 'fs';
import { join } from 'path';

/** Bundled + system font filenames searched in order. */
export const KOREAN_FONT_FILE_NAMES = [
  'NotoSansCJKkr-Regular.otf',
  'NotoSansKR-Regular.otf',
  'NotoSansCJK-Regular.ttc',
  'NotoSansCJKkr-Regular.otf',
] as const;

/**
 * Candidate directories for bundled fonts (source + dist + cwd variants).
 */
export function bundledFontDirectories(moduleDir: string): string[] {
  return [
    join(moduleDir, '../../../../assets/fonts'),
    join(moduleDir, '../../../assets/fonts'),
    join(process.cwd(), 'assets/fonts'),
    join(process.cwd(), 'apps/api/assets/fonts'),
  ];
}

/**
 * System font paths for Linux (Docker fonts-noto-cjk) and Windows fallback.
 */
export function systemFontCandidates(): string[] {
  return [
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJKkr-Regular.otf',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
    'C:/Windows/Fonts/malgun.ttf',
    'C:/Windows/Fonts/malgunsl.ttf',
  ];
}

export function resolveKoreanFontCandidates(
  moduleDir: string,
  configuredPath?: string,
): string[] {
  const fromDirs = bundledFontDirectories(moduleDir).flatMap((dir) =>
    KOREAN_FONT_FILE_NAMES.map((name) => join(dir, name)),
  );

  const ordered = [
    configuredPath,
    ...fromDirs,
    ...systemFontCandidates(),
  ].filter((p): p is string => Boolean(p));

  // Preserve order while deduplicating.
  return [...new Set(ordered)];
}

export function findExistingFontPath(candidates: string[]): string | null {
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return null;
}

# Phase 6 — News Collection (compliance-oriented)

## Goal

외부 **공개 RSS / 공식 News API**에서 뉴스 **메타데이터**를 수집해 `News`에 적재한다.
수집은 `News` 저장에서 끝난다. LLM 분석·Content·FLUX 이미지는 **자동 연쇄하지 않는다**.

> 이 문서는 **기술적/운영적 보호장치**를 설명한다.
> 법률 자문이 아니며, 구현만으로 법적 안전이 보장된다고 단정하지 않는다.
> 서비스 출시 전 대상 국가의 저작권법·플랫폼 약관·각 피드/API 이용조건을 별도 검토해야 한다.
> RSS/NewsAPI 약관 적합 여부는 코드가 자동 판정하지 않는다 — 운영자 확인 필수.
> 상세: [phase9-production-readiness.md](./phase9-production-readiness.md)

## Architecture

```text
Admin / Cron(opt-in) / POST /news/collect
        │
        ▼
 NewsCollectService
        ├── RssFeedCollector     (type=RSS, redirect-safe fetch)
        └── NewsApiCollector     (type=NEWS_API)
        │
        ▼
 News (metadata + short summary ≤800 chars)
        │  (manual / explicit API only)
        ▼
 analyze → content → AI image (ORIGINAL) → render → (later) Publication
```

## Principles

1. Prefer official RSS / official News API / explicitly allowed feeds.
2. No HTML scraping by default.
3. Do not archive full article HTML/body.
4. Do not download or store article photos for republishing.
5. Do not pass article photos into FLUX/Gemini.
6. Instagram copy must be AI-rewritten from analysis facts, not verbatim article paste.
7. Keep provenance: News → Analysis → Content → ContentImage → Publication.
8. Cost protection: collect ≠ auto LLM/image/publish.

## Source types & ingestRole

| type | 수집 | 필수 |
|------|------|------|
| `MANUAL` | 없음 | — |
| `RSS` | 공개 RSS/Atom | `feedUrl` (SSRF-safe https) |
| `NEWS_API` | NewsAPI.org | `NEWS_API_KEY` + `configJson` |

| ingestRole | 의미 | 예시 |
|------------|------|------|
| `PUBLISHER` | 매체/공식 피드 | BBC 공식 RSS |
| `DISCOVERY` | aggregator — 링크 발견용 | Google News RSS |

Aggregator는 언론사(publisher)처럼 표시하지 않는다.
DISCOVERY 수집 시 Content/Analysis 출처명은 가능하면 **원문 URL host**를 사용한다.

### Operator policy metadata (not a legal verdict)

NewsSource may store:

- `policyNote` — 운영자 확인용 메모
- `termsUrl` — 약관/이용조건 링크
- `attributionRequired` — Content 오버레이에 출처 표시 권장

시스템은 약관을 자동 판정하지 않는다.

## Stored News fields (collect)

- `title`, `sourceUrl` (원문 링크, 변경하지 않음)
- `canonicalUrl` (tracking 파라미터 제거한 중복 키)
- `externalId` (RSS guid 등)
- `description` / `content` ≤ 800자 요약만 (`content:encoded` / full HTML 미저장)
- `publishedAt`, `collectedAt`
- `imageUrl` = **항상 null** (수집 경로)

Analysis LLM 입력도 요약 ≤800자로 제한한다 (`ANALYSIS_MAX_LLM_SUMMARY_CHARS`).

## API

| Method | Path |
|--------|------|
| POST | `/news/collect` |
| POST | `/news-sources/:id/collect` |

## Env

| Key | Default | Meaning |
|-----|---------|---------|
| `NEWS_AUTO_COLLECT_ENABLED` | `false` | hourly cron |
| `NEWS_COLLECT_MAX_ITEMS_PER_SOURCE` | `10` | per-run cap |
| `NEWS_COLLECT_MAX_AGE_DAYS` | `14` | skip older items (`0` disables) |
| `NEWS_COLLECT_TIMEOUT_MS` | `30000` | timeout |
| `NEWS_API_KEY` | empty | NewsAPI |
| `ANALYSIS_MAX_LLM_SUMMARY_CHARS` | `800` | LLM에 전달하는 뉴스 요약 상한 |
| `IMAGE_SHOW_AI_GENERATED_LABEL` | `false` | Admin preview RENDERED 라벨 |
| `IMAGE_AI_GENERATED_LABEL_TEXT` | `AI 생성 이미지` | 라벨 문구 |

### Operational recommendation (AI label)

- **Admin preview**: 기본 OFF 가능 (작업 중 시야 방해 최소화).
- **Instagram 실제 게시 단계**: `IMAGE_SHOW_AI_GENERATED_LABEL=true`로 **ON을 권장**한다.
  게시물이 AI 생성 배경임을 이용자에게 오인시키지 않기 위한 **운영 권장사항**이며, 법적 의무 여부를 단정하지 않는다.

## SSRF

- http/https only
- localhost / 127.0.0.1 / ::1 / private IPv4·IPv6 / link-local 차단
- RSS fetch: redirect를 수동 follow하며 **매 hop 재검증** (`safe-fetch.ts`)
- NewsAPI: `redirect: 'error'`

## Data deletion

- `NewsAnalysis` → News 삭제 시 Cascade
- `Content.newsId` / `Content.newsAnalysisId` → **ON DELETE SET NULL**
  - 이미 생성된 Content / ContentImage / Storage 파일은 News 삭제 후에도 유지
  - Content에 저장된 `sourceName` / `sourceUrl` 스냅샷으로 출처 추적 가능

## Copyright / Attribution Policy

1. 본 시스템은 뉴스 원문 전문을 저장하지 않는다.
2. 기사 원본 이미지를 자동 저장/재게시하지 않는다.
3. 뉴스는 제목/짧은 요약/출처 URL 중심으로 수집한다.
4. AI 이미지는 기사 원본 사진을 복제하지 않고 새롭게 생성한다.
5. Content에는 가능한 경우 원본 출처(`sourceName` / `sourceUrl` / attribution overlay)를 표시한다.
6. 각 RSS/API의 이용약관 및 상업적 이용 조건은 **운영자가 확인**해야 한다 (`policyNote` / `termsUrl` 참고용).
7. 본 시스템의 구현은 법률 자문이 아니며, 서비스 출시 전 대상 국가의 저작권법/플랫폼 약관을 별도로 검토한다.

## AI Image Policy

- Images are **AI-generated** scenes (FLUX/Gemini/etc.), not downloaded article photos.
- **No article-photo reuse** as provider input or storage assets from RSS/NewsAPI.
- **No watermark / logo / masthead imitation** in prompts.
- **No embedded article text** in the generated bitmap (`No text` / `No letters` / …).
- App applies **separate text overlay** (headline/source) on RENDERED assets.
- **Source attribution** overlay when `attributionRequired` is true.
- Optional on-image disclaimer: `AI 생성 이미지` / `AI-generated image` (recommend ON for Instagram publish).
- Do not recreate a specific real news photograph or celebrity likeness.

## Cost protection

Automated path stops at:

`RSS/NewsAPI → News row`

Explicit separate steps (never auto-chained from collect):

`News → Analysis → Content → Image → Instagram`

## Out of scope

- HTML full-article scraper
- Article image download/republish
- Auto analyze/generate/FLUX after collect
- Claiming RSS/AI = legal clearance

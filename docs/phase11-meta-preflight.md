# Phase 11 — Meta Graph Connectivity Preflight

> 이 단계는 **실제 Instagram 게시가 아니다**.  
> `POST /{ig-user-id}/media` 와 `POST /{ig-user-id}/media_publish` 는 **호출하지 않는다**.  
> 법적 안전을 보장한다고 단정하지 않는다.

## 목적

Meta credentials가 설정된 환경에서 **읽기 전용** Graph 호출로 연결성만 검증한다.

허용 예:

- `GET /{ig-user-id}?fields=id,username,account_type,...`
- `GET /{ig-user-id}/content_publishing_limit`
- `GET /debug_token` (APP_ID + APP_SECRET 있을 때)

금지:

- `POST .../media`
- `POST .../media_publish`

## API

| Method | Path | 설명 |
|--------|------|------|
| `GET` | `/instagram/meta-preflight` | 게시물 없이 Meta/Storage/env 점검 (Admin) |
| `POST` | `/publications/:id/preflight` | Phase 10 confirmation token + Phase 11 checklist/`reportText` |

응답에 `reportText` 가 포함되며 형식은:

```text
INSTAGRAM_PREFLIGHT
[PASS/FAIL] ...
Graph media call: 0
Graph media_publish call: 0
READY_FOR_REAL_PUBLISH: YES/NO
```

Token / secret 값은 로그·응답에 출력하지 않는다.

## Storage

| 환경 | 기대 |
|------|------|
| 개발 | `STORAGE_DRIVER=local` 허용 |
| 실제 Instagram `image_url` | Instagram이 접근 가능한 **공개 HTTPS URL** |
| 운영 권장 | S3 또는 Cloudflare R2 + 공개 CDN |

현재 S3 PUT는 SigV4 미완(Bearer stub). 운영 업로드 경로가 완성되기 전에는  
HTTPS tunnel/CDN으로 이미 공개된 객체 URL만 가정하거나, 실제 게시를 보류한다.

## READY_FOR_REAL_PUBLISH

`YES` 조건 (모두 필요):

1. Checklist 전 항목 PASS
2. `INSTAGRAM_PUBLISHER=graph`
3. `INSTAGRAM_ALLOW_REAL_PUBLISH=true`
4. 이 Preflight 동안 media / media_publish 호출 0

이후에도 실제 게시는 운영자가 **「실제 Instagram 게시해」** 라고 명시한 뒤에만 진행한다.

## Smoke

```bash
cd apps/api
npx ts-node -r tsconfig-paths/register scripts/smoke-instagram-meta-preflight.ts
```

관련: [phase10-preflight.md](./phase10-preflight.md), [instagram-publishing.md](./instagram-publishing.md)

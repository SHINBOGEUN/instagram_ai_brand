# Phase 12 — Meta 연결 준비 & HTTPS Image Preflight

> **실제 Instagram 게시는 이 Phase의 목표가 아니다.**  
> `POST /{ig-user-id}/media` · `POST /{ig-user-id}/media_publish` 는 호출하지 않는다.  
> 법적 안전을 보장한다고 단정하지 않는다.

관련: [phase11-meta-preflight.md](./phase11-meta-preflight.md), [instagram-publishing.md](./instagram-publishing.md)

---

## 1. Meta 환경변수 가이드

| 변수 | 용도 | 확인 위치 |
|------|------|-----------|
| `INSTAGRAM_PUBLISHER` | `mock`(기본) 또는 `graph`. graph여도 아래 게이트 없으면 게시 거부 | `.env` |
| `INSTAGRAM_ALLOW_REAL_PUBLISH` | 두 번째 인간 게이트. `true`일 때만 Graph publisher가 publish 허용 | `.env` — **기본 false** |
| `INSTAGRAM_ACCESS_TOKEN` | Page/User access token (가능하면 `enc:v1:` 암호화). **로그·UI에 절대 출력 금지** | Meta Developer → App → Graph API Explorer / 장기 토큰 도구 |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Instagram Professional 계정의 IG User ID | Graph `GET /me/accounts` → Page → `instagram_business_account{id}` 또는 Business Suite |
| `INSTAGRAM_APP_ID` | Meta App ID (`debug_token`용, 선택) | developers.facebook.com → App settings |
| `INSTAGRAM_APP_SECRET` | Meta App Secret (`debug_token`용, 선택). **로그 금지** | App settings → Basic |
| `INSTAGRAM_GRAPH_API_VERSION` | 기본 `v21.0` | Meta 문서 |
| `INSTAGRAM_CONFIRMATION_TTL_SECONDS` | Preflight confirmation token TTL | 앱 설정 |

### 권한 (둘 중 한 경로)

**Facebook Login for Business**

- `instagram_basic`
- `instagram_content_publish`
- `pages_read_engagement`
- (역할에 따라) `ads_management` / `ads_read`

**Instagram Login**

- `instagram_business_basic`
- `instagram_business_content_publish`

### 권장 설정 순서

1. Professional(Business/Creator) Instagram + Facebook Page 연결  
2. Meta App에 Instagram product / 권한 추가 (App Review as needed)  
3. Access Token + IG Business Account ID를 `.env`에 설정 (커밋 금지)  
4. `GET /instagram/meta-preflight` 로 읽기 전용 검증  
5. HTTPS public image URL 준비 (아래)  
6. 운영자 명시 승인 후에만 `INSTAGRAM_PUBLISHER=graph` + `INSTAGRAM_ALLOW_REAL_PUBLISH=true`

---

## 2. Development: Local Storage + HTTPS Tunnel

Tunnel은 **Production Storage가 아니다.** 로컬 파일은 그대로 두고, Instagram crawler가 볼 수 있는 HTTPS origin만 노출한다.

예시 (Cloudflare Tunnel):

```bash
# API가 :3001 에서 /api/v1/assets/... 제공 중일 때
cloudflared tunnel --url http://localhost:3001
```

`.env` 예:

```env
STORAGE_DRIVER=local
STORAGE_ROOT=./storage
# cloudflared가 준 https origin + API assets prefix
STORAGE_PUBLIC_BASE_URL=https://xxxx.trycloudflare.com/api/v1/assets
```

서명된 IG 미디어 경로는 `/public/ig-media/:token` 이다.  
Preflight는 이 HTTPS URL을 SSRF 가드와 함께 probe한다.

주의:

- tunnel URL은 재시작 시 바뀔 수 있음  
- 인증 없이 공개되는 경로 범위를 최소화 (서명 토큰 TTL)  
- Production CDN으로 취급하지 말 것

---

## 3. Production Storage (권장)

```text
RENDERED PNG (local generate)
  → S3 or Cloudflare R2 (SigV4 upload — 현재 stub, 미완성)
  → 공개 HTTPS CDN / object URL
  → Instagram image_url
```

현재 코드:

- `STORAGE_DRIVER=s3` 시 PUT는 **SigV4 미구현 Bearer stub** → **운영 업로드 NOT COMPLETE**
- 실게시 전에 SDK로 업로드를 완성하거나, 이미 공개된 객체를 `S3_PUBLIC_BASE_URL`에 미러링해야 함

환경변수: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`

---

## 4. Public Image URL Preflight

검증:

- HTTPS only  
- localhost / private IP 차단  
- redirect 매 hop SSRF 재검증  
- HTTP 200  
- `Content-Type: image/*`  
- PNG/JPEG magic  
- 1:1 (목표 1080×1080)  
- 바이트 상한 (`IMAGE_MAX_BYTES`)

API:

- `GET /instagram/meta-preflight` — 계정/env (+ base URL config)  
- `POST /publications/:id/preflight` — 위 + 샘플 `resolvePublishUrl` probe + confirmation token

---

## 5. Admin UI

Publications 화면 상단 **Instagram Connection** 패널:

- Connected / Not Connected  
- Token·Business Account **설정 여부만** (값 비표시)  
- Connection checklist + `READY FOR TEST PUBLISH`  
- Graph publisher인데 READY=NO 이면 「실제 Instagram에 게시」 버튼 비활성

---

## 6. 게시 게이트 (유지)

모두 충족해도 이 Phase에서는 **실제 게시 테스트를 실행하지 않는다.**

1. Admin auth  
2. APPROVED + snapshot VALID  
3. Preflight PASS + confirmation token  
4. `INSTAGRAM_PUBLISHER=graph`  
5. `INSTAGRAM_ALLOW_REAL_PUBLISH=true`  
6. UI 명시 확인  
7. 운영자가 「실제 Instagram 게시해」라고 명시한 경우만 (정책)

`AUTO_PUBLISH_ENABLED`는 코드에서 항상 false.

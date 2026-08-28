# Instagram Publishing (Phase 8–11)

> 자동 게시는 **구현되지 않으며** 허용되지 않는다.
> 관리자 승인 → **Final Instagram Preview** → **Preflight** → 명시적 「실제 Instagram에 게시」만 Meta Graph API를 호출한다.
>
> 기본값: `INSTAGRAM_PUBLISHER=mock`, `INSTAGRAM_ALLOW_REAL_PUBLISH=false` (실호출 없음).
>
> 이 문서는 법률 자문이 아니며, 구현만으로 약관·법적 적합성을 보장한다고 단정하지 않는다.

상세 Preflight: [phase10-preflight.md](./phase10-preflight.md)  
Meta 연결성(읽기 전용): [phase11-meta-preflight.md](./phase11-meta-preflight.md)  
Meta 연결 준비 + HTTPS image: [phase12-meta-connection.md](./phase12-meta-connection.md)  
`GET /instagram/meta-preflight` — media / media_publish **미호출**


공식 참고:

- [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)
- [IG User Media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media/)
- [IG Container](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-container/)

## Meta App 설정

1. Meta Developer App 생성
2. Instagram Graph / Instagram API product 추가
3. App Review에서 content publishing 관련 권한 승인 (Live)
4. Facebook Login for Business 또는 Instagram Login 구성

## Instagram Professional account

- Instagram **Professional** (Business 또는 Creator) 계정 필요
- Facebook Page에 연결되어야 함 (Facebook Login 경로)
- IG User ID (= Business Account ID) 확인

## 필요한 권한 (Facebook Login 경로 예시)

- `instagram_basic`
- `instagram_content_publish`
- `pages_read_engagement`
- (Business Manager 역할에 따라) `ads_management` / `ads_read` 등

Instagram Login 경로 예: `instagram_business_basic`, `instagram_business_content_publish`

## Access Token

- User access token (장기 토큰 권장)
- 환경변수: `INSTAGRAM_ACCESS_TOKEN`
- 로그 / 에러 / API 응답 / 프론트 번들에 **절대 포함 금지**
- 선택: `TOKEN_ENCRYPTION_KEY` + `enc:v1:...` 암호문

## Instagram Account ID

```env
INSTAGRAM_BUSINESS_ACCOUNT_ID=<IG_USER_ID>
```

## 공개 HTTPS image hosting

Instagram은 `image_url`을 **공개 HTTPS**로 fetch한다. 로컬 `./storage`는 외부에서 접근 불가.

| 환경 | 권장 |
|------|------|
| 로컬 Mock | `INSTAGRAM_PUBLISHER=mock` (HTTPS 불필요) |
| 로컬 Graph 실험 | HTTPS 터널 + `STORAGE_PUBLIC_BASE_URL` + signed `/assets/public/ig-media/:token` |
| 운영 | **S3-compatible / Cloudflare R2** (`STORAGE_DRIVER=s3`) |

Signed URL:

- 전체 storage directory static 공개 금지
- HMAC + TTL (`STORAGE_PUBLISH_URL_TTL_SECONDS`)
- path traversal / 비이미지 확장자 거부

## API 흐름

1. `POST /{ig-user-id}/media` — container (`image_url`, `caption`)
2. `GET /{container-id}?fields=status_code` — `FINISHED` 대기 (`IN_PROGRESS` / `ERROR` / `EXPIRED` / `PUBLISHED`)
3. `POST /{ig-user-id}/media_publish` — `creation_id`
4. (선택) media `permalink` 조회

Carousel: child containers (`is_carousel_item=true`) → parent `media_type=CAROUSEL` → publish.

## Token 관리

- 만료 전 long-lived 교환 / 갱신 (운영 체크리스트)
- DB plaintext 금지
- `TokenCryptoService`로 선택적 암호화

## Rate limit

- 공식: 약 24시간 rolling window 내 API publish 한도 (계정별 `content_publishing_limit` 확인)
- 앱도 자체 제한 권장
- HTTP 429만 제한적 retry (container 생성). **`media_publish`는 자동 retry 하지 않음** (중복 게시 위험)

## 실패 처리

| 상황 | 동작 |
|------|------|
| 400/401/403/invalid media | 즉시 FAILED, retry 없음 |
| 429/5xx (container) | 최대 1회 transient retry |
| media_publish 실패 | FAILED, 자동 retry 없음 |
| DB crash after IG success | `igMediaId` 있으면 recover → PUBLISHED |

## 중복 게시 방지

- Content ↔ Publication 1:1
- APPROVED + snapshot 필수
- CAS `APPROVED|FAILED → PUBLISHING`
- container id 선저장 후 `media_publish`
- 기존 `igMediaId`면 idempotent 완료

## 관리자 승인 필수 / 자동 게시 금지

```text
READY_FOR_REVIEW → APPROVE → APPROVED → [명시적 게시] → PUBLISHING → PUBLISHED
```

`AUTO_PUBLISH_ENABLED`는 코드에서 **강제 false**.

## 운영 전 체크리스트

- [ ] `INSTAGRAM_PUBLISHER=mock` 기본 유지, graph는 의도적 전환만
- [ ] Professional IG + Page 연결 + 권한 Live
- [ ] HTTPS 공개 이미지 (R2/S3 또는 signed URL + 공개 API)
- [ ] Admin Basic Auth / proxy 설정 (브라우저에 secret 없음)
- [ ] Token 미커밋 / 미로그
- [ ] 승인 snapshot / caption / attribution 확인
- [ ] 실제 `media_publish` 전 Preflight 보고 및 **명시적 승인**

관련: [publishing-policy.md](./publishing-policy.md)

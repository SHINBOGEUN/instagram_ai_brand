# Phase 9 — Production Readiness

> 기술적 보호장치를 제공하지만, 실제 상업적 이용 가능 여부는 각 뉴스 제공자 약관·Meta 정책·관련 법률을 운영자가 확인해야 한다.
> 본 문서는 법적 안전을 보장한다고 단정하지 않는다.

## Pipeline (자동 체이닝 없음)

```text
RSS/NewsAPI collect  ↛  Analysis  ↛  Content  ↛  Image  ↛  Instagram
```

각 단계는 **명시적 Admin 요청**만 실행한다. Cron은 collect만(옵트인).

## 이중 Instagram 게시 게이트

실 Meta 호출 조건 (모두 필요):

1. 관리자 승인 `APPROVED` + snapshot 일치  
2. `INSTAGRAM_PUBLISHER=graph`  
3. **`INSTAGRAM_ALLOW_REAL_PUBLISH=true`** (기본 false — 운영자 명시 승인)  
4. Admin이 UI에서 「실제로 게시」 확인  

`AUTO_PUBLISH_ENABLED`는 코드에서 강제 false.

## Auth

- Publication GET/POST: AdminBasicAuth  
- Collect / Analyze / Content mutate / Image generate·render: AdminBasicAuth  
- Production: `ADMIN_BASIC_PASSWORD` 필수 (부팅 fail-fast)  
- Browser secret 금지 → Next `/api/admin/*` 프록시  

## Copyright / News

- 전문·`content:encoded`·원문 HTML 미저장  
- 기사 이미지 URL 수집 시 null  
- aggregator vs publisher (`ingestRole`)  
- RSS/NewsAPI 약관은 **자동 판정하지 않음** — 운영자 확인  

## SSRF / Storage

- localhost/private IP/scheme 차단, redirect 재검증  
- 잔존: DNS rebinding 완전 방지는 추가 harden 여지  
- path traversal 차단, signed IG media URL, 운영은 S3/R2 권장  

## Audit

- PublicationAuditLog: SUBMIT_REVIEW / APPROVE / REJECT / INVALIDATE / PUBLISH / PUBLISH_FAILED  
- OpsAuditLog: NEWS_COLLECT / ANALYZE / CONTENT_GENERATE / IMAGE_GENERATE / IMAGE_REGENERATE  
- AIUsageLog: LLM/image 비용  

## Real API policy (Phase 9)

이번 검증에서 FLUX / Gemini / Instagram Graph / 유료 NewsAPI **실호출 0**.

실제 Instagram 테스트는 운영자가 **"실제 Instagram 테스트 진행해"** 라고 명시한 뒤에만 진행.

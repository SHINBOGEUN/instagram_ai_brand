# Phase 10 — Instagram Preflight & Final Preview

> 실제 Graph `media` / `media_publish`는 **운영자가 명시적으로**  
> 「실제 Instagram 테스트 진행해」라고 요청하고  
> `INSTAGRAM_PUBLISHER=graph` + `INSTAGRAM_ALLOW_REAL_PUBLISH=true` + Preflight token  
> 이 모두 갖춰진 뒤에만 호출된다.  
> 이 문서는 법적 안전을 보장한다고 단정하지 않는다.

## 사용자 흐름

```text
APPROVED
  → Instagram 최종 미리보기 (GET .../final-preview)
  → Preflight (POST .../preflight) → confirmationToken
  → 최종 확인 Dialog「실제 Instagram에 게시」
  → POST .../publish { confirmationToken }
```

## Preview == Publish

`buildInstagramPublishPayload()` 단일 빌더:

- Final Preview
- Preflight
- Publish caption / image set

이 모두 동일 payload를 사용한다.

## Confirmation token

- Preflight PASS 시 단기 HMAC token 발급
- DB에는 **hash만** 저장 (raw token / secrets 미저장·미로그)
- Publish 시 검증 후 1회용 소진
- 만료/불일치 → Graph 호출 0

## 자동 게시 금지

`AUTO_PUBLISH_ENABLED` 코드 강제 false.  
Image 생성 → Instagram 자동 게시 경로 없음.

관련: [instagram-publishing.md](./instagram-publishing.md), [phase9-production-readiness.md](./phase9-production-readiness.md)

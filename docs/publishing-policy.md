# Publishing Policy (Phase 7)

> 본 시스템은 Instagram에 콘텐츠를 **자동 게시하지 않는다**.
>
> 모든 게시물은 관리자가 최종 검토하고 **명시적으로 승인**한 뒤,
> 별도로 **「Instagram에 게시」**를 눌렀을 때만 게시 프로세스가 시작된다.
>
> 이 문서는 법률 자문이 아니며, 구현만으로 법적·약관상 안전을 보장한다고 단정하지 않는다.

## 자동 게시 금지

다음을 허용하지 않는다.

- RSS 수집 후 자동 게시
- Analysis / Content / Image 완료 후 자동 게시
- Scheduler / cron에 의한 Instagram 게시
- `AUTO_PUBLISH_ENABLED=true` 로 자동 게시 활성화 (코드에서 **강제 false**)

## 관리자 승인 필수

```text
DRAFT → READY_FOR_REVIEW → [게시 승인] → APPROVED
                              → [Instagram에 게시] → PUBLISHING → PUBLISHED
```

`APPROVED`가 아니면 Instagram publisher를 호출하지 않는다.

## 승인 Snapshot

승인 시점에 저장:

- contentId, contentVersion, generationFingerprint
- approvalFingerprint
- renderedImageIds (slide → ContentImage id)
- caption, hashtags, sourceName, sourceUrl
- approvedAt, approvedBy

게시 시 현재 Content/Image와 비교. 불일치 시 `PUBLISH_BLOCKED_APPROVAL_INVALID` 및 **Instagram 호출 0회**.

Content 수정 / Image 재생성 시 `APPROVED` → `READY_FOR_REVIEW` 로 승인 무효화.

## 게시 전 Validation

- 상태 APPROVED (또는 FAILED 재시도 + 유효 snapshot)
- snapshot 일치
- caption/attribution
- RENDERED SUCCEEDED + isLatest
- 파일 존재, MIME(png/jpeg), 크기 상한, 1:1 비율
- 이미 PUBLISHED / PUBLISHING 이면 차단
- CAS(`updateMany` where APPROVED|FAILED)로 동시 게시 race 완화

## 중복 게시 방지

- Content ↔ Publication 1:1 (`contentId` unique)
- `PUBLISH_ALREADY_PUBLISHED` 로 재게시 차단
- stuck `PUBLISHING`(media id 없음)은 `recover-publishing`으로 APPROVED 복귀 후 재시도

## AI 이미지 정책

- 기사 원본 사진 재사용 금지
- AI 생성 장면 + 앱 텍스트 overlay
- `IMAGE_SHOW_AI_GENERATED_LABEL` 기본 ON (운영 투명성 목적, 법적 의무 단정 아님)

## Source attribution

- Content에 sourceName / sourceUrl / attribution 유지
- DISCOVERY(aggregator)는 원문 host를 출처로 사용
- 원문 HTML/전문을 caption에 복사하지 않음

## RSS / NewsAPI 약관

각 피드·API 이용조건·상업적 이용 가능 여부는 **운영자가 확인**해야 한다.
시스템은 약관을 자동 판정하지 않는다.

## Instagram 연동 (다음 Phase)

필요 계정/권한 (참고):

- Instagram Professional (Business/Creator)
- Meta App + content publishing 권한
- 공개 HTTPS 이미지 URL

환경변수 (Phase 7 기본 mock):

```env
INSTAGRAM_PUBLISHER=mock
INSTAGRAM_ACCESS_TOKEN=
INSTAGRAM_BUSINESS_ACCOUNT_ID=
```

`InstagramGraphPublisher`는 stub이며 **실제 `media_publish`를 호출하지 않는다.**

## API Token 보안

- Access token을 로그/에러 메시지에 출력하지 않음
- `.env`에만 보관, 커밋 금지
- 게시 승인/게시는 Admin Basic Auth (`ADMIN_BASIC_*` / `x-admin-key`) 필요

## 비용 발생 지점

| 단계 | 비용 | 자동? |
|------|------|-------|
| RSS collect | 외부 fetch만 | opt-in cron |
| LLM analysis | 토큰 | 수동 |
| Content LLM | 토큰 | 수동 |
| FLUX/Gemini image | 이미지 요금 | 수동 |
| Instagram publish | Meta 한도 | **수동 승인+게시만** |

## 관련 문서

- [instagram-publishing.md](./instagram-publishing.md) — Phase 8 Graph API / hosting
- [instagram-publishing-policy.md](./instagram-publishing-policy.md)
- [news-collection.md](./news-collection.md)
- [instagram.md](./instagram.md)

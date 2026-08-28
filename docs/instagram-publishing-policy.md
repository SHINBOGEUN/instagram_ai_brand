# Instagram Publishing Policy

> **Canonical ops policy:** [publishing-policy.md](./publishing-policy.md) (Phase 7).
>
> 본 시스템은 Instagram에 콘텐츠를 **자동 게시하지 않는다**.
>
> 모든 게시물은 관리자가 최종 검토하고 **명시적으로 승인**한 후에만 게시할 수 있다.
>
> 승인 이후 Content 또는 Image가 변경되면 기존 승인은 **무효화**되며 다시 검토가 필요하다.

## Flow

```text
RSS/News API → News → Analysis → Content → AI Image
        → Publication DRAFT
        → READY_FOR_REVIEW
        → [관리자 검토]
        → [게시 승인] → APPROVED   (Instagram API 호출 없음)
        → [Instagram에 게시] → PUBLISHING → PUBLISHED
```

승인 버튼과 Instagram 게시 버튼은 **분리**된다.

## States (`PublicationStatus`)

| Status | Meaning |
|--------|---------|
| `DRAFT` | 초안 |
| `READY_FOR_REVIEW` | 관리자 검토 대기 |
| `REJECTED` | 반려 |
| `APPROVED` | 게시 승인됨 (아직 IG API 호출 전) |
| `PUBLISHING` | Mock/실게시 진행 중 |
| `PUBLISHED` | 게시 완료 |
| `FAILED` | 게시 실패 |

## Rules

1. `DRAFT` / `READY_FOR_REVIEW` / `REJECTED` 에서는 Instagram API 호출 금지.
2. `POST /publications/:id/publish` 는 **`APPROVED`만** 허용. 아니면 `PUBLISH_NOT_APPROVED`.
3. Publish 시 승인 스냅샷과 현재 Content/RENDERED 이미지가 일치해야 함. 불일치 시 `PUBLISH_BLOCKED_APPROVAL_INVALID` 및 **IG 호출 0회**.
4. Content 수정 / 이미지 재생성 / 재렌더 시 `APPROVED` → `READY_FOR_REVIEW` 로 승인 무효화.
5. `AUTO_PUBLISH_ENABLED` 는 **코드에서 강제 false** (환경변수로 켜도 무시).
6. Scheduler / RSS / Content 완료 / Image 완료 경로에서 publish를 호출하지 않는다.

## APIs

| Method | Path | Notes |
|--------|------|-------|
| POST | `/contents/:contentId/publications` | create DRAFT |
| POST | `/publications/:id/submit-review` | → READY_FOR_REVIEW |
| POST | `/publications/:id/approve` | → APPROVED (no IG) |
| POST | `/publications/:id/reject` | → REJECTED |
| POST | `/publications/:id/publish` | Mock IG only for now |
| GET | `/publications` | list |
| GET | `/publications/:id` | detail + audit |

## Approval snapshot

Locked at approve time:

- `approvedAt`, `approvedBy`
- `approvedContentVersion`
- `approvedFingerprint` (caption/title/hashtags/slides/rendered ids)
- `approvedRenderedSnapshot` (`slideId → ContentImage.id`)

## Audit log

`PublicationAuditLog`: action (`APPROVE`/`REJECT`/`PUBLISH`/…), actor, timestamp, versions, result, error.

## Current Instagram client

**MockInstagramPublisher only** — real `media_publish` is not called until explicitly requested.

# Instagram Publishing Policy (planned for Phase 8 + approval gate)

Official Instagram Graph / Content Publishing API only — **never auto-publish**.

See [instagram-publishing-policy](./instagram-publishing-policy.md).

## Requirements

- Instagram Professional account (Business or Creator)
- Meta App with content publishing permissions
- Publicly reachable HTTPS image URLs for media containers
- No unofficial APIs, password login, or browser automation
- **Admin approve + explicit publish** (two separate actions)

## Publish flow

1. Content + RENDERED images ready
2. Create Publication (DRAFT) → submit → READY_FOR_REVIEW
3. Admin reviews preview
4. Admin **approve** (APPROVED) — no Instagram API
5. Admin **Instagram에 게시** — currently Mock publisher only
6. Later: real container + `media_publish` only after explicit operator request

## Rate limits

Account publishing limits apply (moving 24h window). Exact quotas should be verified against current Meta docs at implementation time.

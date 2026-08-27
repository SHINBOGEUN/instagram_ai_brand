# Instagram API (planned for Phase 8)

Official Instagram Graph / Content Publishing API only.

## Requirements

- Instagram Professional account (Business or Creator)
- Meta App with content publishing permissions
- Publicly reachable HTTPS image URLs for media containers
- No unofficial APIs, password login, or browser automation

## Publish flow (later)

1. Admin approves content
2. Create media container(s)
3. Wait until FINISHED
4. `media_publish`
5. Store Publication record

## Rate limits

Account publishing limits apply (moving 24h window). Exact quotas should be verified against current Meta docs at implementation time.

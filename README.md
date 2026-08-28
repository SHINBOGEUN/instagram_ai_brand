# Instagram AI Brand

AI 기반 Instagram 콘텐츠 자동화 플랫폼 (Admin + API).

현재 상태: **Phase 5 — Image Generation & Rendering 완료**

## 기술 스택

- Frontend: Next.js + TypeScript
- Backend: NestJS + TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Infra: Docker / Docker Compose
- LLM (MVP): OpenAI (Provider abstraction 준비)
- Image (MVP): Gemini (Provider abstraction 준비)

## 디렉터리

```text
apps/api   NestJS API
apps/web   Next.js Admin Dashboard
docs/      설계 문서
```

## 사전 요구사항

- Node.js 20+
- Docker Desktop (PATH에 `docker` 명령이 잡혀 있어야 함)
- PostgreSQL은 Docker Compose로 실행 (로컬 설치 불필요)

> 참고: Prisma ORM은 **v6**를 사용합니다. (최신 Prisma CLI 플랫폼 도구와 구분)

## 환경변수

```bash
cp .env.example .env
```

주요 변수:

| Key | 설명 |
|-----|------|
| `DATABASE_URL` | PostgreSQL 연결 문자열 |
| `API_PORT` | API 포트 (기본 3001) |
| `NEXT_PUBLIC_API_URL` | Admin이 호출할 API base URL |
| `LLM_PROVIDER` | 기본 `openai` |
| `LLM_MODEL` | 예: `gpt-4o-mini` |
| `OPENAI_API_KEY` | Phase 3부터 사용 |
| `IMAGE_PROVIDER` | 기본 `gemini` |
| `IMAGE_MODEL` | 예: `gemini-3.1-flash-image` |
| `GOOGLE_AI_API_KEY` | Phase 5 이미지 생성 |
| `IMAGE_PROVIDER` | `gemini` (prod) / `mock` (tests) |
| `IMAGE_PRICE_PER_UNIT` | 이미지 1장당 USD (AIUsageLog) |

## 로컬 개발 (권장)

### 1) DB만 Docker로 실행

```bash
docker compose -f docker-compose.dev.yml up -d
```

### 2) API

```bash
cd apps/api
cp ../../.env.example ../../.env   # 최초 1회
npx prisma generate
npx prisma migrate dev --name init
npm run start:dev
```

API: http://localhost:3001/api/v1/health

### 3) Web

```bash
cd apps/web
npm run dev
```

Admin: http://localhost:3000

## Docker로 전체 실행

```bash
cp .env.example .env
docker compose up -d --build
```

- Web: http://localhost:3000
- API: http://localhost:3001/api/v1/health
- DB: localhost:5432

## 테스트

```bash
cd apps/api
npm test
```

## Phase 1에서 제공하는 API

- `GET /api/v1/health`
- `GET /api/v1/providers`
- `GET /api/v1/settings/runtime`

## 문서

- [architecture](docs/architecture.md)
- [database](docs/database.md)
- [api](docs/api.md)
- [ai](docs/ai.md)
- [instagram](docs/instagram.md)
- [deployment](docs/deployment.md)
- [cost](docs/cost.md)

## Git 커밋 예

```text
feat: initialize project foundation (phase 1)
```

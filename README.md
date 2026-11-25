<div align="center">

<img src="assets/banner.svg" alt="Gym Tracker: plan the program, log the reality, track the progress." width="100%"/>

<br/>

### Your training plan is a blueprint. Your workouts are reality. Track both.

**Gym Tracker** is a full-stack training application built to production standards. Design multi-week programs, clone expert templates, generate workouts onto your calendar, and log every set, all behind secure JWT authentication with an admin back-office.

<br/>

![Java](https://img.shields.io/badge/Java-25-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-Standalone-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Flyway](https://img.shields.io/badge/Flyway-CC0200?style=for-the-badge&logo=flyway&logoColor=white)

[![CI](https://img.shields.io/github/actions/workflow/status/EdrisKorbi/Gym-Tracking-Application/ci.yml?branch=main&label=backend%20CI&style=flat-square)](https://github.com/EdrisKorbi/Gym-Tracking-Application/actions)
![Backend](https://img.shields.io/badge/backend-phases_1--7_complete-22C55E?style=flat-square)
![Frontend](https://img.shields.io/badge/frontend-in_progress-F59E0B?style=flat-square)

[Features](#-features) · [Architecture](#-architecture) · [Quick start](#-quick-start) · [API](#-api-reference) · [Testing](#-testing--ci) · [Roadmap](#-roadmap)

</div>

---

## Why Gym Tracker?

Most workout apps blur *what you planned* and *what you actually did*. Gym Tracker separates them by design:

> **Blueprint vs Reality.** Programs, phases, and routines form a strict hierarchy (the plan). Workouts and exercises are flexible logs (what really happened). Deleting a plan never destroys your history.

## ✨ Features

| | Feature | Status |
|---|---|---|
| 🔐 | JWT authentication with refresh tokens, BCrypt-secured accounts | ✅ Done |
| 👤 | Self-service profile: view, update, change password, soft-delete account | ✅ Done |
| 🛡️ | Role-based access (`USER` / `ADMIN`) and admin back-office for user status and roles | ✅ Done |
| 🏗️ | Program builder: programs → phases → routines → routine exercises | ✅ Done |
| 🧬 | Master templates: browse and deep-clone into your own account | ✅ Done |
| 📅 | Workout generation engine: turn a program into scheduled workouts | ✅ Done |
| 🏋️ | Workout logging with exercises and statuses (`PLANNED`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED`) | ✅ Done |
| 📦 | Standard `ApiResponse<T>` envelope, pagination on list endpoints | ✅ Done |
| ⚡ | N+1 elimination (`@EntityGraph`, batch fetching), optimistic locking (`@Version`) | ✅ Done |
| 🚦 | Per-IP rate limiting on register and login (Bucket4j) | ✅ Done |
| 🧪 | Testcontainers integration test against a real PostgreSQL | ✅ Done |
| 🖥️ | Angular app: auth, guards, interceptor, dashboard KPIs, workouts, admin users | 🚧 In progress |
| 🧰 | Workout execution tracker and 12-week blueprint builder UI | 🛠️ Planned |
| 📴 | Offline-first PWA with sync and conflict handling | 🛠️ Planned |
| 🐳 | Docker Compose, Redis, message queue, S3 media storage | 🛠️ Planned |
| 🤖 | RAG-powered insights over workout history, table partitioning | 🔭 Future |

## 🧩 Architecture

```mermaid
flowchart LR
    U[👤 Browser<br/>Angular SPA] -- JWT --> API
    subgraph Backend [Spring Boot API]
        API[Controllers<br/>/api/v1] --> S[Services]
        S --> R[Spring Data JPA<br/>Repositories]
    end
    R --> DB[(🐘 PostgreSQL<br/>Flyway-managed schema)]
    API -. Swagger UI .-> D[📖 OpenAPI docs]
```

### Data model

```mermaid
erDiagram
    USERS ||--o{ PROGRAMS : owns
    USERS ||--o{ WORKOUTS : logs
    USERS ||--o{ REFRESH_TOKENS : has
    PROGRAMS ||--o{ PROGRAM_PHASES : contains
    PROGRAM_PHASES ||--o{ ROUTINES : contains
    ROUTINES ||--o{ ROUTINE_EXERCISES : contains
    WORKOUTS ||--o{ EXERCISES : contains
    PROGRAM_PHASES |o--o{ WORKOUTS : "phase_id (nullable)"
    ROUTINES |o--o{ WORKOUTS : "routine_id (nullable)"
```

`routine_id` and `phase_id` on `workouts` are independently nullable, which supports three cases: scheduled routine workouts, ad-hoc workouts during a phase, and fully standalone sessions. Blueprint rows are cascaded on delete, while workouts keep their history through `ON DELETE SET NULL`.

### Engineering highlights

- **Schema safety:** Flyway migrations (`V1`–`V4`) with Hibernate set to `ddl-auto=validate`, so the database is never silently altered.
- **Concurrency:** optimistic locking via `@Version` prevents lost updates.
- **Performance:** `@EntityGraph` for single lists, `default_batch_fetch_size=100` for deep trees, foreign-key indexes on every hot join, `open-in-view` disabled.
- **Security:** stateless JWT filter, `@PreAuthorize("hasRole('ADMIN')")` on back-office routes, soft-delete with an active flag, sensitive updates isolated at `/me/password`.
- **Consistency:** one `ApiResponse<T>` envelope and a global exception handler for every error.
- **Frontend:** standalone components, signals, lazy-loaded routes, `authGuard` / `adminGuard` / `guestGuard`, and an auth HTTP interceptor.

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Backend | Java 25, Spring Boot 4.1, Spring Data JPA, Spring Security, Bean Validation |
| Auth | JWT (jjwt 0.12) with refresh tokens |
| Database | PostgreSQL, Flyway migrations |
| API docs | springdoc OpenAPI / Swagger UI |
| Rate limiting | Bucket4j (in-memory, per IP) |
| Monitoring | Spring Boot Actuator (`/actuator/health`) |
| Testing | JUnit 5, Testcontainers (PostgreSQL 15) |
| Frontend | Angular (standalone, signals), TypeScript, SCSS |
| CI | GitHub Actions |

## 🚀 Quick Start

### Prerequisites

- JDK 25
- PostgreSQL running locally, with an empty database named `gymapp_db`
- Node.js and the Angular CLI (for the frontend)
- Docker (only to run the integration tests)

### 1. Database

```sql
CREATE DATABASE gymapp_db;
```

Flyway creates all tables on first start.

### 2. Backend

Check the datasource username and password in `backend/src/main/resources/application.properties`, then:

```bash
cd backend
./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run
```

- API: `http://localhost:8080/api/v1`
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Health: `http://localhost:8080/actuator/health`

### 3. Frontend

```bash
cd frontend
npm install
ng serve
```

Open `http://localhost:4200`. The API base URL is set in `frontend/src/environments/environment.ts` (`http://localhost:8080/api/v1`).

## 📡 API Reference

All routes live under `/api/v1`, return the `ApiResponse<T>` envelope, and require a `Bearer` token unless marked public. Interactive docs are in Swagger UI.

### Users and authentication

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/users/register` | Public (rate-limited) | Create an account |
| `POST` | `/users/login` | Public (rate-limited) | Get access and refresh tokens |
| `POST` | `/users/refresh` | Public | Exchange a refresh token |
| `GET` | `/users/me` | User | Current profile |
| `PUT` | `/users/me` | User | Update profile |
| `PUT` | `/users/me/password` | User | Change password |
| `DELETE` | `/users/me` | User | Soft-delete account |

### Programs and templates

| Method | Route | Description |
|---|---|---|
| `GET` | `/programs` | List your programs (paginated) |
| `GET` | `/programs/{id}` | Program with its phases and routines |
| `POST` | `/programs` | Create a program |
| `PUT` | `/programs/{id}` | Update a program |
| `DELETE` | `/programs/{id}` | Delete a program (workout history is kept) |
| `GET` | `/programs/templates` | Browse master templates (paginated) |
| `POST` | `/programs/{id}/clone` | Deep-copy a template into your account |
| `POST` | `/programs/{id}/generate` | Schedule workouts from a program |

### Workouts

| Method | Route | Description |
|---|---|---|
| `POST` | `/workouts` | Log a workout |
| `GET` | `/workouts` | List workouts (paginated, sortable) |
| `GET` | `/workouts/{id}` | Workout with exercises |
| `PUT` | `/workouts/{id}` | Update a workout |
| `DELETE` | `/workouts/{id}` | Delete a workout |

### Admin (`ROLE_ADMIN`)

| Method | Route | Description |
|---|---|---|
| `GET` | `/admin/users` | List all users |
| `PATCH` | `/admin/users/{id}/status` | Activate or ban a user |
| `PATCH` | `/admin/users/{id}/role` | Change a user's role |

### Response envelope

```json
{ "success": true, "message": "Workout retrieved successfully", "data": { } }
```

## 🧪 Testing & CI

```bash
cd backend
mvn clean test
```

`AbstractIntegrationTest` starts a disposable **PostgreSQL 15 container** with Testcontainers, so tests run Flyway migrations and real HTTP requests against a real database, with no mocks and no dependence on your local data. `FullWorkflowIntegrationTest` exercises the complete flow end to end.

The **Enterprise Backend CI** workflow runs the same suite with JDK 25 on every push to `main` or `develop` and on pull requests to `main`.

`backend/login_tests.csv` contains data-driven login scenarios for Postman runs.

## 🗂 Project Structure

```
Gym-Tracking-Application/
├── .github/workflows/ci.yml          # Backend CI
├── backend/
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/gymapp/backend/
│       │   ├── config/               # Security, JWT filter, OpenAPI
│       │   ├── controller/           # Admin, Program, User, Workout
│       │   ├── dto/                  # Request / response DTOs, ApiResponse<T>
│       │   ├── entity/               # JPA entities
│       │   ├── enums/                # Role, WorkoutStatus
│       │   ├── exception/            # Global exception handling
│       │   ├── repository/           # Spring Data repositories
│       │   └── service/              # Auth, JWT, Program, Workout, generation, rate limiting
│       ├── main/resources/db/migration/   # Flyway V1–V4
│       └── test/                     # Testcontainers integration tests
└── frontend/
    └── src/app/
        ├── core/                     # guards, interceptors, models, services
        ├── features/                 # auth, dashboard, workouts, admin
        └── shared/ui/                # reusable UI components
```

## 🗺 Roadmap

- [x] **Phases 1–6:** architecture, JWT auth, CRUD, programs, workout generation and cloning, API standardization, production readiness
- [x] **Phase 7:** user self-service, roles, soft delete, admin endpoints, integration tests
- [ ] **Phase 8:** Angular architecture and auth *(in progress)*
- [ ] **Phase 9:** workout execution tracker, template marketplace, blueprint builder UI
- [ ] **Phase 10:** offline-first PWA with IndexedDB sync and `409 Conflict` handling
- [ ] **Phase 11:** Docker Compose, Redis caching and rate limiting, message queue, S3 media storage
- [ ] **Phase 12:** PostgreSQL partitioning and RAG-based AI insights over workout history

## ⚠️ Before you deploy

This project is built for local development. Before exposing it anywhere:

- Move the **database password** (`application.properties`) and the **JWT signing secret** (`JwtService`) into environment variables or a secrets manager, rotate both, and keep them out of version control.
- Replace the in-memory rate limiter with a shared store (Redis) if you run more than one instance.

## 🤝 Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first to discuss the approach.

## 📄 License

No license file is included yet. Add one (for example MIT) to clarify usage terms.

---

<div align="center">

Built by [Edris Korbi](https://github.com/EdrisKorbi) · Spring Boot · Angular · PostgreSQL

</div>

# CLAUDE.md — AI Assistant Context for GadgetGrid

> Read this file first. It is written for **any AI coding assistant** (Claude, Copilot, Cursor, Gemini, ChatGPT, future tools) and for human contributors who want a fast, accurate mental model.
> Last updated: 2026-10-21 · Companion files: `README.md` (human overview), `system.settings` (machine-readable standards), `improvements.json` (prioritised backlog).
> Statements marked **[verified]** were confirmed by reading the code; **[assumed]** need confirmation.

---

## Project Summary

**GadgetGrid** is a consumer-electronics online store for the Indian market.

- **Frontend:** React 19 + Vite 5 single-page app (plain JavaScript, custom router, custom stores). Repository root.
- **Backend:** Spring Boot 3.5.16 on Java 25, REST + JWT, PostgreSQL 16 with Flyway. Path: `backend/gadget-store/`.
- **Integrations:** Google Sign-In, Cashfree payments, Google Gemini ("GridBot" assistant).
- **Maturity:** feature-rich capstone, **not production-ready** (overall score 2.6 / 5). Critical issues are listed under [Known Technical Debt](#known-technical-debt).

## Business Context

- Shoppers browse ~74 seeded products, build a cart/wishlist, check out with **COD, CARD or UPI**, and track orders.
- One **admin** manages products (CRUD + image upload). Admin APIs for orders/payments exist but have no UI yet.
- Currency **INR**. GST 18 %; shipping free above ₹999 else ₹49 (computed in the **client** today; see debt item D5).
- Core business invariants — **never break these**:
  1. Stock never goes negative or oversells under concurrency.
  2. An order's items are an immutable snapshot (history survives product deletion/repricing).
  3. Exactly one payment per order.
  4. A payment becomes `PAID` only through verified payment (gateway confirmation, COD delivery, or admin action).
  5. Money is never computed with floating point.

## Architecture Overview

```
Browser (React SPA, localStorage)
   │  fetch /api/**  (Bearer JWT)            ┌─> Cashfree (create session, verify order)
   ▼                                         │
Vite proxy (dev) / reverse proxy (prod) ─> Spring Boot ─┼─> Google tokeninfo (ID-token check)
                                             │          └─> local disk /uploads
                                             ▼
                                        PostgreSQL 16 (Flyway)
Browser ──────────────────────────────> Gemini API (⚠️ direct; key exposed — see D3)
```

- **Backend layering:** `controller → service (@Transactional) → repository → DB`; DTO **records** at the boundary; central `GlobalExceptionHandler` → RFC 7807 `ProblemDetail`.
- **Statelessness:** no server session; JWT per request. Only uploads on local disk break horizontal scaling.
- **Same-origin assumption:** no CORS configuration exists. The Vite proxy hides this in dev. [verified]
- **Frontend data flow:** `components/pages → hooks/state → services/catalogApi → services/apiClient.api() → /api`. DTOs are mapped by `services/adapters.js`.
- **Stores:** `src/state/*` use `useSyncExternalStore`; cart/wishlist are persisted to `localStorage` for guests and **re-hydrated from the server** for signed-in shoppers (`state/session.js`).

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React `^19.3.1`, Vite `^5.4.11`, CSS per component, `styles/theme.css` tokens (light/dark) |
| API | Spring Boot 3.5.16, Java 25, Spring Web, Validation, Security, Data JPA, Actuator (health only) |
| Auth | JJWT 0.12.6 (HS256), BCrypt, Google Identity Services |
| DB | PostgreSQL 16, Flyway (`V1__init_schema.sql`, `V2__item_names.sql`) |
| Docs | springdoc-openapi 2.8.17, `APIDocumentation.yaml` |
| Tests | JUnit 5 + Spring Boot Test + H2 (PostgreSQL mode); **no frontend tests** |
| Ops | Docker (multi-stage, non-root), docker-compose (api + db); **no CI** |

## Folder Structure

```
./                                  Frontend project root
├── src/
│   ├── pages/        Home, Product, Cart, Checkout (reducer + steps), Orders, OrderConfirmation,
│   │                 Wishlist, Auth, AdminProducts, PaymentReturn (⚠️ not routed)
│   ├── components/   One folder per component (JSX + CSS)
│   ├── state/        authStore, cartStore, wishlistStore, orderStore, toastStore, session, persistedStore
│   ├── services/     apiClient (the ONLY /api caller), catalogApi, adapters, productCache, gridbot
│   ├── hooks/        useDebouncedField, useLiveStock, useProductSearch, ...
│   ├── lib/          pricing, validation, filters, invoice, cashfree, migrations (pure helpers)
│   ├── router/       Custom History-API router + useFilters (URL-synced filters)
│   └── data/         catalog.js (category list), reviews.js (static demo reviews)
├── legacy_unused/    ⚠️ dead code — do not import from here
├── images/ , public/images/  duplicate assets (public/ is the served copy)
└── backend/gadget-store/
    ├── src/main/java/com/gadgetstore/{config,controller,service,repository,model,dto,security,web,exception,util}
    ├── src/main/resources/{application.yml, application-prod.yml, db/migration/, seed/products.json}
    ├── src/test/java/com/gadgetstore/{api,service,security}
    ├── APIDocumentation.yaml · Dockerfile · docker-compose.yml · docs/ · TestReport.md
    └── application.yaml   ⚠️ working-directory override (multipart limits) — easy to confuse with application.yml
```

## System Components

| Component | Location | Purpose / notes |
|---|---|---|
| `SecurityConfig` | `config/` | Stateless chain; role rules; default deny; JSON 401/403 |
| `JwtService` / `JwtAuthenticationFilter` | `security/` | Issue (`sub=email`, `uid`, `role`) and verify tokens |
| `AuthService`, `GoogleAuthService` | `service/` | Register/login; Google ID-token verification via `tokeninfo` |
| `CartService`, `WishlistService` | `service/` | Per-user server cart/wishlist (shared PK with `users`) |
| `CheckoutService` | `service/` | **One transaction:** validate stock → decrement → create order + payment → clear lines; order status machine with restock on cancel |
| `PaymentService` | `service/` | Payment lifecycle and admin transitions. ⚠️ `pay()` is a *simulation* that auto-approves |
| `CashfreeService` | `service/` | Create gateway session; verify with Cashfree server-to-server (amount + `PAID`) |
| `ProductCatalogService`, `AdminProductService` | `service/` | Public search/filter (Specifications) and admin CRUD |
| `UploadController` | `controller/` | Admin image upload to local disk, served at `/uploads/**` |
| `AdminSeeder`, `ProductSeeder` | `config/` | Create admin; load seed products only when table empty |
| `RequestTrackingInterceptor` | `web/` | Adds `X-Request-Id`, logs latency |
| `apiClient.api()` | `src/services/` | Bearer injection, RFC 7807 → `ServiceError`, auto-logout on 401 |
| `checkoutReducer` + steps | `src/pages/CheckoutPage/` | Address → Payment → Review state machine with draft persistence |
| `GridBot` | `components/GridBot`, `services/gridbot.js` | Gemini chat constrained to catalogue; multi-model fallback |
| Custom `Router` | `src/router/Router.jsx` | `matchRoute`, navigation guards (unsaved checkout) |

## User Roles

| Role | Who | Notes |
|---|---|---|
| Guest | Anonymous visitor | Browse, search, local cart |
| `SHOPPER` | Registered/Google user | Cart, wishlist, checkout, own orders/payments |
| `ADMIN` | Seeded single operator | Product CRUD, uploads, order/payment admin APIs. Email + password only (Google sign-in rejected) |

The UI **replaces the whole shell with `AdminProducts`** when `role === 'ADMIN'` (`App.jsx`). This is a UX convenience, **not** a security control.

## Authentication Model

1. `POST /api/auth/register|login|google` → `{ token, tokenType: Bearer, expiresInSeconds, userId, name, email, role }`.
2. SPA stores the session in `localStorage['gg:auth']` and sends `Authorization: Bearer <jwt>`.
3. `JwtAuthenticationFilter` verifies signature/expiry and builds the principal (`AuthenticatedUser`: `id`, `email`, `role`). Invalid token → request continues anonymously → rules answer 401.
4. Default TTL 60 min; **no refresh, no revocation**. On 401 the client clears the session and shows a toast.
5. Google: client obtains an ID token (GSI) → server calls `oauth2.googleapis.com/tokeninfo`, checks `aud == GOOGLE_CLIENT_ID` and `email_verified`, find-or-creates a `SHOPPER` with an unusable random password.

## Authorization Rules

| Pattern | Access |
|---|---|
| `/api/auth/**`, `/actuator/health/**`, Swagger/api-docs, `/error` | Public |
| `GET /api/products/**`, `GET /uploads/**` | Public |
| `/api/admin/**` | `ADMIN` |
| `/api/wishlist/**`, `/api/cart/**`, `/api/orders/**`, `/api/payments/**` | `SHOPPER` |
| everything else | authenticated (default deny) |

Object-level rule: services look up orders/payments **by authenticated `userId`** and return *not found* for other users' resources. Always derive the user from `@AuthenticationPrincipal`, **never** from a request field.

## API Standards

- Base `/api`, JSON, `camelCase` fields, plural kebab-case paths, `UPPER_SNAKE` enums.
- Errors: **RFC 7807** (`application/problem+json`) — `title`, `detail`, `status`, optional `errors` map; clients read `detail`/`title`. Never leak stack traces.
- Status codes: 200/201/204; 400 validation; 401; 403; 404; **409 for business conflicts** (stock, invalid transition, already paid).
- Pagination: `page` (0-based), `size` (1–100) → `PageResponse<T>`.
- Every response carries `X-Request-Id`.
- DTOs are Java `record`s with Bean Validation. **Never return JPA entities.**
- Contract file: `backend/gadget-store/APIDocumentation.yaml`. It currently **omits** `POST /api/auth/google`, `POST /api/payments/cashfree/session|verify`, `POST /api/admin/uploads` — add them when touching those areas.
- Frontend rule: only `src/services/apiClient.js` calls `/api` (exception today: the upload `fetch` in `AdminProducts.jsx` — do not copy that pattern).

## Database Standards

- Schema is owned by **Flyway**. `ddl-auto` is `none` (prod) / `validate` (tests). **Never** let Hibernate change the schema and **never edit an applied migration** — add `V3__...sql`.
- Money: `NUMERIC(p,2)` ↔ `BigDecimal`. Timestamps: `TIMESTAMP WITH TIME ZONE`, UTC.
- Mutable aggregates (`products`, `orders`, `payments`) have a `version` column → optimistic locking. Keep it.
- Constraints are part of the contract: `stock >= 0`, discount 0–100, `quantity >= 1`, unique `users.email`, `orders.order_number`, `payments.order_id`.
- `order_items` and `cart_items.product_id` intentionally have **no FK** to `products`. Do not "fix" this.
- `V2` added trigger-maintained `product_name`/`user_email` columns on cart/wishlist items; entities don't map them. Don't remove the triggers casually; note they are PL/pgSQL (not H2-compatible).
- Naming: snake_case, `idx_{table}_{cols}`, `uq_`, `ck_`, `fk_`.
- Seed data: `src/main/resources/seed/products.json` (the other `products.json` copies are redundant).

## Testing Expectations

- **Every behaviour change or bug fix ships with a test that fails without it.**
- Backend: JUnit 5 + Mockito for services; `@SpringBootTest`/MockMvc for API; *target:* Testcontainers PostgreSQL 16 (H2 cannot run `V2` triggers — likely failing today; run `mvn test` to confirm). Must cover: concurrent checkout/stock, order & payment state machines, authorisation matrix, Cashfree verification (mock HTTP), migrations.
- Frontend (none exist yet): Vitest + React Testing Library for `lib/*`, `checkoutReducer`, stores, `apiClient`; Playwright for browse → cart → checkout → pay → admin ships.
- No real network in unit tests (mock Gemini, Google, Cashfree). No sleeps; deterministic data.
- Coverage targets: backend ≥ 80 % line, frontend ≥ 70 % line.
- Run before proposing a change: `mvn -B verify` (backend) and `npm run build` (frontend).

## Accessibility Requirements

Target **WCAG 2.2 AA**. When touching UI:

- Keep every existing `aria-*`, `role`, `sr-only`/`legend`, `aria-busy` and focus-management code. **Do not remove or "simplify" it.**
- Keyboard operable everywhere with visible focus; trap and restore focus in `Modal`, `MiniCart`, GridBot panel.
- Labelled inputs via `Field`; announce errors/toasts with live regions.
- Meaningful `alt` text; contrast ≥ 4.5:1 in **both** themes; honour `prefers-reduced-motion`.
- Use semantic elements (`button` for actions, `a`/`Link` for navigation, headings in order).

## Coding Guidelines

**General:** follow existing patterns; small pure functions; no dead or commented-out code; no `console.log` in committed code; comments explain *why*.

**Java**
- Constructor injection only. `@Transactional` on services (`readOnly = true` for queries). Controllers stay thin.
- Records for DTOs; validate with `jakarta.validation`; throw domain exceptions (`ResourceNotFoundException`, `ConflictException`, `InvalidRequestException`) handled by `GlobalExceptionHandler`.
- `BigDecimal` for money. Use `Specification` for dynamic queries; paginate in the **database**.
- Names: `XxxController`, `XxxService`, `XxxRepository`, `XxxRequest/Response`, tests `XxxTest`.

**JavaScript / React**
- Function components + hooks; one folder per component with co-located CSS; `PascalCase` components, `useCamelCase` hooks.
- Money in **integer paise** via `lib/pricing.js`. Pure helpers live in `lib/` (no React, no I/O).
- Handle loading / error / empty states for each async view.
- Access `localStorage` only through `state/` stores or `hooks/useLocalStorage`.
- Navigate with `Link`/`useRouter().navigate`; never `window.location` assignments for in-app routing.
- Imports: do **not** import from `legacy_unused/`.

## Security Guidelines

- **No secrets in code, logs, tests or `VITE_*` variables.** Browser-exposed env vars are public. Never print or copy values from `.env` files.
- Never trust the client for prices, totals, payment status, role or user id.
- A `PAID` status must come from verified gateway confirmation / COD delivery / admin action. Do not add any new path that marks online payments paid.
- Validate every input; keep uploads restricted to allow-listed image types with server-generated names.
- Do not log tokens, passwords, card or UPI data. Mask what is stored (existing code stores only masked UPI id / card last-4).
- Keep CSRF disabled **only** while the API is Bearer-token/stateless; if cookies are introduced, re-enable and add SameSite/CSRF protection.
- New endpoints must be placed under the correct role rule in `SecurityConfig`; default is deny.
- Third-party AI: never send PII or secrets to Gemini; prefer server-side proxy.
- Treat dependency updates as security work: run `npm audit` / OWASP dependency-check.

## Development Workflow

1. **Understand:** read this file, `README.md`, and the code you will touch. Check `improvements.json` for related backlog items.
2. **Branch:** `feature/IMP-00X-short-name`, `fix/...`, `docs/...` (short-lived, from `main`).
3. **Implement** in small steps following the layering and conventions above.
4. **Test:** add/adjust tests; `mvn -B verify`; `npm run build`; manual smoke of the affected flow.
5. **Document:** update README configuration tables, OpenAPI, and this file when behaviour or contracts change.
6. **Commit:** Conventional Commits (`fix(payments): ...`).
7. **Pull request:** template sections (what/why, tests, migration notes, security/a11y impact); ≥ 1 approval (2 for payments, auth, stock, migrations); CI green.

**Run locally**
```bash
# DB
cd backend/gadget-store && docker compose up db -d
# API (needs DB_*, JWT_SECRET env vars; default port 8080)
mvn spring-boot:run
# SPA (root) — VITE_API_TARGET must point at the API port (Vite default fallback is 8081)
npm install && npm run dev
```

## Important Constraints

1. **Do not break the public API** — the SPA, Swagger spec and tests depend on current paths, field names and status codes.
2. **Do not change database contracts** — no editing applied migrations; no dropping/renaming columns without expand-migrate-contract; preserve constraints and `version` columns.
3. Stock changes must stay inside the single checkout/cancel transaction.
4. Java 25 / Spring Boot 3.5.x / React 19 are the baseline; do not downgrade or add heavy frameworks (Redux, React Router, Tailwind…) without an ADR.
5. The frontend router and stores are **custom by design** — extend them rather than introducing replacements ad hoc.
6. Same-origin deployment (or add explicit CORS) — no CORS exists today.
7. Uploads use local disk — a single instance only until storage is externalised.
8. Cashfree API version header is pinned to `2023-08-01`.
9. `.env` files are local only. If you encounter real credentials in the repository, **stop and report; do not reproduce them**.

## Non-Functional Requirements

| Area | Target |
|---|---|
| Availability | 99.9 % (API), graceful shutdown 20 s, health probes |
| Performance | API p95 reads ≤ 200 ms, writes ≤ 500 ms; LCP ≤ 2.5 s; JS gzip ≤ 250 KB |
| Scalability | Stateless API, ≥ 2 instances; pagination in DB; object-storage uploads |
| Security | OWASP ASVS L2 target; zero critical findings before launch |
| Accessibility | WCAG 2.2 AA |
| Observability | Structured JSON logs with `requestId`; metrics + alerts; frontend error reporting |
| Maintainability | Lint/format/test gates in CI; ADRs; OpenAPI = 100 % of endpoints |
| Compatibility | Evergreen browsers; mobile-first responsive; light/dark theme |
| Data | RPO ≤ 15 min, RTO ≤ 60 min (target) |

## Known Technical Debt

| ID | Item | Backlog |
|---|---|---|
| D1 | `POST /api/payments/order/{id}/pay` auto-approves CARD/UPI payments for the caller's own order (simulation left enabled); the CARD checkout path uses it | IMP-001 |
| D2 | Real-looking credentials in committed `.env` files; root `.gitignore` lacks `.env`; `GOOGLE_CLIENT_SECRET` in the frontend env; insecure JWT/admin fallbacks in `application.yml`; Swagger on by default | IMP-002 |
| D3 | Gemini key is `VITE_`-prefixed and used directly from the browser although a server-side `/gemini` proxy exists in `vite.config.js` | IMP-002 |
| D4 | Cashfree half-wired: `startCashfreePayment()` never called; `/payment/return` missing from `matchRoute`; no webhook; no unpaid-order expiry; `app.cashfree.*` undocumented | IMP-003 |
| D5 | Server order total = sum of line totals; GST/shipping are added only in the client (`lib/pricing.js`) → totals and gateway amount can disagree **[assumed]** | IMP-006 |
| D6 | Backend tests never executed per `TestReport.md`; H2 can't run PL/pgSQL `V2`; no frontend tests | IMP-004 |
| D7 | No CI/CD, lint, formatter, dependency or secret scanning; no frontend Dockerfile | IMP-005 |
| D8 | No rate limiting on auth, no security headers/CORS config, JWT in `localStorage`, no refresh/revocation, upload trusts client `Content-Type` | IMP-007 |
| D9 | Only `/actuator/health`; plain-text logs; verbose `console.log` in GridBot | IMP-008 |
| D10 | `PaymentService.search()` loads all payments and filters in memory; client fetches whole catalogue and N+1 category counts; local-disk uploads | IMP-009 |
| D11 | Accessibility not systematically verified (reduced-motion, focus management, alt text) | IMP-010 |
| D12 | Repo hygiene: `legacy_unused/`, duplicate image dirs, three `products.json` copies, stray `application.yaml`, outdated `docs/ARCHITECTURE.md`, README references missing `.env.example`, OpenAPI missing 4 endpoints | IMP-005 |
| D13 | Reviews are static client data (`data/reviews.js`); admin has no order/payment UI | roadmap |

## Future Improvements

Ordered backlog lives in `improvements.json` (IMP-001 … IMP-010). Roadmap summary:

- **Now:** remove payment bypass, rotate and purge secrets, proxy Gemini, finish Cashfree (+ webhook), add CI.
- **Next:** Testcontainers + frontend tests, server-authoritative pricing, auth/edge hardening, observability, DB pagination, object storage.
- **Later:** admin order/payment console, server-side reviews, refresh-token/cookie auth, TypeScript, i18n, notifications, recommendations.

---

## Instructions For AI Agents

### Before you write anything
1. Read the files you will change **and** their tests. Search for existing helpers before creating new ones.
2. Identify which invariant, contract or backlog item your change touches. If it affects payments, auth, stock or migrations, say so explicitly and keep the change minimal.
3. If a requirement is ambiguous, state your assumption in the PR/answer rather than guessing silently.

### DO
- **Follow the existing architecture** (controller → service → repository; DTO records; RFC 7807 errors; custom router/stores; `apiClient.api()`).
- **Preserve conventions**: naming, folder layout, BEM-like CSS, `gg:` localStorage keys, integer-paise money, `BigDecimal` on the server.
- **Write maintainable code**: small functions, clear names, intent-revealing comments, no dead code.
- **Generate tests** with every change (unit + integration/API where relevant); include failure and concurrency cases for stock/payment logic.
- **Update docs** (README config tables, OpenAPI, this file) when behaviour, config or contracts change.
- Add new schema changes as **new Flyway migrations**, backwards compatible, with constraints and indexes.
- Keep accessibility intact and improve it when you touch UI (labels, focus, contrast, motion).
- Use environment variables for configuration; document every new one.
- Mask sensitive data in logs and responses; log business events with the request id.
- Prefer the smallest change that solves the problem; call out follow-ups instead of bundling them.

### DO NOT
- **Break APIs**: don't rename/remove endpoints, fields, enums or change status codes/semantics in place; add, deprecate, then remove under a version.
- **Change database contracts**: don't edit applied migrations, drop constraints or the `version` columns, add FKs the design intentionally omits, or switch `ddl-auto` away from `none`.
- **Remove accessibility protections** (aria attributes, focus handling, sr-only content, reduced-motion rules, alt text).
- **Introduce insecure code**: no hard-coded secrets or defaults for secrets, no trusting client-supplied totals/status/user ids, no new unauthenticated endpoints, no logging of tokens/PII, no `dangerouslySetInnerHTML` with unsanitised data, no string-concatenated SQL.
- Add any code path that sets a CARD/UPI payment to `PAID` without gateway verification.
- Print, copy, commit or echo values from `.env` files or any credential you find.
- Import from `legacy_unused/` or add new direct `fetch('/api…')` calls in components.
- Add major dependencies, switch frameworks, or reformat unrelated files without an agreed reason.
- Edit `dist/`, `target/` or generated files by hand.
- Claim tests pass unless you ran them; say what you did and did not verify.

### Definition of done (checklist)
- [ ] Behaviour implemented following layering and conventions
- [ ] Tests added/updated and passing (`mvn -B verify`, frontend tests when present)
- [ ] `npm run build` succeeds
- [ ] No new secrets, lint errors, accessibility regressions or PII in logs
- [ ] API/DB contracts unchanged or changed compatibly (migration + OpenAPI updated)
- [ ] README / `system.settings` / this file updated if standards or behaviour changed
- [ ] Related `improvements.json` item referenced in the PR

### Quick reference

| Need | Where |
|---|---|
| Add an endpoint | controller + service + DTO records + `SecurityConfig` rule + OpenAPI + tests |
| Add a column | new `V{n}__*.sql`, entity field, DTO mapping, tests on real PostgreSQL |
| Add a page | `src/pages/X/`, register in `matchRoute` + `App.jsx` switch, add to `PROTECTED` if auth needed |
| Call the API from UI | add a function in `services/catalogApi.js` using `api()`; map via `adapters.js` |
| Change pricing | server-side first (IMP-006); keep `lib/pricing.js` consistent until migrated |
| Add config | `application.yml` (+ `-prod` without secret defaults), README table, `system.settings` |

# Architecture

## 1. Overview
```
Browser (React SPA, Vite :5173)
   │  /api/*  (Vite proxy in dev)          │ Cashfree JS SDK redirect
   ▼                                        ▼
Spring Boot REST API  ───────────────►  Cashfree PG (sandbox/prod)
   │  JWT filter → controllers → services → repositories
   ▼
PostgreSQL (Flyway-managed schema)
```
Gemini API is called from the browser through the `/gemini` dev proxy (GridBot).

## 2. Frontend
| Layer | Files | Responsibility |
|---|---|---|
| Routing | `router/Router.jsx`, `App.jsx` | Custom History-API router, route guard for protected pages, leave-page guard |
| Pages | `pages/*` | One folder per screen |
| State | `state/*` | `createPersistedStore` + `useSyncExternalStore` (auth, cart, wishlist, orders, address, toast) |
| Services | `services/apiClient.js`, `catalogApi.js`, `adapters.js` | HTTP + JWT, error mapping (`ServiceError`), backend DTO → UI model |
| Checkout | `CheckoutPage/*` | `useReducer` state machine: address → payment → review; draft saved to localStorage (never card data) |
| Payments | `lib/cashfree.js`, `PaymentReturnPage` | Start session, redirect, verify on return |
| Invoice | `lib/invoice.js` | Printable HTML invoice (Save as PDF) |

Key decisions: no UI/state library; server is source of truth for cart/orders; local order copy only for instant confirmation (refreshed with `upsertOrder` after payment).

## 3. Backend
| Package | Role |
|---|---|
| `controller` | REST endpoints (Auth, GoogleAuth, Product, Cart, Wishlist, Order, Payment, Cashfree, Admin*, Upload) |
| `service` | Business rules: `CheckoutService` (transactional order creation), `PaymentService` (payment state machine), `CashfreeService` (gateway), `CartService`, `AuthService`, `ProductCatalogService`, `OrderQueryService` |
| `model` | JPA entities: User, Product, Cart/CartLine, Wishlist, Order/OrderLine, Payment |
| `repository` | Spring Data JPA |
| `security`, `config` | JWT filter, `SecurityConfig` (roles), seeders, OpenAPI |
| `exception` | `GlobalExceptionHandler` → consistent JSON errors (400/401/404/409) |

### Security
Stateless JWT. `/api/admin/**` → `ADMIN`; `/api/cart|wishlist|orders|payments/**` → `SHOPPER`; products GET and `/api/auth/**` public.

### Concurrency / integrity
Checkout is one DB transaction; `@Version` on Product prevents overselling; order ownership checked on every payment call.

## 4. Data model (simplified)
```
users 1─1 carts 1─* cart_lines
users 1─* orders 1─* order_lines
orders 1─1 payments
users 1─* wishlist ─* products
```
Schema: `db/migration/V1__init_schema.sql`, `V2__item_names.sql`.

## 5. State machines
- **Order:** PLACED → SHIPPED → DELIVERED; PLACED/SHIPPED → CANCELLED (stock restored)
- **Payment:** PENDING → PAID → REFUNDED; PENDING → FAILED / CANCELLED; FAILED → PENDING. COD auto-PAID on DELIVERED; cancelled order refunds PAID / cancels PENDING.

## 6. Checkout & payment sequence
```
Shopper        React            API                 Cashfree
  │ Place order  │ POST /cart/checkout ─► order+payment(PENDING), stock−, cart cleared
  │              │ POST /payments/cashfree/session ─► POST /pg/orders ─► payment_session_id
  │ ◄── redirect to Cashfree hosted page (UPI/Card) ──────────────►│
  │ ◄───────────── return_url /payment/return?order_id=GG<id>T<ts> │
  │              │ POST /payments/cashfree/verify ─► GET /pg/orders/{id} (+/payments)
  │              │            status PAID + amount match ─► payment=PAID, txn ref saved
  │ ◄ /order/:id  (invoice available)
```
Failure paths: abandoned payment → stays PENDING, "Pay now" retries with a new Cashfree order id; amount mismatch or non-PAID → no change.

## 7. Configuration
`application.yml` (`app.jwt`, `app.admin`, `app.cashfree`), `.env` files, Flyway for schema, `SEED_PRODUCTS` toggle, profile `prod` via `application-prod.yml`.

## 8. Known gaps / future work
No webhook (payment confirmed on return only); stock held while payment pending (add expiry job); refunds not sent to Cashfree; no rate limiting.

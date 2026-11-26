# GadgetGrid – Gadget Store (Capstone 4)

Full-stack e-commerce app for gadgets (phones, laptops, watches, cameras, headsets).
**Frontend:** React 19 + Vite. **Backend:** Spring Boot 3.5 (Java), PostgreSQL, Flyway, JWT. **Payments:** Cashfree (UPI/Card) + Cash on Delivery.

## Features
- Browse, search, filter and sort products; product detail with gallery, specs, reviews, delivery estimate, recently viewed
- Register / login (email + password) and Google sign-in; JWT sessions; roles `SHOPPER` and `ADMIN`
- Cart (server-synced), wishlist, price/stock change detection at checkout
- 3-step checkout: Address → Payment (COD / UPI / Card) → Review
- Cashfree hosted payment, server-side verification, payment status tracking
- My Orders, order confirmation, printable/downloadable invoice
- Admin: product CRUD + image upload, order status updates, payment status updates
- GridBot: Gemini-powered shopping assistant
- Swagger UI for the API

## Project structure
```
Capstone 4/
├─ src/                    React app
│  ├─ components/          Reusable UI (Navbar, ProductCard, MiniCart, Modal, Toast, GridBot ...)
│  ├─ pages/               Home, Product, Cart, Checkout, Orders, OrderConfirmation, Wishlist, Auth, AdminProducts, PaymentReturn
│  ├─ state/               External stores (auth, cart, wishlist, orders, address, toast)
│  ├─ services/            apiClient, catalogApi, adapters, gridbot, productCache
│  ├─ hooks/  lib/  router/  styles/  data/
├─ backend/gadget-store/   Spring Boot API
│  └─ src/main/java/com/gadgetstore/{controller,service,model,dto,repository,config,security,exception,util,web}
│  └─ src/main/resources/{application.yml, db/migration, seed}
├─ vite.config.js          Dev proxy: /api -> backend, /gemini -> Gemini
└─ .env                    Frontend env
```

## Prerequisites
Node 18+, Java 17+, Maven 3.9+, PostgreSQL 14+.

## Setup
1. **Database:** `CREATE DATABASE gadgetstore;`
2. **Backend env** – `backend/gadget-store/.env`:
```
DB_URL=jdbc:postgresql://localhost:5432/gadgetstore
DB_USERNAME=postgres
DB_PASSWORD=postgres
JWT_SECRET=<long random string>
ADMIN_EMAIL=admin@gmail.com
ADMIN_PASSWORD=Admin@12345
GOOGLE_CLIENT_ID=...
CASHFREE_CLIENT_ID=<test app id>
CASHFREE_CLIENT_SECRET=<test secret>
CASHFREE_ENV=sandbox
```
3. **Run backend:** `cd backend/gadget-store && mvn spring-boot:run` (Flyway creates tables; products and the admin are seeded on first run).
4. **Frontend env** – root `.env`:
```
VITE_API_TARGET=http://127.0.0.1:8081
VITE_GOOGLE_CLIENT_ID=...
VITE_CASHFREE_MODE=sandbox
GEMINI_API_KEY=...
```
5. **Run frontend:** `npm install && npm run dev` → http://localhost:5173
6. Make sure the backend port (`PORT`) matches `VITE_API_TARGET`.

## URLs
| What | URL |
|---|---|
| App | http://localhost:5173 |
| Swagger UI | http://localhost:8081/swagger-ui.html |
| Health | http://localhost:8081/actuator/health |

Default admin: `admin@gmail.com` / `Admin@12345` (change in production).

## Payment flow (summary)
Place order → backend creates order + PENDING payment → `/api/payments/cashfree/session` → redirect to Cashfree → return to `/payment/return` → `/api/payments/cashfree/verify` → payment PAID → order page + invoice.

## Testing
Backend: `mvn test` (JUnit, H2). Manual and E2E cases: see `TESTCASES.md`.

## Security notes
Never commit `.env`. Rotate any keys that were shared. Card data never touches your servers (Cashfree hosted page). Payment is confirmed server-to-server, never trusted from the browser.

#

##
 To run the Frontend:
 npm run dev
 To run the Backend:
 .\run.ps1
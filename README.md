<p align="center">
  <img src="https://img.shields.io/badge/Angular_20-DD0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular 20" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/NSwag-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt="NSwag" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<h1 align="center">🛍️ SafiStore — Frontend</h1>

<p align="center">
  <strong>Angular e-commerce frontend with a storefront, checkout flow and admin panel</strong>
  <br />
  Angular 20 · Tailwind CSS · NSwag · Vercel
</p>

<p align="center">
  <a href="https://safistore.vercel.app" target="_blank">🌐 Live Demo</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/jodx19/SafiStore-Backend-API" target="_blank">📦 Backend API</a>
</p>

---

Angular 20 storefront and admin console for the SafiStore e-commerce API. The UI is a dark glassmorphism storefront built on a small token-based design system, with real server-backed catalog, cart, checkout, orders, reviews, wishlist, and admin workflows. No mock business data is shipped in the pages.

> Backend API repository: `SafiStore-Backend-API` (ASP.NET Core 8 + EF Core + SQL Server).

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Angular 20 standalone components, lazy-loaded routes |
| Language | TypeScript 5.x (strict templates) |
| State | RxJS `BehaviorSubject` services (`CartService`, `AuthService`, `AiAssistantService`, …) |
| Styling | Tailwind CSS + SCSS tokens in `src/styles/_tokens.scss` |
| HTTP | Typed `HttpClient` client in `src/app/api-client/api-client.ts` |
| Tests | Karma + Jasmine + Chrome Headless (161 specs) |
| Build | Angular CLI `@angular/build:application` |

`src/app/api-client/api-client.ts` is the source of truth for HTTP contracts and mirrors the DTOs in `SafiStore.Api/Application/DTOs`. The `nswag:generate` script is kept for future regeneration, but the checked-in client is maintained by hand.

---

## Architecture

```text
src/app/
├── api-client/api-client.ts        # Typed HTTP clients + DTOs for every backend controller
├── interceptors/
│   ├── auth.interceptor.ts         # Bearer attachment, single-flight refresh, 401 recovery
│   └── error.interceptor.ts        # Normalises ApiResponse envelope / ProblemDetails / auth errors
├── services/
│   ├── auth.service.ts             # Session state, login/register/logout, roles
│   ├── token-storage.service.ts    # Access/refresh token + user persistence
│   ├── product.ts                  # Product view-model, normaliser, cached catalog queries
│   ├── cart.ts                     # Server cart state, drawer state, estimateTotals()
│   ├── order.service.ts            # Order view-model + customer order calls
│   ├── wishlist.service.ts         # Server-backed wishlist with local read-through cache
│   ├── review.service.ts           # Verified-purchase reviews
│   ├── ai-assistant.service.ts     # Storefront assistant drawer state + chat calls
│   ├── notification.service.ts     # Toast notifications
│   ├── auth.guard.ts               # Requires an authenticated customer/admin
│   └── admin-guard.ts              # Requires Admin role, otherwise redirects to /products
├── components/
│   ├── ui/                         # Button, badge, card, input, modal, spinner
│   ├── product/                    # ProductCard + ProductGrid
│   ├── cart-drawer/                # Right-side slide-over cart
│   ├── ai-assistant/               # Floating assistant button + drawer panel
│   ├── breadcrumbs/
│   ├── wishlist/
│   ├── skeleton/                   # Skeleton loaders
│   └── notification/
├── core/components/
│   ├── navbar/                     # Sticky top bar, mobile menu, cart badge
│   └── footer/                     # Inline template footer
├── features/home/                  # Hero, metrics, featured products, how-it-works, CTA
├── pages/
│   ├── products/                   # Catalog: filters, sort, server pagination
│   ├── product-detail/             # Gallery, variants, stock, reviews, wishlist
│   ├── cart/                       # Server cart, coupon, totals
│   ├── checkout/                   # 3-step checkout
│   ├── order-success/              # Confirmation reading orderId/orderNumber/method
│   ├── order-history/              # Real orders + cancel
│   ├── track-order/                # Real status timeline from order timestamps
│   ├── profile/                    # Profile, password, address book
│   ├── search-results/
│   ├── forgot-password/ reset-password/
│   └── about/ not-found/
├── admin/
│   ├── admin-layout/               # Sidebar shell for all admin screens
│   ├── admin-dashboard/            # KPIs and recent orders from /admin/summary
│   ├── manage-products/            # CRUD with real categories, SKU, brand, compare price
│   ├── manage-orders/              # Server-paginated orders + lifecycle status updates
│   ├── manage-customers/           # Real user list, recent-order summary, delete account
│   ├── manage-admins/              # Admin list/create/remove with self-removal guard
│   ├── analytics/                  # Charts from /admin/summary revenue series
│   └── admin-settings/             # Read-only reference of server pricing/payment/lifecycle
└── styles.scss + styles/_tokens.scss
```

---

## Routes and role matrix

| Area | Routes | Access | Notes |
|---|---|---|---|
| Public | `/`, `/about`, `/products`, `/products/:id`, `/search`, `/auth/login`, `/auth/register`, `/forgot-password`, `/reset-password` | Anyone | Guests can browse and use the AI assistant |
| Customer | `/profile`, `/wishlist`, `/cart`, `/checkout`, `/order-success`, `/orders`, `/track` | `AuthGuard` (logged in) | `/order-success` requires auth too; checkout clears the server cart |
| Admin | `/admin/dashboard`, `/admin/products`, `/admin/orders`, `/admin/admins`, `/admin/customers`, `/admin/analytics`, `/admin/settings` | `AdminGuard` (Admin role) | Non-admins are notified and sent to `/products` |

Backend authorization mirrors this: carts, orders, addresses, wishlist, coupons, notifications, and reviews require a signed-in user; product mutations and all `/api/v1/admin/*` endpoints require the `Admin` role. Product browsing, product reviews/summaries, auth endpoints, and AI chat are public.

---

## Checkout & pricing flow

The backend is the source of truth for stock, prices, coupons, tax, shipping, and idempotency.

1. **Cart** (`/cart`) loads the signed-in user's server cart, validates coupons through `POST /coupons/validate`, and displays totals estimated with `CartService.estimateTotals()`. The estimate mirrors `PricingRules` on the server:
   - subtotal = sum of server cart lines
   - discount = coupon amount capped at subtotal
   - tax = 10% of `(subtotal − discount)`
   - shipping = `$10` standard / `$15` express, and `$0` for an empty cart
   - total = taxable amount + tax + shipping, rounded to 2 decimals
2. **Checkout — step 1 Shipping**: prefills saved profile/address data; validates name, email, phone, street, city, postal code, country. A default address (or the first saved one) can be applied, and the address can be saved to the address book after the order succeeds.
3. **Checkout — step 2 Delivery & Payment**: standard/express shipping and `cod` / `card_on_delivery`. No card details are collected online (no online gateway is connected).
4. **Checkout — step 3 Review**: shows totals, line items, address, and terms checkbox. The order is submitted with a stable `idempotencyKey` that is reused on retry after a failure, so the backend never creates duplicate orders. On success the cart is cleared and the app navigates to `/order-success?orderId=…&orderNumber=…&email=…&method=…`.

Order statuses follow the backend lifecycle `Pending → Processing → Shipped → Delivered` with `Cancelled` allowed from `Pending`/`Processing`. Admin order updates only offer valid next transitions; final statuses are disabled. Customers can cancel their own order while it is `Pending` or `Processing`.

---

## Storefront AI assistant

- Floating button in the shell opens the assistant drawer (`components/ai-assistant`). State, starter questions, language detection, source tags, and error fallback live in `services/ai-assistant.service.ts`.
- Requests go to `POST /api/v1/ai/chat` with `{ message, language }`. Arabic messages automatically switch the UI and reply language to Arabic; English remains the default.
- Every answer carries a visible **source tag**:
  - `ai` — LLM answer grounded in a server-built store snapshot
  - `database` — deterministic answer computed from the database snapshot
  - `guide` — curated store policy/policy-fallback answer
- The backend snapshot excludes PII and secrets. When the provider is not configured, returns 429, times out, or errors, the backend falls back transparently to the database/guide reply; the UI also shows a safe bilingual fallback if the request itself fails.
- The provider API key never reaches the browser. Admin-only diagnostics live at `GET /api/v1/ai/diagnostics`.

---

## Authentication, errors, and interceptors

```text
Login / Register → tokens returned at the top level (AuthResponse)
                 → TokenStorageService stores accessToken + refreshToken + user
                 → authInterceptor attaches Bearer <token> to API requests
                 → 401 → single-flight POST /auth/refresh
                         success → retry original request with new token
                         failure / missing refresh → clear session + go to /auth/login
```

- Public endpoints (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`) never receive a stale bearer token.
- `errorInterceptor` normalises `ApiResponse` envelopes (`{ success:false, error:{ code, message, errors } }`), ASP.NET `ProblemDetails`, and raw auth errors into one readable toast. A `401` is left to the refresh flow; `X-Silent-Error` suppresses toasts for background reloads; `403` shows an access-denied message without logging the user out.
- Guards: `AuthGuard` requires any authenticated user; `AdminGuard` requires the Admin role and redirects others to `/products` with a toast.

---

## Design system and UX

- Tokens live in `src/styles/_tokens.scss` and are imported by `src/styles.scss`: 8-point spacing rhythm, radii, typography scale, surfaces, and responsive breakpoints. Utility classes `.card-glass`, `.btn-primary`, `.btn-secondary`, `.field-input`, `.field-label`, `.skeleton-block`, `.ai-*`.
- Global styles previously in `src/styles.css` were consolidated into SCSS.
- Product cards use stable aspect ratios and image fallbacks (no `[object Object]` text); pages use skeleton loaders and honest empty states.
- Buttons that do not have a working backend action are disabled with explanatory tooltips (e.g. admin settings is read-only, footer social/legal/newsletter controls). No `href="#"` dead links remain.
- The cart drawer sits below the 70px navbar (`z-[95]`/`z-[96]`, navbar `z-[100]`).
- Angular template constraint in this codebase: avoid arrow functions inside templates; expose getters or component methods instead (e.g. `placeOrderDisabledReason`).

---

## Getting started

### Prerequisites

- Node.js 20.19+ (or 22.12+) and npm
- Running SafiStore backend API. Local development expects `http://localhost:5084/api/v1`.

```bash
npm install
npm start                 # ng serve → http://localhost:4200
```

### Environment files

| File | `apiUrl` |
|---|---|
| `src/environments/environment.ts` (dev) | `http://localhost:5084/api/v1` |
| `src/environments/environment.prod.ts` (prod) | `https://safis.runasp.net/api/v1` |

Keep the backend `Cors:AllowedOrigins` configured for your frontend origin (local dev includes `http://localhost:4200`; production includes `https://safistore.vercel.app`). Update both CORS and the environment file if you deploy under a different domain.

---

## Tests and verification

```bash
# Type check the app
npx tsc -p tsconfig.app.json --noEmit

# Unit tests (Karma + Jasmine, Chrome Headless)
# On Windows, point CHROME_BIN at your Chrome executable first:
#   PowerShell: $env:CHROME_BIN='C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:unit
# or: npx ng test --watch=false --browsers=ChromeHeadless

# Production build
npm run build:prod         # npx ng build --configuration production
```

Current coverage highlights:

- `services/cart.spec.ts` — server cart mapping, guest redirect, stock guards, drawer state, `estimateTotals` (empty cart, 10% tax, $10/$15 shipping, discount before tax, capped discount).
- `pages/checkout/checkout.spec.ts` — address prefill, step validation, shipping/coupon recalculation, terms gating, stable idempotency key on retry, order success redirect, save-address flow.
- `interceptors/auth.interceptor.spec.ts` — bearer attachment, public endpoint skip, refresh retry, concurrent 401 single-flight, failure session clear + redirect.
- `interceptors/error.interceptor.spec.ts` — `resolveErrorMessage` across envelope/ProblemDetails/auth/plain/HTML bodies and status fallbacks; silent header; 401/403 behavior.
- `services/ai-assistant.service.spec.ts` — open/close, language detection, source mapping, guide fallback, in-flight guard, reset.
- `services/admin-guard.spec.ts`, `services/product.spec.ts`, `services/review.service.spec.ts`, `pages/*`, `admin/*`, `components/breadcrumbs/*`.

The production build currently emits a non-fatal initial-bundle budget warning (the initial bundle is ~559 kB against the 500 kB warning threshold; the error threshold is 1 MB).

---

## Build and deployment

```bash
npm run build:prod
npx serve -s dist/ecommerce-project/browser
```

For Vercel/Netlify/Azure Static Web Apps configure an SPA fallback rewrite to `/index.html`. Output is emitted under `dist/ecommerce-project/browser`.

---

## Known limitations

- No online payment gateway: `cod` and `card_on_delivery` only.
- Password reset email delivery is not connected on the backend; the forgot-password endpoint stays enumeration-safe and no reset token is returned to the browser.
- Admin settings are a read-only reference of server-side pricing/payment/lifecycle configuration; store configuration is not editable from this UI.
- Admin customer order counts/spend are computed from the most recent 100-order admin sample, and the UI labels them as a recent sample.
- Bundle budget warning noted above; no SSR/prerender optimizations beyond Angular defaults.

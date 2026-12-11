# QueueSkip

QueueSkip is a movie catalogue and ticket-booking application built with React, Express, MongoDB, and Redis. The backend includes the public catalogue, identity, reviews, watchlists, venue administration, seat holds, orders, coupon offers, payments, tickets, and staff operations.

## Local setup

1. Install Node.js and Docker Desktop.
2. Copy `.env.example` to `backend/.env`. Replace the JWT secrets and seed password locally; do not commit the copied file.
3. Start MongoDB, Redis, and Mailpit:

   ```powershell
   docker compose up -d
   ```

4. Install packages and seed the local database:

   ```powershell
   npm install
   npm run seed --workspace=backend
   ```

   The seed script expects `SEED_USER_PASSWORD` from `backend/.env` and requires at least 12 characters.

5. In separate terminals, start the API, worker, and frontend:

   ```powershell
   npm run dev:backend
   npm run worker --workspace=backend
   npm run dev:frontend
   ```

6. Open the Vite URL (normally `http://localhost:5173`). The Vite development server proxies `/api` requests to the backend on port 3000. Mailpit is available at `http://localhost:8025`.

The seed creates an admin, managers, users, people, and sample movies. Use the seed password you supplied for each seeded account. Seed accounts are email-verified; newly registered accounts must use the verification link delivered to Mailpit before writing reviews or booking.

## Checks

```powershell
npm run typecheck
npm run build
npm run test
```

The repository currently has no automated test suites configured; `npm run test` is a no-op until tests are added.

## Runtime configuration

- `backend/.env` is local-only. Keep its placeholders/secrets out of source control.
- Google sign-in requires `GOOGLE_CLIENT_ID`.
- Payment webhooks require `PAYMENT_WEBHOOK_SECRET`. Sign requests with HMAC-SHA256 in the `x-payment-signature` header over the exact raw request body.
- The worker issues tickets from the MongoDB outbox and expires pending orders. Keep it running for automatic ticket delivery and expiry processing.
- The payment endpoint currently uses a fake provider for local end-to-end testing; it is not a real payment integration.

## Main API groups

- `/api/auth`, `/api/me`, `/api/admin/users`
- `/api/movies`, `/api/people`, `/api/reviews`, `/api/watchlist`
- `/api/admin/movies`, `/api/admin/people`, `/api/admin/reviews`
- `/api/admin/theatres`, `/api/admin/shows`, `/api/shows`
- `/api/holds`, `/api/orders`, `/api/offers`, `/api/admin/coupons`, `/api/admin/offers`
- `/api/admin/orders`, `/api/admin/stats`, `/api/admin/refunds`, `/api/webhooks/payments`

The React app includes registration/login, email verification and password reset, catalogue search/filtering, movie and person details, reviews, watchlists, showtimes, seat selection, checkout, tickets, profiles, and role-based staff tools.

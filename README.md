# Event Ticket Booking System

## Backend setup

The backend uses Express and MongoDB. Copy `backend/.env.example` to the
repository root as `.env`, replace the MongoDB URI placeholders with your
database values, and set `JWT_SECRET` to a random value of at least 32 bytes.
URL-encode special
characters in the MongoDB username or password (for example, `@` as `%40`).
Never commit `.env` or paste database credentials into source files. The server
refuses to start if the database URI is missing or the JWT secret is too short.
The Express application is created in `backend/src/app.js`;
`backend/src/server.js` connects to MongoDB and starts the listener.
Set `CORS_ORIGINS` to a comma-separated list of trusted frontend origins.
Authentication endpoints are limited to 10 requests per IP every 15 minutes.

Generate a JWT secret locally with:

```sh
openssl rand -base64 48
```

```sh
npm install --prefix backend
npm test
npm start
```

Backend source, tests, and dependencies are kept in `backend/`. Root npm
commands are shortcuts to the backend or frontend scripts.

## Frontend setup

The client is a React SPA built with Vite and Tailwind CSS. Install its
dependencies and start it in a second terminal:

```sh
npm install --prefix frontend
npm run frontend:dev
```

The frontend runs at `http://localhost:5173` and proxies `/api` requests to the
backend at `http://localhost:3000`. If the API is hosted elsewhere, set
`VITE_API_BASE_URL` in `frontend/.env` (see `frontend/.env.example`). Add the
frontend origin to `CORS_ORIGINS` when calling a separately hosted API.

Build it with `npm run frontend:build` and lint with `npm run frontend:lint`.

The event discovery page, registration/login, booking history, and cancellation
are available to clients. The single administrator also sees the event studio
for event creation, editing, publishing/cancellation, seat additions, and
deletion.

## Authentication API

### Register

`POST /api/auth/register`

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "a-password-with-at-least-8-characters",
  "termsAccepted": true,
  "privacyAccepted": true
}
```

Both legal consents are required. The server records the configured terms and
privacy document versions and acceptance timestamps; clients cannot choose the
recorded versions.

Returns `201` with this response structure and a one-hour JWT:

```json
{
  "success": true,
  "message": "User registered successfully.",
  "data": {
    "user": {
      "id": "user-id",
      "name": "Ada Lovelace",
      "email": "ada@example.com",
      "role": "user"
    },
    "token": "jwt"
  }
}
```

Email addresses are normalized to lowercase, passwords are hashed with bcrypt,
and new accounts receive the `user` role regardless of submitted role fields.
Duplicate email addresses return `409`; invalid input returns `400`.

The operator can also create a pending client account through the admin user
API. The client receives a short-lived, single-use setup link and must choose
their password and accept both legal documents before the account is activated.
The API never sends or returns a generated plaintext password.

### Log in

`POST /api/auth/login`

```json
{
  "email": "ada@example.com",
  "password": "a-password-with-at-least-8-characters"
}
```

Returns `200` with the same `success` / `message` / `data` response structure
and a one-hour JWT. Invalid credentials return `401`.

### Complete an administrator-created account

`POST /api/auth/account-setup` accepts the single-use token from the setup
email, `newPassword`, and both consent flags. Setup links expire after 24 hours;
expired links can be resent by an administrator.

Errors use a consistent shape:

```json
{
  "success": false,
  "message": "Invalid email or password.",
  "errors": []
}
```

Protected routes use `createRequireAuth` and `requirePermission` from
`backend/src/middleware/requireAuth.js`. The account role and session version
are read from MongoDB on each request; JWT role claims are not authoritative. Public
registration cannot assign administrator access.

## Single administrator

Create a regular account through the app first. An operator can then grant that
existing account administrator access from the backend terminal:

```sh
npm run admin:promote -- admin@example.com
```

The command requires the account email and an existing MongoDB connection in
`.env`. It grants that account event-management access and refuses to promote a
second administrator. Do not expose this command through a public API or accept
an administrator role during registration.

## Admin event management API

Endpoints under `/api/admin/events` require the single administrator account.
Public registration always creates a regular user; administrator access is
provisioned only by the operator-run command above.

### Create an event

`POST /api/events` (administrator access required)

Events are created as drafts. Publish or cancel them through the status
endpoint after creation. Start, end, and registration deadline values must be
ISO 8601 date-times with an explicit timezone.

```json
{
  "eventCode": "TECH-SUMMIT-2027",
  "title": "Technology Summit",
  "description": "A conference about technology.",
  "category": "technology",
  "startsAt": "2027-06-10T09:00:00Z",
  "endsAt": "2027-06-10T17:00:00Z",
  "registrationDeadline": "2027-06-09T23:59:00Z",
  "venue": {
    "name": "Central Hall",
    "address": "10 Main Street",
    "city": "London",
    "country": "United Kingdom"
  },
  "images": ["https://example.com/events/technology-summit.jpg"],
  "currency": "GBP",
  "capacity": 150,
  "ticketTypes": [
    { "name": "General", "price": 49.99, "capacity": 100 },
    { "name": "VIP", "price": 129.99, "capacity": 50 }
  ],
  "bookingLimits": {
    "minPerOrder": 1,
    "maxPerOrder": 5,
    "maxPerUser": 10
  },
  "ageRestriction": {
    "minAge": 18,
    "maxAge": 120
  }
}
```

Age restrictions are optional. Set `minAge` and/or `maxAge` to whole ages from
0 through 120; leave both `null` to allow all ages. Each attendee's declared age
is checked against the event's range before ticket inventory is changed.

Event codes are unique and normalized to uppercase. Event capacity must equal
the sum of ticket-type capacities. Prices are non-negative with at most two
decimal places. Ticket availability and aggregate availability are returned
with event details; `sold` is managed by booking activity and cannot be changed
through admin event updates.

Ticket prices use the event's ISO 4217 `currency` code (for example `INR`,
`USD`, `EUR`, `GBP`, or `AED`). The code is stored with booking price snapshots
and used consistently in event and booking responses. Price filtering and
price sorting require an explicit currency; the API does not convert amounts.
Legacy events and bookings without a currency continue to use USD display
semantics.

### Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/events` | List upcoming published events (public) |
| `GET` | `/api/events/search` | Search and filter upcoming published events (public) |
| `GET` | `/api/events/:eventId` | Retrieve a published event (public) |
| `POST` | `/api/events` | Create a draft event (admin only) |
| `PUT` | `/api/events/:eventId` | Update event details and ticket types (admin only) |
| `PATCH` | `/api/events/:eventId/status` | Publish, cancel, or complete an event (admin only) |
| `POST` | `/api/events/:eventId/add-seats` | Increase event capacity (admin only) |
| `DELETE` | `/api/events/:eventId` | Delete an event with no sold tickets (admin only) |

The admin-only `/api/admin/events` routes are retained for existing admin
clients. Public listings support `page`, `limit` (maximum 100), `search`,
`venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, `sortBy`, and
`sortOrder`. `sortBy` accepts `startsAt`, `createdAt`, `title`, `category`, or
`price`; `sortOrder` accepts `asc` or `desc`. Date filters use the same
timezone-explicit ISO format as event dates.

To add seats, send `{ "seats": 50 }` to the add-seats route. For events with
multiple ticket types, also provide `ticketTypeId`; for a single ticket type,
it is selected automatically. Added seats increase both that ticket type's
capacity and the event's total capacity.

Status transitions are `draft -> published|cancelled`,
`published -> cancelled|completed`. Publishing requires a future start time
and an open registration deadline; completion is allowed only after the event
ends. Cancelled and completed events are terminal. Ticket-type capacities
cannot be reduced below tickets sold, ticket types with sold tickets cannot be
removed, and events with sold tickets cannot be deleted. Event updates use
optimistic concurrency so a stale edit returns `409` instead of overwriting a
concurrent change.

## Client event and booking API

`GET /api/events` and `GET /api/events/search` return only upcoming, published
events. Search accepts `search`, `venue`, `category`, `startDate`, `endDate`,
`minPrice`, and `maxPrice`, along with the pagination and sorting parameters
listed above. Public event details are available at `GET /api/events/:eventId`.

### Book tickets

`POST /api/events/:eventId/book` requires a bearer token. For events with one
ticket type, send:

```json
{
  "tickets": 2,
  "attendees": [
    { "name": "Alex Lovelace", "age": 32 },
    { "name": "Sam Lovelace", "age": 29 }
  ]
}
```

For events with several ticket types, select the type explicitly:

```json
{
  "ticketTypeId": "ticket-type-id-from-the-event-response",
  "tickets": 2,
  "attendees": [
    { "name": "Alex Lovelace", "age": 32 },
    { "name": "Sam Lovelace", "age": 29 }
  ]
}
```

Every request must include exactly one attendee name and age per ticket.
The API rejects non-integer or unavailable quantities, bookings after the
registration deadline or event start, and requests that exceed the event's
per-order or per-user booking limits. Inventory updates and booking creation
run in a MongoDB transaction; configure MongoDB as a replica set (Atlas
clusters support this) for booking transactions.

### My bookings and cancellation

`GET /api/bookings/me` returns the authenticated user's bookings.
`POST /api/bookings/:bookingId/cancel` cancels that user's booking before the
event starts. Cancelling restores the tickets to the selected ticket type.
Only the booking owner can cancel, and a cancelled booking cannot be cancelled
again.

### Admin user and booking management

These endpoints require the single administrator account. User status changes
are soft suspensions/reactivations/removals that preserve booking history and
revoke existing sessions. The primary admin cannot change its own status or be
modified through client-account management.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/users?search=&page=&limit=` | List clients and account status (no credentials) |
| `POST` | `/api/admin/users` | Create a pending client and email a setup link |
| `POST` | `/api/admin/users/:userId/setup-email` | Resend the one-time setup link |
| `PATCH` | `/api/admin/users/:userId/status` | Activate or suspend a client |
| `DELETE` | `/api/admin/users/:userId` | Soft-remove a client while preserving history |
| `GET` | `/api/admin/bookings?status=&search=&page=&limit=` | List all bookings and attendee details |
| `POST` | `/api/admin/bookings/:bookingId/cancel` | Cancel a booking and restore inventory |

Important user and booking changes are recorded in the administrator audit log.
Administrator creation remains an operator-only terminal operation.

## Profiles, reviews, and notifications

Authenticated users can manage only their own profile. Email changes require a
single-use verification link and invalidate existing sessions; password
changes also require the current password and invalidate sessions. Profile
image upload signatures are short-lived and scoped to the user's Cloudinary
folder. Configure the Cloudinary and SMTP variables in `.env` to enable those
integrations. Password changes are limited to three successful lifetime
changes by default; `MAX_PASSWORD_RESETS` controls the configured limit.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/profile/me` | Read the current profile |
| `PATCH` | `/api/profile/me` | Update name and phone |
| `POST` | `/api/profile/me/email` | Request an email change |
| `POST` | `/api/profile/email/verify` | Verify a pending email change |
| `PATCH` | `/api/profile/me/password` | Change password |
| `POST` | `/api/profile/me/avatar/upload-signature` | Create a scoped image upload signature |
| `PUT` / `DELETE` | `/api/profile/me/avatar` | Set or remove the profile image |
| `PATCH` | `/api/profile/me/notification-preferences` | Update notification preferences |
| `POST` / `DELETE` | `/api/profile/me/deletion-request` | Request or cancel account deletion review |

Account deletion requests are recorded for support follow-up; they do not
automatically erase account or booking records.

Users with a confirmed booking may submit or edit one review per event after
the event ends. Public reviews include paginated ratings and aggregates.
The administrator can list and hide/restore reviews:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/events/:eventId/reviews` | List published reviews and rating summary |
| `GET` | `/api/events/:eventId/reviews/me` | Read the current user's review (authentication required) |
| `PUT` | `/api/events/:eventId/reviews/me` | Create or update an eligible review |
| `GET` | `/api/admin/reviews?status=published` | List reviews for moderation |
| `PATCH` | `/api/admin/reviews/:reviewId/moderation` | Hide or restore a review |

`GET /api/notifications/me` lists the authenticated user's in-app notifications.
Use `PATCH /api/notifications/:notificationId/read` to mark one notification
read and `PATCH /api/notifications/me/read-all` to mark all visible
notifications read. Use `DELETE /api/notifications/:notificationId` or
`DELETE /api/notifications/me` to remove one or all of your own notifications;
administrators can delete only their own notifications as well. Booking and event-change notifications are created by the
backend; upcoming reminders can be scheduled with
`npm run notifications:send-reminders`. Repeated reminder runs are deduplicated.

The Privacy Policy, Terms and Conditions, Cancellation and Refund Policy, and
Contact and Support pages are draft placeholders in the frontend. Replace and
review the copy for the operating business and jurisdiction before launch.
Payment gateway integration is intentionally out of scope.

## My AI Usage

GitHub Copilot in VS Code was used to inspect the assessment requirements, shape
the initial backend structure, and work through auth tests one behavior at a
time. The test runner was used to check each implementation change; this
test-first workflow helped expose both missing endpoints and malformed-request
handling before moving on.

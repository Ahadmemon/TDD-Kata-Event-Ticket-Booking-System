# Event Ticket Booking System

## Backend setup

The backend uses Express and MongoDB. Copy `.env.example` to `.env`, replace the
MongoDB URI placeholders with your persistent database's values, and set
`JWT_SECRET` to a random value of at least 32 bytes. URL-encode special
characters in the MongoDB username or password (for example, `@` as `%40`).
Never commit `.env` or paste database credentials into source files. The server
refuses to start if the database URI is missing or the JWT secret is too short.
The Express application is created in `src/app.js`; `src/server.js` connects to
MongoDB and starts the listener.
Set `CORS_ORIGINS` to a comma-separated list of trusted frontend origins.
Authentication endpoints are limited to 10 requests per IP every 15 minutes.

Generate a JWT secret locally with:

```sh
openssl rand -base64 48
```

```sh
npm install
npm test
npm start
```

## Frontend setup

The client is a React SPA built with Vite and Tailwind CSS. Install its
dependencies and start it in a second terminal:

```sh
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and proxies `/api` requests to the
backend at `http://localhost:3000`. If the API is hosted elsewhere, set
`VITE_API_BASE_URL` in `frontend/.env` (see `frontend/.env.example`). Add the
frontend origin to `CORS_ORIGINS` when calling a separately hosted API.

Alternatively, run the frontend from the repository root with
`npm run frontend:dev`. Build it with `npm run frontend:build`; run the
frontend linter from `frontend/` with `npm run lint`.

The event discovery page, registration/login, booking history, and cancellation
are available to clients. Admin accounts also see the event studio for event
creation, editing, publishing/cancellation, seat additions, and deletion. The
first admin account is provisioned out-of-band with the documented
`npm run admin:promote -- email@example.com` command.

## Authentication API

### Register

`POST /api/auth/register`

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "a-password-with-at-least-8-characters"
}
```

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

Errors use a consistent shape:

```json
{
  "success": false,
  "message": "Invalid email or password.",
  "errors": []
}
```

Protected routes can use `createRequireAuth` from `src/middleware/requireAuth.js`
and apply `requireRole("admin")` after authentication for admin-only operations.
Admin role assignment is not exposed through public registration.

## Admin event management API

Every endpoint under `/api/admin/events` requires a bearer JWT for an account
with the `admin` role. Public registration always creates a regular user. To
promote an existing account, set the database and JWT environment variables in
`.env`, register that account, then run:

```sh
npm run admin:promote -- admin@example.com
```

This command updates only the matching account's role; there is no public
admin-promotion endpoint. Log in again after promotion to receive a token with
the admin role.

### Create an event

`POST /api/events` (admin only)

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
  "capacity": 150,
  "ticketTypes": [
    { "name": "General", "price": 49.99, "capacity": 100 },
    { "name": "VIP", "price": 129.99, "capacity": 50 }
  ],
  "bookingLimits": {
    "minPerOrder": 1,
    "maxPerOrder": 5,
    "maxPerUser": 10
  }
}
```

Event codes are unique and normalized to uppercase. Event capacity must equal
the sum of ticket-type capacities. Prices are non-negative with at most two
decimal places. Ticket availability and aggregate availability are returned
with event details; `sold` is managed by booking activity and cannot be changed
through admin event updates.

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
{ "tickets": 2 }
```

For events with several ticket types, select the type explicitly:

```json
{
  "ticketTypeId": "ticket-type-id-from-the-event-response",
  "tickets": 2
}
```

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

## My AI Usage

GitHub Copilot in VS Code was used to inspect the assessment requirements, shape
the initial backend structure, and work through auth tests one behavior at a
time. The test runner was used to check each implementation change; this
test-first workflow helped expose both missing endpoints and malformed-request
handling before moving on.

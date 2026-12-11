# Event Ticket Booking System

## Backend setup

The backend uses Express and MongoDB. Configure a persistent MongoDB instance and
copy `.env.example` to `.env`, then set `MONGO_URI` and replace `JWT_SECRET` with
a long, random value. The server refuses to start if either setting is missing.

```sh
npm install
npm test
npm start
```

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

Returns `201` with the public user profile and a one-hour JWT. Email addresses
are normalized to lowercase, passwords are hashed with bcrypt, and new accounts
receive the `user` role. Duplicate email addresses return `409`; invalid input
returns `400`.

### Log in

`POST /api/auth/login`

```json
{
  "email": "ada@example.com",
  "password": "a-password-with-at-least-8-characters"
}
```

Returns `200` with the public user profile and a one-hour JWT. Invalid
credentials return `401`.

Protected routes can use `createRequireAuth` from `src/middleware/requireAuth.js`
and apply `requireRole("admin")` after authentication for admin-only operations.
Admin role assignment is not exposed through public registration.

## My AI Usage

GitHub Copilot in VS Code was used to inspect the assessment requirements, shape
the initial backend structure, and work through auth tests one behavior at a
time. The test runner was used to check each implementation change; this
test-first workflow helped expose both missing endpoints and malformed-request
handling before moving on.

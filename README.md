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

## My AI Usage

GitHub Copilot in VS Code was used to inspect the assessment requirements, shape
the initial backend structure, and work through auth tests one behavior at a
time. The test runner was used to check each implementation change; this
test-first workflow helped expose both missing endpoints and malformed-request
handling before moving on.

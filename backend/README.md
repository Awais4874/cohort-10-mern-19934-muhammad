# NotesMesh Backend

## Requirements

- Node.js 22 or newer
- MongoDB running locally or a MongoDB connection string

## Setup

1. Run `npm install` from this directory.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` and two different random JWT secrets (each at least 32 characters).
4. Run `npm run dev`.

## Commands

- `npm run dev`: start the development server.
- `npm run typecheck`: check TypeScript types.
- `npm run build`: compile TypeScript into `dist`.
- `npm test`: run unit and API integration tests.
- `npm run test:coverage`: run tests with Node's built-in coverage report.

## API

All routes use the `/api/v1` prefix.

### Authentication

- `POST /auth/register` — body: `{ "name", "email", "password" }`.
- `POST /auth/login` — body: `{ "email", "password" }`.
- `POST /auth/refresh` — rotates the refresh token stored in an HttpOnly cookie.
- `POST /auth/logout` — revokes the current refresh session.
- `POST /auth/logout-all` — requires a Bearer access token; revokes all sessions for the user.
- `GET /auth/me` — requires a Bearer access token.

Access tokens are short-lived and returned in the JSON response. Refresh tokens are sent only in an HttpOnly, SameSite=Strict cookie. Store access tokens in memory in the client; do not put tokens in localStorage. The frontend must send requests with credentials enabled when it needs the refresh cookie.

Passwords are hashed with Node.js scrypt. Refresh-token hashes are stored in MongoDB, never raw refresh tokens.

### Notes

Every note route requires `Authorization: Bearer <access-token>`.

- `GET /notes?q=term&tag=work&page=1&limit=10` — list/search notes, filter by tag, and paginate.
- `POST /notes` — create a note with `{ "title", "content", "tags": [] }`.
- `GET /notes/:id` — retrieve one of the signed-in user's notes.
- `PATCH /notes/:id` — update supplied title, content, or tags.
- `DELETE /notes/:id` — delete a note.

Notes are deliberately plain text in this API: HTML markup is rejected to reduce XSS risk. The React client must render note content as ordinary text and must not use `dangerouslySetInnerHTML`. Ownership is enforced in database queries, so a user cannot read or modify another user's notes.

## Response shape

Successful responses use `{ "success": true, "data": ... }`; errors use `{ "success": false, "message": "..." }`.

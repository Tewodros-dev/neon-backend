# Daymark Task Desk

A private task manager built with React, Express, PostgreSQL on Neon, Cloudinary image uploads, and JWT authentication.

## Requirements

- Node.js 18 or newer
- A Neon PostgreSQL database
- A Cloudinary account

## Configure the database

1. Create a Neon project and copy its connection string.
2. Open the Neon SQL Editor and run [`migrations/001_initial_schema.sql`](migrations/001_initial_schema.sql). It creates the `users`, `tasks`, and `media_files` tables and their indexes and constraints.

## Configure environment variables

Copy `.env.example` to `.env` in the repository root and fill in the values:

```env
DATABASE_URL=your-Neon-connection-string
PORT=3000
JWT_SECRET=a-long-random-secret
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
FRONTEND_ORIGIN=http://localhost:5173
```

Keep `.env` private; it is excluded from Git. Set `FRONTEND_ORIGIN` to the deployed frontend origin when deploying.

## Install and run

In the repository root, install the backend packages and start the API:

```powershell
npm.cmd install
npm.cmd run dev
```

In a second terminal, install the frontend packages and start Vite:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the Vite URL shown in the frontend terminal, normally `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:3000`. To use another API host, set `VITE_API_URL` in the frontend environment (for example, `https://api.example.com/api`).

For production, build the frontend with `npm.cmd run build` from `frontend/`, then serve its `dist/` directory from your frontend host and configure `FRONTEND_ORIGIN` on the API.

## API

- `POST /api/auth/register` and `POST /api/auth/login` return a JWT and user profile.
- All `/api/tasks` routes require `Authorization: Bearer <token>`.
- `GET /api/tasks` lists only the authenticated user's tasks.
- `POST /api/tasks` accepts multipart form fields `name`, `description`, `scheduled_at`, and required `image`; it returns `201 Created`.
- `PUT /api/tasks/:id` accepts the same task fields and an optional replacement `image`.
- `PATCH /api/tasks/:id/status` accepts JSON `{ "status": "pending" | "completed" }`.
- `DELETE /api/tasks/:id` deletes the task and its Cloudinary image.

Task images must be image files no larger than 10 MB. Passwords are hashed with bcrypt; image URLs and Cloudinary metadata are stored in the related `media_files` row.
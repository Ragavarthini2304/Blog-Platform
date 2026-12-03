# BlogSpace: Blog Platform with Comments

A full-stack blogging platform with a public site and an author dashboard.

## Features
- Registration, login and logout
- Home page with search, category filters, cover images and pagination
- Article page with comments and social sharing
- Dashboard with counts of blogs, comments and drafts
- Default sample blogs visible (view-only) on every account's dashboard
- Add, edit, delete, publish and unpublish blogs, with a rich text editor and image upload
- Comment approval by the blog's author
- Newsletter sign-up (stores addresses; does not send email)
- "Generate with AI": a starter outline by default, AI writing if you add an API key
- Five colour themes and a responsive layout

## Tech stack
Frontend: HTML, CSS, JavaScript. Backend: Node.js REST API. Database: SQLite. No packages to install.

## Run it
Requires Node.js 22.13 or newer.

    npm run seed     # optional: sample blogs are also added on first start (demo password is printed once)
    npm start        # open http://localhost:3000
    npm test

## AI writing (optional)
Copy `.env.example` to `.env`, set `AI_API_KEY` to an Anthropic API key, then run
`node --env-file=.env server/index.js`. Never upload `.env` to GitHub.

## API
| Method | Route | Access |
|---|---|---|
| POST | /api/auth/register, /login, /logout | Public |
| GET | /api/auth/me | Public |
| GET | /api/posts, /api/posts/:id | Public (drafts: author) |
| POST | /api/posts | Logged in |
| PUT, DELETE | /api/posts/:id | Author |
| PATCH | /api/posts/:id/publish | Author |
| GET, POST | /api/posts/:id/comments | Public |
| PATCH | /api/comments/:id | Blog author |
| DELETE | /api/comments/:id | Blog author or comment writer |
| GET | /api/admin/dashboard, /posts, /comments | Logged in (own data) |
| POST | /api/subscribe | Public |
| POST | /api/ai/generate | Logged in |

## Data
The database and uploaded images are stored in `data/`.

## Deploy on Render
Create a Web Service from the GitHub repository.

| Setting | Value |
|---|---|
| Language | Node |
| Build command | `npm install` |
| Start command | `npm start` |
| Environment | `SEED_DEMO=true`, `DEMO_PASSWORD=<your own password>` |

On the free plan, local files are erased when the service restarts, redeploys or sleeps. Sample blogs are
recreated, but new accounts, blogs, comments and uploads are lost. To keep them, use a paid service with a
persistent disk mounted at `/var/data` and set `DB_FILE=/var/data/blogspace.db`.

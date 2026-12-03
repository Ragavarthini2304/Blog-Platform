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


BLOG PLATFORM WITH COMMENTS

🌐Live demo: https://blog-platform-l7pa.onrender.com

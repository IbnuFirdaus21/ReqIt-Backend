# Backend - MBG Web Application

This backend service powers the API layer for the MBG web application. It handles authentication, menu management, requests, ratings, feedback, allergy summaries, and chatbot responses.

## What this backend provides

- Express.js REST API server
- Supabase (Postgres) database integration
- User registration and login with JWT authentication
- Menu CRUD endpoints for daily menu management
- Request submission and summary endpoints
- Rating and feedback endpoints
- Allergy processing and summary routes
- Chatbot integration with OpenRouter AI

## Main technology stack

- Node.js
- Express.js
- Supabase (Postgres) via `pg`
- bcryptjs for password hashing
- jsonwebtoken for authentication
- multer for file uploads
- dotenv for environment variables
- cors for cross-origin requests

## Project structure

- index.js: main server entry point and API routes
- normalization/: menu and allergy normalization pipeline logic
- vercel.json: Vercel region (close to the Supabase database)
- data/: sample datasets used by the normalization pipeline

## Prerequisites

- Node.js 18 or newer
- npm
- A Supabase project
- An OpenRouter API key if you want chatbot responses to work

## Setup

1. Change into the backend folder:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run every file in `migrations/` in order in the Supabase SQL Editor (only for a new, empty project).
4. Create a .env file (see `.env.example`) with the required values:
   ```bash
   DATABASE_URL=your-supabase-session-pooler-url
   JWT_SECRET=your-secret-key
   OPENROUTER_API_KEY=your-openrouter-key
   ```
5. Start the server:
   ```bash
   npm start
   ```

The backend will run on http://localhost:8800.

## Deploying to Vercel

Set these in the Vercel project (Settings > Environment Variables), then redeploy:

- `DATABASE_URL`, `JWT_SECRET`, `OPENROUTER_API_KEY`, `OPENROUTER_API_KEYCLASSIFICATION`, `GEMINI_API_KEY`
- `FRONTEND_URL`: the website address, used for CORS and for links in emails
- `MAIL_USER`, `MAIL_PASS`: Gmail account and App Password that send password reset emails

Without `MAIL_USER` and `MAIL_PASS`, password reset is off on Vercel. Locally, the reset link is printed in the terminal instead.

## Main API endpoints

### Authentication

- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/forgot-password
- POST /api/auth/reset-password

### Menus

- GET /api/menus
- GET /api/menus/today
- POST /api/menus

### Requests

- GET /api/requests
- POST /api/requests
- GET /api/requests/summary

### Ratings and feedback

- GET /api/ratings
- POST /api/ratings
- GET /api/feedbacks
- POST /api/feedbacks

### Allergies and chatbot

- GET /api/allergies/summary
- POST /api/chatbot

## Notes

- Tables: students, users, user_allergies, menus, requests, ratings, feedbacks, normalization_traces. See `migrations/`.
- Students can only register with a NIS that exists in the `students` table.
- Uploaded menu images are stored in the database (`menus.image_data`) and served from `/uploads/<file>`.
- The normalization pipeline is used to clean and validate menu inputs and allergy details.
- Allergies outside the standard categories are saved as `LAINNYA`. The student's original text is always kept in `users.allergy_note`.
- Run `npm test` to check menu and allergy matching.

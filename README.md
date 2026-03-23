# AI Instructional Design Automation Platform

A full-stack web application for AI-powered instructional design workflow automation. Supports content ingestion, AI analysis, project parameters, content outline, IDD generation, storyboarding, and visual mockup preparation.

## Tech Stack

- **Frontend**: React 18 + Vite + Tailwind CSS
- **Backend**: Node.js + Express
- **Database**: MySQL
- **ORM**: Prisma
- **Auth**: JWT (access + refresh tokens)
- **File parsing**: PDF, DOCX, TXT, PPT/PPTX
- **AI**: Custom self-hosted API (configurable via env)
- **Export**: DOCX (IDD, Storyboard)

## Project Structure

```
ID Application/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma      # Prisma schema
│   │   ├── seed.js            # Seed roles & users
│   │   └── migrations/        # SQL migrations
│   ├── src/
│   │   ├── config/            # Environment config
│   │   ├── controllers/       # Route controllers
│   │   ├── middleware/        # Auth, audit
│   │   ├── routes/           # API routes
│   │   ├── services/         # AI, auth, export, file parsing
│   │   ├── lib/              # Prisma client
│   │   ├── utils/            # Logger
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/              # API client
│   │   ├── components/       # Layout, etc.
│   │   ├── context/          # Auth context
│   │   ├── pages/            # Dashboard, stages, admin
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
├── .env.example
└── README.md
```

## Database Schema

See `backend/prisma/schema.prisma` for the full Prisma schema. Raw SQL is in `backend/prisma/migrations/0_init/migration.sql`.

**Main tables**: users, roles, organizations, projects, uploaded_files, extracted_contents, content_briefs, project_parameters, modules, topics, idd_documents, storyboard_screens, storyboard_comments, branding_profiles, visual_mockup_specs, exports, ai_generations, version_history, audit_logs.

## API Routes

### Auth
- `POST /api/auth/login` - Login
- `POST /api/auth/register` - Register
- `POST /api/auth/refresh` - Refresh token
- `GET /api/auth/me` - Current user

### Projects
- `GET /api/projects` - List projects
- `POST /api/projects` - Create project
- `GET /api/projects/:id` - Get project
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Upload & Content
- `POST /api/projects/:id/upload` - Upload files
- `GET /api/projects/:id/files` - List files
- `POST /api/projects/:id/analyze-content` - AI content analysis
- `GET /api/projects/:id/content-brief` - Get content brief
- `PUT /api/projects/:id/content-brief` - Update content brief

### Stage 1 - Parameters
- `GET /api/projects/:id/parameters` - Get parameters
- `POST /api/projects/:id/parameters` - Create parameters
- `PUT /api/projects/:id/parameters` - Update parameters
- `POST /api/projects/:id/parameters/ai-suggest/:section` - AI suggest
- `GET /api/projects/:id/parameters/summary` - Parameters summary

### Stage 2 - Outline & IDD
- `POST /api/projects/:id/generate-outline` - Generate outline
- `GET /api/projects/:id/outline` - Get outline
- `POST /api/projects/:id/generate-idd` - Generate IDD
- `GET /api/projects/:id/idd` - Get IDD
- `PUT /api/projects/:id/idd` - Update IDD

### Stage 3 - Storyboard
- `POST /api/projects/:id/generate-storyboard` - Generate storyboard
- `GET /api/projects/:id/storyboard` - Get storyboard
- `GET /api/storyboard/screens/:screenId` - Get screen
- `PUT /api/storyboard/screens/:screenId` - Update screen
- `POST /api/storyboard/screens/:screenId/comments` - Add comment
- `GET /api/storyboard/screens/:screenId/comments` - Get comments

### Stage 4 - Branding & Mockups
- `GET /api/projects/:id/branding` - Get branding
- `PUT /api/projects/:id/branding` - Update branding
- `POST /api/projects/:id/generate-mockup-specs` - Generate mockup specs
- `GET /api/projects/:id/mockup-specs` - Get mockup specs

### Exports
- `POST /api/projects/:id/export/idd-docx` - Export IDD to DOCX
- `POST /api/projects/:id/export/storyboard-docx` - Export storyboard to DOCX
- `GET /api/projects/:id/exports` - List exports
- `GET /api/projects/:id/exports/download/:exportId` - Download export

### Admin
- `GET /api/admin/users` - List users (admin only)
- `GET /api/admin/roles` - List roles
- `GET /api/admin/organizations` - List organizations
- `GET /api/admin/audit-logs` - Audit logs

## Setup

### 1. Environment

Copy `.env.example` to `.env` and fill in:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/id_platform"
JWT_ACCESS_SECRET=your-access-secret-min-32-chars
JWT_REFRESH_SECRET=your-refresh-secret-min-32-chars
AI_API_URL=https://your-ai-api.example.com/v1/chat/completions
AI_API_KEY=your-ai-api-key
UPLOAD_DIR=./uploads
EXPORT_DIR=./exports
CLIENT_URL=http://localhost:5173
```

**Required**: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.  
**For AI features**: `AI_API_URL`, `AI_API_KEY` (your self-hosted AI endpoint).

### 2. Database

Create MySQL database:

```sql
CREATE DATABASE id_platform;
```

Run migrations:

```bash
cd backend
npx prisma migrate dev
npx prisma db seed
```

Or use raw SQL from `backend/prisma/migrations/0_init/migration.sql` if you prefer.

### 3. Install & Run

```bash
# Root
npm install

# Backend
cd backend && npm install

# Frontend
cd frontend && npm install
```

**Development** (run both):

```bash
# From root
npm run dev
```

Or separately:

```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm run dev
```

- Backend: http://localhost:5000
- Frontend: http://localhost:5173

### 4. Seed Users

After `npx prisma db seed`:

- **Admin**: admin@example.com / Admin123!
- **Designer**: designer@example.com / Designer123!

## AI Integration

The platform uses a **custom AI API** (not OpenAI/Claude). Configure via:

- `AI_API_URL` - Your API endpoint (e.g. OpenAI-compatible `/v1/chat/completions`)
- `AI_API_KEY` - Your API key

The backend sends requests with `Authorization: Bearer <AI_API_KEY>` and expects a response with `choices[0].message.content` or similar. See `backend/src/services/aiService.js` for the request format and fallbacks.

## File Parsing

Supported formats: `.txt`, `.docx`, `.pdf`, `.pptx`, `.ppt`.  
Parsing uses: `mammoth` (DOCX), `pdf-parse` (PDF), `xlsx` (PPTX - best effort).  
PPT parsing has limited support; consider manual input for complex slides.

## Security

- JWT auth with refresh tokens
- bcrypt password hashing
- Helmet, CORS, rate limiting
- File type/size validation
- Audit logging for major actions
- Role-based access (admin, instructional_designer, reviewer)

## Notes

- **PPT/PPTX**: Parsing is best-effort; complex slides may need manual content.
- **PDF export**: Placeholder; DOCX export is implemented.
- **Visual mockups**: Structure and storage in place; image generation is a future integration point.
- **Forgot password**: Placeholder; implement as needed.

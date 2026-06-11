from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from services.db import init_db
from routers import profile, resume, jobs, bullets, cover_letter, documents

app = FastAPI(title="Job Tailor API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profile.router, prefix="/api/profile", tags=["profile"])
app.include_router(resume.router, prefix="/api/resume", tags=["resume"])
app.include_router(jobs.router, prefix="/api/jobs", tags=["jobs"])
app.include_router(bullets.router, prefix="/api/bullets", tags=["bullets"])
app.include_router(cover_letter.router, prefix="/api/cover-letter", tags=["cover_letter"])
app.include_router(documents.router, prefix="/api/documents", tags=["documents"])


@app.on_event("startup")
def startup():
    init_db()


@app.get("/health")
def health():
    return {"status": "ok"}

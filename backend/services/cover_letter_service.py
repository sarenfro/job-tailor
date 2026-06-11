"""
Cover letter service.

generate_cover_letter()  — LLM call, stores body paragraphs joined by \\n\\n as draft_text.
The draft_text is the editable canonical content; the PDF export in document_service.py
fills it into the DOCX template (or falls back to reportlab when no template is stored).

Template management: upload once, stored as documents.type = 'cover_letter_template'.
"""

import json
import re
from datetime import date
from pathlib import Path

from sqlalchemy.orm import Session
from sqlalchemy import desc

from llm.client import generate
from models.cover_letter import CoverLetter
from models.document import Document
from models.job import Job
from models.resume import BaseResumeBullet
from services.bullet_service import get_latest_by_base

LOCAL_USER_ID   = 1
TEMPLATE_TYPE   = "cover_letter_template"
UPLOADS_DIR     = Path(__file__).parent.parent / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

# ── LLM system prompt ─────────────────────────────────────────────────────────
# Generates ONLY the body paragraphs (header, salutation, sign-off come from template).
_BODY_SYSTEM = """\
You are a cover letter writer. Generate the body paragraphs for a formal cover letter.

The template already contains the applicant's contact header, date, company name, salutation ("Dear Hiring Manager,"),
and sign-off. You write ONLY the body.

Generate EXACTLY 6 body paragraphs in this order:
1. Opening hook: specific connection between the applicant's background and this company/role.
2. Prior experience evidence: concrete achievements from the provided bullets.
3. Key differentiator: the single most compelling relevant accomplishment, made specific.
4. MBA program angle: how current coursework, specialization, or projects apply directly.
5. Role-specific pull: what specifically draws the applicant to this role and this company.
6. Brief genuine close: direct and warm. No "I look forward to hearing from you" boilerplate.

Style:
- Conversational professional: sounds like a real person writing, not a template.
- Specific to this role and company, not generic.
- Warm but not excessive.
- References concrete examples from the provided bullets.
- No buzzwords: never "leverage", "synergy", "I am passionate about", "results-driven", "dynamic", "impactful".
- NEVER use em dashes.
- NEVER fabricate experience, achievements, or claims not in the provided bullets.

Return JSON: {"paragraphs": ["<paragraph 1>", "<paragraph 2>", ..., "<paragraph 6>"]}
Each element is one complete paragraph. No leading/trailing whitespace. No newlines within a paragraph.\
"""

# Fallback system prompt when no template is on file (plain-text output).
_PLAIN_SYSTEM = """\
You are a cover letter writer. Write a complete, personalized cover letter.

Style:
- Conversational professional: sounds like a real person, not a template.
- Specific to this role and company.
- Warm but not over the top.
- References concrete examples from the provided bullets.
- No buzzwords: never "leverage", "synergy", "I am passionate about", "results-driven".
- NEVER use em dashes.
- NEVER fabricate experience, achievements, or claims not in the provided bullets.
- 3-4 focused paragraphs: hook, evidence, specific value, brief close.
- Plain text only, no markdown, no headers.\
"""


# ── Template management ───────────────────────────────────────────────────────

def save_template(db: Session, file_bytes: bytes, filename: str) -> Document:
    ext = Path(filename).suffix.lower()
    if ext not in (".docx", ".doc"):
        raise ValueError("Cover letter template must be a Word document (.docx).")

    dest = UPLOADS_DIR / f"cover_letter_template{ext}"
    dest.write_bytes(file_bytes)

    db.query(Document).filter(
        Document.user_id == LOCAL_USER_ID,
        Document.type == TEMPLATE_TYPE,
    ).delete()
    db.commit()

    doc = Document(user_id=LOCAL_USER_ID, job_id=None, type=TEMPLATE_TYPE, file_path=str(dest))
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


def get_template_status(db: Session) -> dict:
    doc = db.query(Document).filter(
        Document.user_id == LOCAL_USER_ID,
        Document.type == TEMPLATE_TYPE,
    ).first()
    if not doc:
        return {"has_template": False, "filename": None}
    p = Path(doc.file_path)
    return {"has_template": p.exists(), "filename": p.name if p.exists() else None}


def get_template_path(db: Session) -> Path | None:
    doc = db.query(Document).filter(
        Document.user_id == LOCAL_USER_ID,
        Document.type == TEMPLATE_TYPE,
    ).first()
    if not doc:
        return None
    p = Path(doc.file_path)
    return p if p.exists() else None


# ── Cover letter generation ───────────────────────────────────────────────────

def _today() -> str:
    d = date.today()
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def generate_cover_letter(db: Session, job_id: int) -> CoverLetter:
    from models.profile import Profile

    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError(f"Job {job_id} not found.")

    profile    = db.query(Profile).filter(Profile.user_id == LOCAL_USER_ID).first()
    name       = f"{profile.first_name} {profile.last_name}" if profile else "the applicant"
    background = (profile.background_blurb or "") if profile else ""

    latest = get_latest_by_base(db, job_id)
    if latest:
        bullets_text = "\n".join(f"- {t.generated_text}" for t in latest.values())
    else:
        base = (
            db.query(BaseResumeBullet)
            .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
            .order_by(BaseResumeBullet.order_index)
            .all()
        )
        bullets_text = "\n".join(f"- {b.bullet_text}" for b in base)

    parsed_jd  = json.loads(job.parsed_jd_json) if job.parsed_jd_json else {}
    company    = parsed_jd.get("company", job.company or "")
    title      = parsed_jd.get("title",   job.title   or "")
    must_have  = ", ".join(parsed_jd.get("must_have_skills", []))
    resp_lines = "; ".join(parsed_jd.get("responsibilities", [])[:5])

    has_template = get_template_path(db) is not None

    # Stable context first (applicant + bullets), variable content last (JD).
    user_msg = (
        f"<applicant>\nName: {name}\nBackground: {background}\n</applicant>\n\n"
        f"<bullets>\n{bullets_text}\n</bullets>\n\n"
        "<job>\n"
        f"Company: {company}\nTitle: {title}\n"
        f"Key responsibilities: {resp_lines}\nMust-have skills: {must_have}\n"
        "</job>"
    )

    if has_template:
        raw = generate(system=_BODY_SYSTEM, user=user_msg, json_mode=True, fast=False)
        try:
            data = json.loads(raw)
            paragraphs = data.get("paragraphs", [])
            if not paragraphs:
                raise ValueError("LLM returned empty paragraphs list")
            draft_text = "\n\n".join(paragraphs)
        except (json.JSONDecodeError, ValueError):
            draft_text = raw  # fall back to raw text
    else:
        draft_text = generate(system=_PLAIN_SYSTEM, user=user_msg, json_mode=False, fast=False)

    existing = (
        db.query(CoverLetter)
        .filter(CoverLetter.job_id == job_id, CoverLetter.user_id == LOCAL_USER_ID)
        .order_by(desc(CoverLetter.version))
        .first()
    )
    cl = CoverLetter(
        user_id=LOCAL_USER_ID,
        job_id=job_id,
        draft_text=draft_text,
        version=(existing.version + 1) if existing else 1,
    )
    db.add(cl)
    db.commit()
    db.refresh(cl)
    return cl


def get_cover_letter(db: Session, job_id: int) -> CoverLetter | None:
    return (
        db.query(CoverLetter)
        .filter(CoverLetter.job_id == job_id, CoverLetter.user_id == LOCAL_USER_ID)
        .order_by(desc(CoverLetter.version))
        .first()
    )


def update_cover_letter(db: Session, job_id: int, draft_text: str) -> CoverLetter:
    existing = get_cover_letter(db, job_id)
    if existing:
        existing.draft_text = draft_text
        db.commit()
        db.refresh(existing)
        return existing
    cl = CoverLetter(user_id=LOCAL_USER_ID, job_id=job_id, draft_text=draft_text, version=1)
    db.add(cl)
    db.commit()
    db.refresh(cl)
    return cl

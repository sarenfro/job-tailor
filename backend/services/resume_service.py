import json
import uuid
from pathlib import Path

import pdfplumber
from docx import Document as DocxDocument
from sqlalchemy.orm import Session

from llm.client import generate
from models.resume import BaseResumeBullet
from models.document import Document
from schemas.resume import ParsedBullet

LOCAL_USER_ID = 1
UPLOADS_DIR = Path(__file__).parent.parent / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

# Stable system prompt — same across every resume parse call so DeepSeek prefix-caches it.
_PARSE_SYSTEM = """\
You are a resume parser. Extract every bullet point and achievement statement from the resume text provided.

For each bullet return a JSON object with exactly these keys:
  section          — the resume section this bullet belongs to (e.g. "Experience", "Education",
                     "Projects", "Leadership", "Skills")
  bullet_text      — the complete bullet verbatim, including the leading action verb
  business_outcome — the concrete result, metric, or objective: what was achieved, delivered,
                     or the purpose served. Include exact numbers when present. For role-description
                     bullets without a clear outcome, summarize the objective in one phrase.
                     This field is PROTECTED and will never be changed during job tailoring.
  order_index      — sequential integer starting at 0, in original document order

Return a JSON object with a single key "bullets" whose value is an array of the above objects.

Rules:
- Include substantive bullet points and achievement statements only.
- Omit section headers, contact info, summary paragraphs, and bare skill-list items.
- bullet_text must be verbatim from the source — do not paraphrase or improve.
- Never fabricate content.
- Never use em dashes in any output field.\
"""


def _extract_pdf(path: Path) -> str:
    try:
        pages = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                text = page.extract_text()
                if text:
                    pages.append(text)
        return "\n".join(pages)
    except Exception as e:
        raise ValueError(
            f"Could not read PDF ({e}). Make sure it contains selectable text, not scanned images."
        ) from e


def _extract_docx(path: Path) -> str:
    try:
        doc = DocxDocument(str(path))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    except Exception as e:
        raise ValueError(f"Could not read Word document: {e}") from e


def extract_text(path: Path, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        return _extract_pdf(path)
    if ext in (".docx", ".doc"):
        return _extract_docx(path)
    raise ValueError(f"Unsupported file type: {ext}. Upload a PDF or Word document.")


def save_upload(file_bytes: bytes, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    dest = UPLOADS_DIR / f"{uuid.uuid4().hex}{ext}"
    dest.write_bytes(file_bytes)
    return str(dest)


def parse_resume_text(resume_text: str) -> list[ParsedBullet]:
    if len(resume_text.strip()) < 100:
        raise ValueError("Extracted text is too short — the file may be image-based or empty.")
    # Resume text in user message (variable per call); system is stable and cached.
    raw = generate(
        system=_PARSE_SYSTEM,
        user=f"<resume>\n{resume_text}\n</resume>",
        json_mode=True,
        fast=True,
    )
    data = json.loads(raw)
    return [
        ParsedBullet(
            section=b["section"],
            bullet_text=b["bullet_text"],
            business_outcome=b["business_outcome"],
            order_index=int(b["order_index"]),
        )
        for b in data.get("bullets", [])
    ]


def get_base_resume(db: Session) -> list[BaseResumeBullet]:
    return (
        db.query(BaseResumeBullet)
        .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
        .order_by(BaseResumeBullet.order_index)
        .all()
    )


def confirm_base_resume(
    db: Session, bullets: list[ParsedBullet], file_path: str
) -> list[BaseResumeBullet]:
    db.query(BaseResumeBullet).filter(BaseResumeBullet.user_id == LOCAL_USER_ID).delete()
    db.commit()

    rows = [
        BaseResumeBullet(
            user_id=LOCAL_USER_ID,
            section=b.section,
            bullet_text=b.bullet_text,
            business_outcome=b.business_outcome,
            order_index=b.order_index,
        )
        for b in bullets
    ]
    db.add_all(rows)
    db.add(Document(user_id=LOCAL_USER_ID, job_id=None, type="base_resume", file_path=file_path))
    db.commit()
    for row in rows:
        db.refresh(row)
    return rows


def clear_base_resume(db: Session) -> None:
    db.query(BaseResumeBullet).filter(BaseResumeBullet.user_id == LOCAL_USER_ID).delete()
    db.commit()

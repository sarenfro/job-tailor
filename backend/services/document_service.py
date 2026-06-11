"""
Document export service.

Resume export priority:
  1. DOCX-based: load the original .docx, replace bullet text in-place (preserves
     exact fonts / margins / tables / styles), convert to PDF via docx2pdf.
  2. reportlab fallback: used when no DOCX source is on file, or when docx2pdf fails
     (Word / LibreOffice not installed).

One-page rule: after generating the PDF, pdfplumber counts pages; if > 1, the
file is deleted and a ValueError is raised with a character-count hint.
"""

import os
import re
from difflib import SequenceMatcher
from pathlib import Path

import pdfplumber
from sqlalchemy.orm import Session
from sqlalchemy import desc

from models.job import Job
from models.resume import BaseResumeBullet
from models.bullet import TailoredBullet
from models.cover_letter import CoverLetter
from models.document import Document
from services.bullet_service import get_latest_by_base

LOCAL_USER_ID = 1
EXPORTS_DIR = Path(__file__).parent.parent / "exports"
EXPORTS_DIR.mkdir(exist_ok=True)

ONE_PAGE_CHAR_BUDGET = 2_800   # rough guide shown in the workshop UI


# ── helpers ──────────────────────────────────────────────────────────────────

def _normalize(text: str) -> str:
    text = text.lower()
    text = re.sub(r"[^a-z0-9\s]", "", text)
    text = re.sub(r"\s+", "_", text.strip())
    return re.sub(r"_+", "_", text)


def _stem(db: Session, job: Job) -> str:
    from models.profile import Profile
    profile = db.query(Profile).filter(Profile.user_id == LOCAL_USER_ID).first()
    first = _normalize(profile.first_name) if profile else "applicant"
    last  = _normalize(profile.last_name)  if profile else ""
    role  = _normalize(job.title or "role")
    return f"{first}_{last}_fostermba_{role}"


def _docx_source_path(db: Session) -> Path | None:
    """Return path to the original .docx base resume, if one exists on disk."""
    doc = (
        db.query(Document)
        .filter(
            Document.user_id == LOCAL_USER_ID,
            Document.type == "base_resume",
            Document.job_id.is_(None),
        )
        .order_by(desc(Document.created_at))
        .first()
    )
    if not doc:
        return None
    p = Path(doc.file_path)
    return p if p.suffix.lower() in (".docx", ".doc") and p.exists() else None


def _similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower().strip(), b.lower().strip()).ratio()


def _find_best_para(paragraphs: list, target: str, threshold: float = 0.65) -> int:
    """Return the index of the paragraph most similar to target, or -1."""
    best_idx, best_score = -1, 0.0
    for i, para in enumerate(paragraphs):
        text = para.text.strip()
        if not text:
            continue
        score = _similarity(text, target)
        if score > best_score:
            best_score, best_idx = score, i
    return best_idx if best_score >= threshold else -1


def _replace_para_text(para, new_text: str) -> None:
    """Overwrite paragraph text while keeping the first run's character formatting."""
    if not para.runs:
        return
    for run in para.runs[1:]:
        run.text = ""
    para.runs[0].text = new_text


def _check_one_page(file_path: str, char_count: int) -> None:
    """Raise ValueError if the PDF has more than one page."""
    try:
        with pdfplumber.open(file_path) as pdf:
            pages = len(pdf.pages)
    except Exception:
        return  # can't check — don't block the export
    if pages > 1:
        os.remove(file_path)
        raise ValueError(
            f"Resume is {pages} pages ({char_count} chars of bullet text). "
            f"Trim bullets in the workshop so the total fits on one page. "
            f"Target: under {ONE_PAGE_CHAR_BUDGET:,} characters across all bullets."
        )


# ── DOCX-based export ─────────────────────────────────────────────────────────

def _export_from_docx(
    docx_src: Path,
    base_ordered: list[BaseResumeBullet],
    latest: dict[int, TailoredBullet],
    pdf_path: str,
) -> None:
    """
    Clone the original DOCX, swap each base bullet for its tailored version,
    then convert to PDF via docx2pdf (requires Word or LibreOffice).
    Raises RuntimeError if conversion isn't available.
    """
    from docx import Document as DocxDocument

    doc = DocxDocument(str(docx_src))
    paras = doc.paragraphs

    for base in base_ordered:
        if base.id not in latest:
            continue
        tailored_text = latest[base.id].generated_text
        idx = _find_best_para(paras, base.bullet_text)
        if idx >= 0:
            _replace_para_text(paras[idx], tailored_text)

    docx_out = Path(pdf_path).with_suffix(".docx")
    doc.save(str(docx_out))

    try:
        from docx2pdf import convert
        convert(str(docx_out), pdf_path)
    except Exception as e:
        raise RuntimeError(f"docx2pdf unavailable: {e}") from e


# ── reportlab fallback ────────────────────────────────────────────────────────

def _export_reportlab(
    db: Session,
    job: Job,
    base_ordered: list[BaseResumeBullet],
    latest: dict[int, TailoredBullet],
    file_path: str,
) -> None:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    from models.profile import Profile

    doc = SimpleDocTemplate(
        file_path, pagesize=letter,
        leftMargin=inch, rightMargin=inch,
        topMargin=inch, bottomMargin=inch,
    )
    styles = getSampleStyleSheet()

    name_style    = ParagraphStyle("Name",    parent=styles["Normal"], fontName="Helvetica-Bold",
                                   fontSize=13, spaceAfter=3)
    sub_style     = ParagraphStyle("Sub",     parent=styles["Normal"], fontName="Helvetica-Oblique",
                                   fontSize=9, textColor=colors.grey, spaceAfter=14)
    section_style = ParagraphStyle("Section", parent=styles["Normal"], fontName="Helvetica-Bold",
                                   fontSize=10, spaceBefore=10, spaceAfter=3)
    bullet_style  = ParagraphStyle("Bullet",  parent=styles["Normal"], fontName="Helvetica",
                                   fontSize=10, leftIndent=10, spaceAfter=2, leading=13)

    story = []
    profile = db.query(Profile).filter(Profile.user_id == LOCAL_USER_ID).first()
    if profile:
        story.append(Paragraph(f"{profile.first_name} {profile.last_name}", name_style))
    story.append(Paragraph(
        f"Tailored for: {job.title or ''} at {job.company or ''}",
        sub_style,
    ))

    sections: dict[str, list[str]] = {}
    for base in base_ordered:
        if base.id in latest:
            sections.setdefault(base.section, []).append(latest[base.id].generated_text)

    for section, texts in sections.items():
        story.append(Paragraph(section.upper(), section_style))
        for text in texts:
            story.append(Paragraph(f"•  {text}", bullet_style))
        story.append(Spacer(1, 4))

    doc.build(story)


# ── public export functions ───────────────────────────────────────────────────

def export_resume_pdf(db: Session, job_id: int) -> str:
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError(f"Job {job_id} not found.")

    latest = get_latest_by_base(db, job_id)
    if not latest:
        raise ValueError("No tailored bullets found. Complete the Bullet Workshop first.")

    base_ordered = (
        db.query(BaseResumeBullet)
        .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
        .order_by(BaseResumeBullet.order_index)
        .all()
    )

    file_path = str(EXPORTS_DIR / f"{_stem(db, job)}_resume.pdf")
    char_count = sum(len(t.generated_text) for t in latest.values())

    # Try DOCX-based export first; fall back to reportlab.
    docx_src = _docx_source_path(db)
    used_docx = False
    if docx_src:
        try:
            _export_from_docx(docx_src, base_ordered, latest, file_path)
            used_docx = True
        except Exception:
            pass  # fall through to reportlab

    if not used_docx:
        _export_reportlab(db, job, base_ordered, latest, file_path)

    # Hard one-page enforcement.
    _check_one_page(file_path, char_count)

    db.add(Document(user_id=LOCAL_USER_ID, job_id=job_id,
                    type="resume_bullets", file_path=file_path))
    db.commit()
    return file_path


def _replace_para_text(para, new_text: str) -> None:
    if not para.runs:
        return
    for run in para.runs[1:]:
        run.text = ""
    para.runs[0].text = new_text


def _fill_cl_template(
    template_path: Path,
    date_str: str,
    company: str,
    dept: str,
    body_paragraphs: list[str],
    pdf_path: str,
) -> None:
    """
    Clone the cover letter DOCX template, replace variable fields by text markers,
    then convert to PDF via docx2pdf (requires Word or LibreOffice).

    Markers found by text content (not index) so structure changes don't break this:
      - Date:    first paragraph matching a month name or date pattern
      - Company: first non-empty paragraph between date and salutation
      - Dept:    second non-empty paragraph between date and salutation (if present)
      - Body:    all non-empty paragraphs between salutation and sign-off
    """
    import re
    from docx import Document as DocxDoc

    doc = DocxDoc(str(template_path))
    paras = doc.paragraphs

    # Locate structural markers
    sal_idx = next(
        (i for i, p in enumerate(paras) if "dear" in p.text.lower()), None
    )
    signoff_idx = next(
        (i for i, p in enumerate(paras) if any(
            s in p.text.lower()
            for s in ["warm regards", "sincerely", "best regards", "regards,"]
        )), None
    )
    if sal_idx is None or signoff_idx is None:
        raise ValueError(
            "Template must contain a salutation line ('Dear...') "
            "and a sign-off line ('Warm Regards,' etc.)."
        )

    # Replace date
    date_idx = next(
        (i for i, p in enumerate(paras)
         if re.search(
             r'\b(January|February|March|April|May|June|July|'
             r'August|September|October|November|December)\b', p.text
         ) or re.search(r'\b\d{1,2}/\d{1,2}/\d{2,4}\b', p.text)),
        None,
    )
    if date_idx is not None:
        _replace_para_text(paras[date_idx], date_str)

    # Replace company / dept block
    search_start = (date_idx + 1) if date_idx is not None else 0
    company_block = [
        (i, p) for i, p in enumerate(paras)
        if search_start <= i < sal_idx and p.text.strip()
    ]
    if company_block:
        _replace_para_text(company_block[0][1], company)
    if len(company_block) >= 2:
        _replace_para_text(company_block[1][1], dept)

    # Replace body paragraphs
    body_indices = [
        i for i in range(sal_idx + 1, signoff_idx)
        if paras[i].text.strip()
    ]
    for idx, text in zip(body_indices, body_paragraphs):
        _replace_para_text(paras[idx], text)
    # Clear any extra template body slots
    for idx in body_indices[len(body_paragraphs):]:
        _replace_para_text(paras[idx], "")

    docx_out = Path(pdf_path).with_suffix(".docx")
    doc.save(str(docx_out))

    try:
        from docx2pdf import convert
        convert(str(docx_out), pdf_path)
    except Exception as e:
        raise RuntimeError(f"docx2pdf unavailable: {e}") from e


def _cl_fallback_reportlab(cl_text: str, file_path: str) -> None:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer

    doc = SimpleDocTemplate(
        file_path, pagesize=letter,
        leftMargin=inch, rightMargin=inch,
        topMargin=inch, bottomMargin=inch,
    )
    styles = getSampleStyleSheet()
    body = ParagraphStyle("Body", parent=styles["Normal"],
                          fontName="Helvetica", fontSize=10,
                          leading=14, spaceAfter=8)

    story = []
    for para in cl_text.split("\n\n"):
        para = para.strip()
        if para:
            story.append(Paragraph(para.replace("\n", " "), body))
            story.append(Spacer(1, 2))
    doc.build(story)


def export_cover_letter_pdf(db: Session, job_id: int) -> str:
    import json as _json
    from services.cover_letter_service import get_template_path, _today

    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError(f"Job {job_id} not found.")

    cl = (
        db.query(CoverLetter)
        .filter(CoverLetter.job_id == job_id, CoverLetter.user_id == LOCAL_USER_ID)
        .order_by(desc(CoverLetter.version))
        .first()
    )
    if not cl:
        raise ValueError("No cover letter found. Generate one first.")

    file_path = str(EXPORTS_DIR / f"{_stem(db, job)}_coverletter.pdf")

    # Parse body paragraphs from draft_text (stored as \n\n-separated paragraphs).
    body_paragraphs = [p.strip() for p in cl.draft_text.split("\n\n") if p.strip()]

    template_path = get_template_path(db)
    used_template = False

    if template_path:
        parsed_jd = _json.loads(job.parsed_jd_json) if job.parsed_jd_json else {}
        company   = parsed_jd.get("company", job.company or "")
        dept      = parsed_jd.get("title",   job.title   or "")
        try:
            _fill_cl_template(
                template_path  = template_path,
                date_str       = _today(),
                company        = company,
                dept           = dept,
                body_paragraphs= body_paragraphs,
                pdf_path       = file_path,
            )
            used_template = True
        except Exception:
            pass  # fall through to reportlab

    if not used_template:
        _cl_fallback_reportlab(cl.draft_text, file_path)

    db.add(Document(user_id=LOCAL_USER_ID, job_id=job_id,
                    type="cover_letter", file_path=file_path))
    db.commit()
    return file_path


def get_export_status(db: Session, job_id: int) -> dict:
    docs = (
        db.query(Document)
        .filter(Document.job_id == job_id, Document.user_id == LOCAL_USER_ID)
        .all()
    )
    def exists(doc_type: str) -> bool:
        d = next((d for d in docs if d.type == doc_type), None)
        return d is not None and os.path.exists(d.file_path)

    def path(doc_type: str) -> str | None:
        d = next((d for d in docs if d.type == doc_type), None)
        return d.file_path if d and os.path.exists(d.file_path) else None

    return {
        "resume": exists("resume_bullets"),
        "cover_letter": exists("cover_letter"),
        "resume_path": path("resume_bullets"),
        "cover_letter_path": path("cover_letter"),
    }

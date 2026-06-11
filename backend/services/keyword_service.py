import json
import re
from sqlalchemy.orm import Session

from llm.client import generate
from models.job import Job
from models.resume import BaseResumeBullet
from services.bullet_service import get_latest_by_base

LOCAL_USER_ID = 1

_COVERAGE_NOTE = (
    "Shows which JD keywords appear naturally in your tailored bullets. "
    "Use this to guide natural inclusion, not keyword stuffing. "
    "Only add a keyword if the underlying work genuinely involved it."
)

# Stable system prompt — cached across all suggestion calls.
_SUGGEST_SYSTEM = """\
You are a resume optimization advisor. For each uncovered job keyword, identify whether and where it could be naturally incorporated into an existing resume bullet.

For each keyword:
- Find the most relevant existing bullet by work type and context.
- If the bullet's work could plausibly have involved this keyword, give one specific, concrete suggestion: name the bullet (by its id) and show exactly how to integrate the keyword, quoting the relevant phrase.
- If no bullet plausibly involved this keyword, say so honestly.

HARD CONSTRAINTS — non-negotiable:
- Never suggest adding a keyword if the work clearly did not involve it.
- Never fabricate experience, achievements, outcomes, or numbers.
- Business outcomes and metrics must remain unchanged in any suggestion.
- Never use em dashes.
- When in doubt, flag it as "no clear match" rather than forcing a fit.

Return a JSON object with a single key "suggestions": an array of objects, each with:
  keyword    — the keyword string
  bullet_id  — integer id of the most relevant bullet, or null if no match
  suggestion — one actionable sentence. If no match, a brief honest explanation.\
"""


def compute_keyword_coverage(db: Session, job_id: int) -> dict:
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job or not job.parsed_jd_json:
        raise ValueError("Job not found or not yet parsed.")

    parsed = json.loads(job.parsed_jd_json)
    seen: set[str] = set()
    keywords: list[str] = []
    for kw in parsed.get("keywords", []) + parsed.get("must_have_skills", []):
        if kw.lower() not in seen:
            seen.add(kw.lower())
            keywords.append(kw)

    if not keywords:
        return {"covered": [], "not_covered": [], "note": _COVERAGE_NOTE}

    latest = get_latest_by_base(db, job_id)
    all_text = " ".join(t.generated_text for t in latest.values()).lower()

    covered, not_covered = [], []
    for kw in keywords:
        (covered if re.search(re.escape(kw.lower()), all_text) else not_covered).append(kw)

    return {"covered": covered, "not_covered": not_covered, "note": _COVERAGE_NOTE}


def _rank_uncovered(job: Job, uncovered: list[str], top_n: int = 8) -> list[str]:
    """Return up to top_n uncovered keywords ranked by must-have status then JD recurrence."""
    parsed = json.loads(job.parsed_jd_json or "{}")
    must_have = {s.lower() for s in parsed.get("must_have_skills", [])}
    raw = (job.raw_jd or "").lower()

    ranked = sorted(
        uncovered,
        key=lambda kw: (kw.lower() in must_have, raw.count(kw.lower())),
        reverse=True,
    )
    return ranked[:top_n]


def suggest_keyword_additions(db: Session, job_id: int) -> list[dict]:
    coverage = compute_keyword_coverage(db, job_id)
    not_covered: list[str] = coverage["not_covered"]
    if not not_covered:
        return []

    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError("Job not found.")

    top_keywords = _rank_uncovered(job, not_covered)

    base_bullets = (
        db.query(BaseResumeBullet)
        .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
        .order_by(BaseResumeBullet.order_index)
        .all()
    )
    bullets_data = [
        {"id": b.id, "section": b.section, "bullet_text": b.bullet_text}
        for b in base_bullets
    ]

    # Stable context (base resume) first, variable content (keywords) last.
    user_msg = (
        "<resume_bullets>\n"
        + json.dumps(bullets_data, indent=2)
        + "\n</resume_bullets>\n\n"
        "<uncovered_keywords>\n"
        + "\n".join(f"- {kw}" for kw in top_keywords)
        + "\n</uncovered_keywords>"
    )

    try:
        raw = generate(system=_SUGGEST_SYSTEM, user=user_msg, json_mode=True, fast=False)
        data = json.loads(raw)
    except (json.JSONDecodeError, Exception) as e:
        raise ValueError(f"Suggestion generation failed: {e}") from e

    parsed_jd = json.loads(job.parsed_jd_json or "{}")
    must_have_lower = {s.lower() for s in parsed_jd.get("must_have_skills", [])}

    results = []
    for item in data.get("suggestions", []):
        kw = item.get("keyword", "")
        results.append({
            "keyword": kw,
            "impact": "high" if kw.lower() in must_have_lower else "medium",
            "bullet_id": item.get("bullet_id"),
            "suggestion": item.get("suggestion", ""),
        })
    return results

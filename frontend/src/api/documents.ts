export interface CoverLetterOut {
  id: number;
  job_id: number;
  draft_text: string;
  version: number;
  created_at: string | null;
  updated_at: string | null;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail));
  }
  return res.json();
}

export async function getCoverLetter(jobId: number): Promise<CoverLetterOut | null> {
  const res = await fetch(`/api/cover-letter/${jobId}`);
  if (res.status === 404) return null;
  return handleResponse<CoverLetterOut>(res);
}

export async function generateCoverLetter(jobId: number): Promise<CoverLetterOut> {
  return handleResponse(
    await fetch(`/api/cover-letter/${jobId}/generate`, { method: "POST" })
  );
}

export async function updateCoverLetter(
  jobId: number,
  draft_text: string
): Promise<CoverLetterOut> {
  return handleResponse(
    await fetch(`/api/cover-letter/${jobId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft_text }),
    })
  );
}

export interface DocStatus {
  resume: boolean;
  cover_letter: boolean;
}

export async function getDocStatus(jobId: number): Promise<DocStatus> {
  return handleResponse(await fetch(`/api/documents/${jobId}/status`));
}

export interface TemplateStatus {
  has_template: boolean;
  filename: string | null;
}

export async function getTemplateStatus(): Promise<TemplateStatus> {
  return handleResponse(await fetch("/api/cover-letter/template/status"));
}

export async function uploadTemplate(file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/cover-letter/template", { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Upload failed" }));
    throw new Error(typeof err.detail === "string" ? err.detail : "Upload failed");
  }
}

export async function deleteTemplate(): Promise<void> {
  await fetch("/api/cover-letter/template", { method: "DELETE" });
}

export function resumeDownloadUrl(jobId: number): string {
  return `/api/documents/${jobId}/resume`;
}

export function coverLetterDownloadUrl(jobId: number): string {
  return `/api/documents/${jobId}/cover-letter`;
}

export function resumePreviewUrl(jobId: number): string {
  return `/api/documents/${jobId}/resume/preview`;
}

export function coverLetterPreviewUrl(jobId: number): string {
  return `/api/documents/${jobId}/cover-letter/preview`;
}

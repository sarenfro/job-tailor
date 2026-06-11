export interface ParsedJD {
  company: string;
  title: string;
  seniority: string;
  must_have_skills: string[];
  keywords: string[];
  responsibilities: string[];
}

export interface JobOut {
  id: number;
  user_id: number;
  company: string | null;
  title: string | null;
  url: string | null;
  raw_jd: string | null;
  parsed_jd_json: string | null;
  status: string;
  date_added: string | null;
  date_applied: string | null;
  follow_up_date: string | null;
  notes: string | null;
}

export interface FitGap {
  covered: string[];
  not_covered: string[];
  using_tailored: boolean;
  note: string;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const detail = err?.detail;
    if (typeof detail === "object" && detail?.thin) {
      throw { thin: true, message: detail.message, text: detail.text };
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res.json();
}

export async function listJobs(): Promise<JobOut[]> {
  return handleResponse(await fetch("/api/jobs"));
}

export async function createJob(data: { raw_jd?: string; url?: string }): Promise<JobOut> {
  return handleResponse(
    await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
  );
}

export async function getJob(id: number): Promise<JobOut> {
  return handleResponse(await fetch(`/api/jobs/${id}`));
}

export async function updateJob(
  id: number,
  data: Partial<Pick<JobOut, "status" | "date_applied" | "follow_up_date" | "notes" | "company" | "title">>
): Promise<JobOut> {
  return handleResponse(
    await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
  );
}

export async function deleteJob(id: number): Promise<void> {
  await fetch(`/api/jobs/${id}`, { method: "DELETE" });
}

export async function getFitGap(id: number): Promise<FitGap> {
  return handleResponse(await fetch(`/api/jobs/${id}/fit-gap`));
}

export function parsedJD(job: JobOut): ParsedJD | null {
  if (!job.parsed_jd_json) return null;
  try { return JSON.parse(job.parsed_jd_json) as ParsedJD; }
  catch { return null; }
}

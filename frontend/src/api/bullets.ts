export interface BulletWorkshopItem {
  base_bullet_id: number;
  section: string;
  order_index: number;
  original_text: string;
  business_outcome: string;
  tailored_id: number | null;
  tailored_text: string | null;
  version: number;
}

export interface KeywordCoverage {
  covered: string[];
  not_covered: string[];
  note: string;
}

export interface KeywordSuggestion {
  keyword: string;
  impact: "high" | "medium";
  bullet_id: number | null;
  suggestion: string;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail));
  }
  return res.json();
}

export async function getBullets(jobId: number): Promise<BulletWorkshopItem[]> {
  return handleResponse(await fetch(`/api/bullets/${jobId}`));
}

export async function generateBullets(jobId: number): Promise<BulletWorkshopItem[]> {
  return handleResponse(
    await fetch(`/api/bullets/${jobId}/generate`, { method: "POST" })
  );
}

export async function regenerateBullet(
  jobId: number,
  baseBulletId: number
): Promise<{ generated_text: string; version: number }> {
  return handleResponse(
    await fetch(`/api/bullets/${jobId}/regenerate/${baseBulletId}`, { method: "POST" })
  );
}

export async function acceptEdit(
  jobId: number,
  baseBulletId: number,
  text: string
): Promise<{ generated_text: string; version: number }> {
  return handleResponse(
    await fetch(`/api/bullets/${jobId}/accept/${baseBulletId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    })
  );
}

export async function getKeywordCoverage(jobId: number): Promise<KeywordCoverage> {
  return handleResponse(await fetch(`/api/bullets/${jobId}/keyword-coverage`));
}

export async function getKeywordSuggestions(jobId: number): Promise<KeywordSuggestion[]> {
  return handleResponse(await fetch(`/api/bullets/${jobId}/keyword-suggestions`));
}

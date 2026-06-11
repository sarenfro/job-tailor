export interface ParsedBullet {
  section: string;
  bullet_text: string;
  business_outcome: string;
  order_index: number;
}

export interface BulletOut extends ParsedBullet {
  id: number;
  user_id: number;
  created_at: string | null;
}

export interface ParseResult {
  bullets: ParsedBullet[];
  temp_path: string;
}

export async function getResume(): Promise<BulletOut[]> {
  const res = await fetch("/api/resume");
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function parseResume(file: File): Promise<ParseResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/resume/parse", { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Parse failed" }));
    throw new Error(err.detail ?? "Parse failed");
  }
  return res.json();
}

export async function confirmResume(
  bullets: ParsedBullet[],
  temp_path: string
): Promise<BulletOut[]> {
  const res = await fetch("/api/resume/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bullets, temp_path }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Save failed" }));
    throw new Error(err.detail ?? "Save failed");
  }
  return res.json();
}

export async function clearResume(): Promise<void> {
  await fetch("/api/resume", { method: "DELETE" });
}

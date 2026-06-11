export interface Profile {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  background_blurb: string;
  created_at: string | null;
}

export async function getProfile(): Promise<Profile | null> {
  const res = await fetch("/api/profile");
  if (!res.ok) return null;
  return res.json(); // backend returns null (200) when no profile exists
}

export async function upsertProfile(data: {
  first_name: string;
  last_name: string;
  background_blurb: string;
}): Promise<Profile> {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to save profile");
  return res.json();
}

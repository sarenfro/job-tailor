import { useState, useEffect, useRef } from "react";
import { getProfile, upsertProfile, type Profile } from "../api/profile";

export default function ProfileWidget() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ first_name: "", last_name: "", background_blurb: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getProfile()
      .then((p) => {
        setProfile(p);
        if (p) setForm({ first_name: p.first_name, last_name: p.last_name, background_blurb: p.background_blurb });
      })
      .catch(() => setProfile(null));
  }, []);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const p = await upsertProfile(form);
      setProfile(p);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  // Still loading — render nothing so the header doesn't shift.
  if (profile === undefined) return null;

  const canSave = form.first_name.trim().length > 0 && form.last_name.trim().length > 0;

  return (
    <div className="relative" ref={panelRef}>
      {profile ? (
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 transition-colors"
        >
          {profile.first_name} {profile.last_name}
          <span className="text-gray-400 text-xs ml-0.5">{open ? "▲" : "▾"}</span>
        </button>
      ) : (
        <button
          onClick={() => setOpen((o) => !o)}
          className="text-sm text-amber-600 hover:text-amber-700 underline font-medium"
        >
          Set up profile →
        </button>
      )}

      {open && (
        <div className="absolute right-0 top-full mt-2 w-84 bg-white border border-gray-200 rounded-lg shadow-lg p-4 z-50 space-y-3 min-w-72">
          <p className="text-sm font-semibold text-gray-800">Profile</p>
          <p className="text-xs text-gray-400">
            Name drives PDF filenames. Background blurb gives the cover letter context.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-gray-400 block mb-1">First name</label>
              <input
                autoFocus
                className="w-full border border-gray-200 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400"
                value={form.first_name}
                onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Last name</label>
              <input
                className="w-full border border-gray-200 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400"
                value={form.last_name}
                onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-gray-400 block mb-1">
              Background blurb
              <span className="text-gray-300 ml-1">(2–3 sentences, used in cover letters)</span>
            </label>
            <textarea
              className="w-full border border-gray-200 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400 resize-none leading-relaxed"
              rows={3}
              placeholder="Foster MBA candidate with a background in... transitioning into..."
              value={form.background_blurb}
              onChange={(e) => setForm((f) => ({ ...f, background_blurb: e.target.value }))}
            />
          </div>

          {error && <p className="text-red-600 text-xs">{error}</p>}

          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={saving || !canSave}
              className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={() => {
                setOpen(false);
                if (profile) setForm({ first_name: profile.first_name, last_name: profile.last_name, background_blurb: profile.background_blurb });
              }}
              className="px-3 py-1.5 text-sm text-gray-500 rounded hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

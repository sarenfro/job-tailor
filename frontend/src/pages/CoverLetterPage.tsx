import { useState, useEffect } from "react";
import {
  getCoverLetter,
  generateCoverLetter,
  updateCoverLetter,
  type CoverLetterOut,
} from "../api/documents";

interface Props {
  jobId: number;
}

export default function CoverLetterPage({ jobId }: Props) {
  const [cl, setCl] = useState<CoverLetterOut | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCoverLetter(jobId)
      .then((existing) => {
        if (existing) { setCl(existing); setDraft(existing.draft_text); }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [jobId]);

  const handleGenerate = async () => {
    if (cl && !confirm("Generate a new draft? This will replace the current one.")) return;
    setGenerating(true);
    setError(null);
    try {
      const result = await generateCoverLetter(jobId);
      setCl(result);
      setDraft(result.draft_text);
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await updateCoverLetter(jobId, draft);
      setCl(result);
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-gray-400 text-sm py-6">Loading...</p>;

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium">Cover Letter</h3>
          {cl && <p className="text-gray-400 text-xs mt-0.5">v{cl.version}</p>}
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
        >
          {generating ? "Writing..." : cl ? "Regenerate" : "Generate Cover Letter"}
        </button>
      </div>

      {generating && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <div className="animate-spin w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full" />
          Writing cover letter...
        </div>
      )}

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {cl && !generating && (
        <>
          <textarea
            className="w-full h-96 border border-gray-200 rounded-lg p-4 text-sm leading-relaxed focus:outline-none focus:border-blue-400 resize-none"
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setDirty(true); }}
          />
          {dirty && (
            <div className="flex gap-3">
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save edits"}
              </button>
              <button
                onClick={() => { setDraft(cl.draft_text); setDirty(false); }}
                className="px-4 py-2 text-sm text-gray-500 rounded-md hover:bg-gray-100"
              >
                Discard
              </button>
            </div>
          )}
        </>
      )}

      {!cl && !generating && (
        <p className="text-gray-400 text-sm py-4">
          Generate a cover letter using your tailored bullets and job details.
          Tip: run the Bullet Workshop first for the best results.
        </p>
      )}
    </div>
  );
}

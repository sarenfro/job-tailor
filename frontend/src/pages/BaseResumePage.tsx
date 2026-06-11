import { useState, useEffect } from "react";
import FileDropZone from "../components/FileDropZone";
import TemplateUploadWidget from "../components/TemplateUploadWidget";
import {
  parseResume,
  confirmResume,
  getResume,
  clearResume,
  type ParsedBullet,
  type BulletOut,
} from "../api/resume";

type PageState = "loading" | "empty" | "reviewing" | "active";

interface EditableBullet extends ParsedBullet {
  localId: number;
}

let _nextId = 0;
const newId = () => ++_nextId;

export default function BaseResumePage() {
  const [pageState, setPageState] = useState<PageState>("loading");
  const [stored, setStored] = useState<BulletOut[]>([]);
  const [editable, setEditable] = useState<EditableBullet[]>([]);
  const [tempPath, setTempPath] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getResume()
      .then((bullets) => {
        if (bullets.length > 0) { setStored(bullets); setPageState("active"); }
        else setPageState("empty");
      })
      .catch(() => setPageState("empty"));
  }, []);

  const handleFile = async (file: File) => {
    setError(null);
    setParsing(true);
    try {
      const result = await parseResume(file);
      setEditable(result.bullets.map((b) => ({ ...b, localId: newId() })));
      setTempPath(result.temp_path);
      setPageState("reviewing");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Parse failed");
    } finally {
      setParsing(false);
    }
  };

  const updateField = (localId: number, field: keyof ParsedBullet, value: string) => {
    setEditable((bs) => bs.map((b) => b.localId === localId ? { ...b, [field]: value } : b));
  };

  const removeBullet = (localId: number) => {
    setEditable((bs) => bs.filter((b) => b.localId !== localId));
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const bullets: ParsedBullet[] = editable.map((b, i) => ({
        section: b.section,
        bullet_text: b.bullet_text,
        business_outcome: b.business_outcome,
        order_index: i,
      }));
      const result = await confirmResume(bullets, tempPath);
      setStored(result);
      setPageState("active");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleReplace = () => {
    if (!confirm("Replace the base resume? This clears all stored bullets. Per-job tailored copies are not affected.")) return;
    clearResume().then(() => { setStored([]); setPageState("empty"); });
  };

  if (pageState === "loading") {
    return <div className="py-12 text-center text-gray-400 text-sm">Loading...</div>;
  }

  if (pageState === "empty") {
    return (
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Base Resume</h2>
          <p className="text-gray-400 text-xs mt-0.5">
            Upload once. Source of truth for all tailoring — never modified.
          </p>
        </div>
        <FileDropZone onFile={handleFile} loading={parsing} />
        {error && <p className="text-red-600 text-xs">{error}</p>}
      </div>
    );
  }

  if (pageState === "reviewing") {
    const sections = [...new Set(editable.map((b) => b.section))];
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold">Review Parsed Bullets</h2>
            <p className="text-gray-400 text-xs mt-0.5">
              {editable.length} bullets. Edit, remove, then confirm. Nothing saves until you click Confirm.
            </p>
          </div>
          <span className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-2 py-1 whitespace-nowrap">
            Amber = protected outcome
          </span>
        </div>

        {sections.map((section) => (
          <div key={section}>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {section}
            </h3>
            <div className="space-y-2">
              {editable.filter((b) => b.section === section).map((b) => (
                <div key={b.localId} className="bg-white border border-gray-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      className="text-xs font-medium text-gray-500 uppercase tracking-wide bg-transparent border-b border-dashed border-gray-300 focus:outline-none focus:border-blue-400 w-40"
                      value={b.section}
                      onChange={(e) => updateField(b.localId, "section", e.target.value)}
                      aria-label="Section"
                    />
                    <button
                      onClick={() => removeBullet(b.localId)}
                      className="ml-auto text-xs text-gray-300 hover:text-red-500 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    className="w-full text-xs border border-gray-200 rounded px-2 py-1.5 focus:outline-none focus:border-blue-400 resize-none leading-snug"
                    rows={2}
                    placeholder="Bullet text"
                    value={b.bullet_text}
                    onChange={(e) => updateField(b.localId, "bullet_text", e.target.value)}
                  />
                  <textarea
                    className="w-full text-xs border border-amber-200 bg-amber-50 rounded px-2 py-1.5 focus:outline-none focus:border-amber-400 resize-none leading-snug"
                    rows={2}
                    placeholder="Protected outcome"
                    value={b.business_outcome}
                    onChange={(e) => updateField(b.localId, "business_outcome", e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        {error && <p className="text-red-600 text-xs">{error}</p>}

        <div className="flex gap-2">
          <button
            onClick={handleConfirm}
            disabled={saving || editable.length === 0}
            className="px-4 py-1.5 bg-blue-600 text-white rounded text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : `Confirm & Save (${editable.length})`}
          </button>
          <button
            onClick={() => setPageState("empty")}
            className="px-4 py-1.5 text-xs text-gray-500 rounded hover:bg-gray-100"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Active state — base resume stored
  const sections = [...new Set(stored.map((b) => b.section))];
  return (
    <div className="space-y-5">
      {/* Resume section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Base Resume</h2>
            <p className="text-gray-400 text-xs mt-0.5">{stored.length} bullets · {sections.length} sections</p>
          </div>
          <button
            onClick={handleReplace}
            className="text-xs text-gray-400 hover:text-red-500 underline transition-colors"
          >
            Replace
          </button>
        </div>

        {sections.map((section) => (
          <div key={section}>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">{section}</h3>
            <div className="space-y-1.5">
              {stored.filter((b) => b.section === section).map((b) => (
                <div key={b.id} className="bg-white border border-gray-200 rounded px-3 py-2">
                  <p className="text-xs leading-snug">{b.bullet_text}</p>
                  <p className="text-xs text-amber-700 mt-1">
                    <span className="font-medium">Outcome:</span> {b.business_outcome}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Cover letter template section */}
      <div className="border-t border-gray-100 pt-4">
        <TemplateUploadWidget />
      </div>
    </div>
  );
}

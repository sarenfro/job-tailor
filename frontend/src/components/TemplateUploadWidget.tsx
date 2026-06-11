import { useState, useEffect } from "react";
import {
  getTemplateStatus,
  uploadTemplate,
  deleteTemplate,
  type TemplateStatus,
} from "../api/documents";

export default function TemplateUploadWidget() {
  const [status, setStatus]   = useState<TemplateStatus | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const load = () => { getTemplateStatus().then(setStatus).catch(() => {}); };
  useEffect(load, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/\.docx?$/i.test(f.name)) {
      setError("Template must be a .docx Word document.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      await uploadTemplate(f);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Remove the cover letter template?")) return;
    await deleteTemplate();
    await load();
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-medium text-gray-700">Cover Letter Template</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          Upload your .docx template once. Exports will clone it exactly — same fonts,
          margins, and structure — filling in the date, company, and body paragraphs.
        </p>
      </div>

      {status?.has_template ? (
        <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-green-600 text-sm">✓</span>
            <span className="text-sm text-green-800 font-medium">{status.filename}</span>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-500 hover:text-gray-700 cursor-pointer underline">
              Replace
              <input type="file" accept=".docx,.doc" className="hidden" onChange={handleFile} disabled={uploading} />
            </label>
            <button
              onClick={handleDelete}
              className="text-xs text-red-400 hover:text-red-600"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <label className={[
          "flex items-center justify-center border-2 border-dashed rounded-lg px-4 py-5 cursor-pointer transition-colors",
          uploading
            ? "border-gray-200 opacity-60 cursor-not-allowed"
            : "border-gray-300 hover:border-blue-400",
        ].join(" ")}>
          <input type="file" accept=".docx,.doc" className="hidden" onChange={handleFile} disabled={uploading} />
          {uploading ? (
            <div className="flex items-center gap-2 text-sm text-gray-400">
              <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              Uploading...
            </div>
          ) : (
            <div className="text-center">
              <p className="text-sm text-gray-500">Drop your cover letter template here</p>
              <p className="text-xs text-gray-400 mt-0.5">Word document (.docx) — click to browse</p>
            </div>
          )}
        </label>
      )}

      {error && <p className="text-red-600 text-xs">{error}</p>}
    </div>
  );
}

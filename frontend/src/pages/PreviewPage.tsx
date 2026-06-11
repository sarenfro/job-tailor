import { useState, useEffect } from "react";
import {
  getDocStatus,
  resumeDownloadUrl,
  coverLetterDownloadUrl,
  resumePreviewUrl,
  coverLetterPreviewUrl,
  type DocStatus,
} from "../api/documents";

interface Props {
  jobId: number;
}

function PdfPanel({
  label,
  available,
  previewUrl,
  downloadUrl,
  onExport,
  exporting,
}: {
  label: string;
  available: boolean;
  previewUrl: string;
  downloadUrl: string;
  onExport: () => void;
  exporting: boolean;
}) {
  return (
    <div className="flex flex-col h-full space-y-2">
      <div className="flex items-center justify-between shrink-0">
        <h4 className="text-sm font-medium text-gray-700">{label}</h4>
        <div className="flex items-center gap-3">
          {available && (
            <a
              href={downloadUrl}
              className="text-xs text-blue-600 hover:text-blue-800 underline"
            >
              Download
            </a>
          )}
          <button
            onClick={onExport}
            disabled={exporting}
            className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {exporting ? "Exporting..." : available ? "Re-export" : "Export"}
          </button>
        </div>
      </div>

      {available ? (
        <iframe
          key={previewUrl}
          src={previewUrl}
          className="flex-1 w-full border border-gray-200 rounded-lg bg-gray-50"
          title={`${label} preview`}
        />
      ) : (
        <div className="flex-1 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center bg-gray-50">
          <div className="text-center space-y-1">
            <p className="text-sm text-gray-400">Not exported yet</p>
            <p className="text-xs text-gray-300">Click Export above</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PreviewPage({ jobId }: Props) {
  const [status, setStatus] = useState<DocStatus | null>(null);
  const [exportingResume, setExportingResume] = useState(false);
  const [exportingCL, setExportingCL]         = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bump this key to force iframes to reload after a fresh export.
  const [previewKey, setPreviewKey] = useState(0);

  const refresh = () =>
    getDocStatus(jobId).then(setStatus).catch(() => {});

  useEffect(() => { refresh(); }, [jobId]);

  const exportDoc = async (type: "resume" | "cover-letter") => {
    setError(null);
    if (type === "resume") setExportingResume(true);
    else setExportingCL(true);

    try {
      const res = await fetch(`/api/documents/${jobId}/${type}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Export failed" }));
        throw new Error(typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail));
      }
      // Drain the response (triggers generation) then refresh status + preview.
      await res.blob();
      await refresh();
      setPreviewKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      if (type === "resume") setExportingResume(false);
      else setExportingCL(false);
    }
  };

  return (
    <div className="flex flex-col space-y-4" style={{ height: "calc(100vh - 14rem)" }}>
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h3 className="font-medium">Preview</h3>
          <p className="text-gray-500 text-sm mt-0.5">
            Side-by-side view of your exported documents
          </p>
        </div>
        <button
          onClick={refresh}
          className="text-xs text-gray-400 hover:text-gray-600 underline"
        >
          Refresh status
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 shrink-0">
          <p className="text-red-700 text-sm">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 flex-1 min-h-0">
        <PdfPanel
          label="Resume"
          available={status?.resume ?? false}
          previewUrl={`${resumePreviewUrl(jobId)}?v=${previewKey}`}
          downloadUrl={resumeDownloadUrl(jobId)}
          onExport={() => exportDoc("resume")}
          exporting={exportingResume}
        />
        <PdfPanel
          label="Cover Letter"
          available={status?.cover_letter ?? false}
          previewUrl={`${coverLetterPreviewUrl(jobId)}?v=${previewKey}`}
          downloadUrl={coverLetterDownloadUrl(jobId)}
          onExport={() => exportDoc("cover-letter")}
          exporting={exportingCL}
        />
      </div>
    </div>
  );
}

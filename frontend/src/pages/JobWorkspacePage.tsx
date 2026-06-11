import { useState, useEffect } from "react";
import { getJob, parsedJD, type JobOut } from "../api/jobs";
import WorkshopPage from "./WorkshopPage";
import CoverLetterPage from "./CoverLetterPage";
import PreviewPage from "./PreviewPage";
import StatusBadge from "../components/StatusBadge";

type WorkspaceTab = "workshop" | "coverletter" | "preview";

const TABS: { id: WorkspaceTab; label: string }[] = [
  { id: "workshop",    label: "Workshop" },
  { id: "coverletter", label: "Cover Letter" },
  { id: "preview",     label: "Preview & Export" },
];

interface Props {
  jobId: number;
  onBack: () => void;
}

export default function JobWorkspacePage({ jobId, onBack }: Props) {
  const [job, setJob] = useState<JobOut | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>("workshop");

  useEffect(() => {
    getJob(jobId).then(setJob).catch(() => {});
  }, [jobId]);

  const jd = job ? parsedJD(job) : null;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-white border-b border-gray-200 px-5 py-2.5">
        <div className="flex items-center gap-3 mb-2">
          <button
            onClick={onBack}
            className="text-xs text-gray-400 hover:text-gray-700 transition-colors"
          >
            ← Back
          </button>
          <div className="flex-1 flex items-center gap-2 min-w-0">
            {job ? (
              <>
                <span className="text-sm font-semibold truncate">
                  {job.title || "Untitled"}{job.company ? ` — ${job.company}` : ""}
                </span>
                <StatusBadge status={job.status} />
                {jd?.seniority && (
                  <span className="text-xs text-gray-400 shrink-0">{jd.seniority}</span>
                )}
              </>
            ) : (
              <span className="text-gray-400 text-xs">Loading...</span>
            )}
          </div>
        </div>

        <nav className="flex gap-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-4">
        {tab === "workshop"    && <WorkshopPage jobId={jobId} />}
        {tab === "coverletter" && <CoverLetterPage jobId={jobId} />}
        {tab === "preview"     && <PreviewPage jobId={jobId} />}
      </main>
    </div>
  );
}

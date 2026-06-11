import { useState, useEffect } from "react";
import StatusBadge from "../components/StatusBadge";
import { listJobs, updateJob, deleteJob, type JobOut } from "../api/jobs";

interface Props {
  onOpenJob: (jobId: number) => void;
}

const STATUS_OPTIONS = ["saved", "applied", "interviewing", "offer_reject", "offer_accept", "reject"];

const STATUS_LABELS: Record<string, string> = {
  saved:        "Saved",
  applied:      "Applied",
  interviewing: "Interviewing",
  offer_reject: "Offer — Rejected",
  offer_accept: "Offer — Accepted",
  reject:       "Rejected",
};

function isUpcoming(dateStr: string | null): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const diff = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= 7;
}

export default function LibraryPage({ onOpenJob }: Props) {
  const [jobs, setJobs] = useState<JobOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editingNotes, setEditingNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listJobs()
      .then(setJobs)
      .catch(() => setError("Could not load jobs."))
      .finally(() => setLoading(false));
  }, []);

  const patch = async (id: number, data: Parameters<typeof updateJob>[1]) => {
    try {
      const updated = await updateJob(id, data);
      setJobs((prev) => prev.map((j) => (j.id === id ? updated : j)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Remove this job from the library?")) return;
    await deleteJob(id);
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  const filtered = jobs.filter((j) => {
    const q = search.toLowerCase();
    return (
      !q ||
      (j.company ?? "").toLowerCase().includes(q) ||
      (j.title ?? "").toLowerCase().includes(q)
    );
  });

  const upcomingFollowUps = jobs.filter((j) => isUpcoming(j.follow_up_date));

  if (loading) return <p className="text-gray-400 text-sm py-6">Loading...</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Library</h2>
        <span className="text-gray-400 text-sm">{jobs.length} applications</span>
      </div>

      {upcomingFollowUps.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-amber-700 mb-1">Upcoming follow-ups (next 7 days)</p>
          <ul className="space-y-1">
            {upcomingFollowUps.map((j) => (
              <li key={j.id} className="text-sm text-amber-800">
                <button onClick={() => onOpenJob(j.id)} className="underline hover:no-underline">
                  {j.company} — {j.title}
                </button>
                {" "}· {j.follow_up_date}
              </li>
            ))}
          </ul>
        </div>
      )}

      <input
        type="text"
        placeholder="Search company or title..."
        className="w-full max-w-sm border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {filtered.length === 0 ? (
        <p className="text-gray-400 text-sm py-4">
          {search ? "No matching jobs." : "No applications yet. Add one from New Application."}
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => (
            <div key={job.id} className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <button
                    onClick={() => onOpenJob(job.id)}
                    className="font-medium text-blue-600 hover:underline text-left"
                  >
                    {job.title || "Untitled role"} {job.company ? `— ${job.company}` : ""}
                  </button>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={job.status} />
                    {job.url && (
                      <a
                        href={job.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-gray-400 hover:text-gray-600 underline"
                      >
                        source
                      </a>
                    )}
                    <span className="text-xs text-gray-300">
                      added {job.date_added ? new Date(job.date_added).toLocaleDateString() : "—"}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(job.id)}
                  className="text-gray-300 hover:text-red-500 text-xs shrink-0"
                >
                  Remove
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Status</label>
                  <select
                    className="w-full border border-gray-200 rounded px-2 py-1 text-xs focus:outline-none"
                    value={job.status}
                    onChange={(e) => patch(job.id, { status: e.target.value })}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s] ?? s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Applied</label>
                  <input
                    type="date"
                    className="w-full border border-gray-200 rounded px-2 py-1 text-xs focus:outline-none"
                    value={job.date_applied ?? ""}
                    onChange={(e) => patch(job.id, { date_applied: e.target.value || null })}
                  />
                </div>
                <div>
                  <label className={`text-xs block mb-1 ${isUpcoming(job.follow_up_date) ? "text-amber-600 font-medium" : "text-gray-400"}`}>
                    Follow-up {isUpcoming(job.follow_up_date) ? "⚑" : ""}
                  </label>
                  <input
                    type="date"
                    className="w-full border border-gray-200 rounded px-2 py-1 text-xs focus:outline-none"
                    value={job.follow_up_date ?? ""}
                    onChange={(e) => patch(job.id, { follow_up_date: e.target.value || null })}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Notes</label>
                <textarea
                  className="w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:outline-none resize-none"
                  rows={2}
                  value={editingNotes[job.id] ?? (job.notes ?? "")}
                  onChange={(e) =>
                    setEditingNotes((prev) => ({ ...prev, [job.id]: e.target.value }))
                  }
                  onBlur={() => {
                    const v = editingNotes[job.id];
                    if (v !== undefined && v !== (job.notes ?? "")) {
                      patch(job.id, { notes: v });
                    }
                  }}
                  placeholder="Notes, contacts, interview details..."
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

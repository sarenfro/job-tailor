import { useState, useEffect } from "react";
import { listJobs, updateJob, type JobOut } from "../api/jobs";

const STATUS_OPTIONS = ["saved", "applied", "interviewing", "offer_reject", "offer_accept", "reject"];

const STATUS_LABEL: Record<string, string> = {
  saved:        "Saved",
  applied:      "Applied",
  interviewing: "Interviewing",
  offer_reject: "Offer — Rejected",
  offer_accept: "Offer — Accepted",
  reject:       "Rejected",
};

const STATUS_COLOR: Record<string, string> = {
  saved:        "bg-gray-100 border-gray-200 text-gray-700",
  applied:      "bg-blue-50 border-blue-200 text-blue-800",
  interviewing: "bg-amber-50 border-amber-200 text-amber-800",
  offer_reject: "bg-orange-50 border-orange-200 text-orange-800",
  offer_accept: "bg-green-50 border-green-200 text-green-800",
  reject:       "bg-red-50 border-red-200 text-red-700",
};

function isUpcoming(dateStr: string | null): boolean {
  if (!dateStr) return false;
  const diff = (new Date(dateStr).getTime() - Date.now()) / 86_400_000;
  return diff >= 0 && diff <= 7;
}

interface Props {
  onOpenJob: (id: number) => void;
}

type SortKey = "company" | "status" | "date_applied" | "follow_up_date" | "date_added";

export default function DashboardPage({ onOpenJob }: Props) {
  const [jobs, setJobs]       = useState<JobOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [search, setSearch]   = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("date_added");
  const [sortAsc, setSortAsc] = useState(false);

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

  // ── Derived stats ─────────────────────────────────────────────
  const counts = STATUS_OPTIONS.reduce<Record<string, number>>((acc, s) => {
    acc[s] = jobs.filter((j) => j.status === s).length;
    return acc;
  }, {});
  const active         = (counts.applied ?? 0) + (counts.interviewing ?? 0);
  const responseRate   = counts.applied > 0
    ? Math.round(((counts.interviewing ?? 0) / (counts.applied + (counts.interviewing ?? 0))) * 100)
    : null;
  const upcomingCount  = jobs.filter((j) => isUpcoming(j.follow_up_date)).length;

  // ── Filtered + sorted rows ────────────────────────────────────
  const visible = jobs
    .filter((j) => {
      const q = search.toLowerCase();
      const matchSearch = !q || (j.company ?? "").toLowerCase().includes(q) || (j.title ?? "").toLowerCase().includes(q);
      const matchStatus = filterStatus === "all" || j.status === filterStatus;
      return matchSearch && matchStatus;
    })
    .sort((a, b) => {
      let av: string = "", bv: string = "";
      if (sortKey === "company")       { av = (a.company ?? "").toLowerCase(); bv = (b.company ?? "").toLowerCase(); }
      else if (sortKey === "status")   { av = a.status; bv = b.status; }
      else if (sortKey === "date_applied")  { av = a.date_applied ?? ""; bv = b.date_applied ?? ""; }
      else if (sortKey === "follow_up_date"){ av = a.follow_up_date ?? ""; bv = b.follow_up_date ?? ""; }
      else /* date_added */            { av = a.date_added ?? ""; bv = b.date_added ?? ""; }
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortAsc ? cmp : -cmp;
    });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((a) => !a);
    else { setSortKey(key); setSortAsc(true); }
  };

  const SortTh = ({ col, label }: { col: SortKey; label: string }) => (
    <th
      className="px-3 py-2 text-left text-xs font-medium text-gray-500 cursor-pointer select-none whitespace-nowrap hover:text-gray-700"
      onClick={() => toggleSort(col)}
    >
      {label}{sortKey === col ? (sortAsc ? " ↑" : " ↓") : ""}
    </th>
  );

  if (loading) return <p className="text-gray-400 text-sm py-6">Loading...</p>;

  return (
    <div className="space-y-5">

      {/* ── Stats row ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {STATUS_OPTIONS.map((s) => (
          <button
            key={s}
            onClick={() => setFilterStatus(filterStatus === s ? "all" : s)}
            className={`rounded-lg border px-4 py-3 text-left transition-all ${
              filterStatus === s
                ? STATUS_COLOR[s] + " ring-2 ring-offset-1 ring-current"
                : "bg-white border-gray-200 hover:border-gray-300"
            }`}
          >
            <p className="text-xs text-gray-500">{STATUS_LABEL[s] ?? s}</p>
            <p className="text-2xl font-bold mt-0.5">{counts[s] ?? 0}</p>
          </button>
        ))}
      </div>

      {/* ── Secondary stats ── */}
      <div className="flex flex-wrap gap-4 text-xs text-gray-500">
        <span><span className="font-semibold text-gray-700">{jobs.length}</span> total</span>
        <span><span className="font-semibold text-gray-700">{active}</span> active pipeline</span>
        {responseRate !== null && (
          <span>
            <span className="font-semibold text-gray-700">{responseRate}%</span> interview rate
          </span>
        )}
        {upcomingCount > 0 && (
          <span className="text-amber-600 font-medium">
            {upcomingCount} follow-up{upcomingCount > 1 ? "s" : ""} due this week
          </span>
        )}
      </div>

      {/* ── Search + filter row ── */}
      <div className="flex gap-2 flex-wrap">
        <input
          type="text"
          placeholder="Search company or title..."
          className="border border-gray-200 rounded px-3 py-1.5 text-xs focus:outline-none focus:border-blue-400 w-52"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {filterStatus !== "all" && (
          <button
            onClick={() => setFilterStatus("all")}
            className="text-xs text-gray-400 hover:text-gray-700 underline"
          >
            Clear filter
          </button>
        )}
      </div>

      {error && <p className="text-red-600 text-xs">{error}</p>}

      {/* ── Applications table ── */}
      {visible.length === 0 ? (
        <p className="text-gray-400 text-sm py-4">
          {search || filterStatus !== "all" ? "No matching applications." : "No applications yet."}
        </p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <SortTh col="company" label="Company / Role" />
                <SortTh col="status" label="Status" />
                <SortTh col="date_applied" label="Applied" />
                <SortTh col="follow_up_date" label="Follow-up" />
                <SortTh col="date_added" label="Added" />
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Notes</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((job) => (
                <tr key={job.id} className="hover:bg-gray-50 group">
                  {/* Company / Title */}
                  <td className="px-3 py-2 max-w-[220px]">
                    <button
                      onClick={() => onOpenJob(job.id)}
                      className="font-medium text-blue-600 hover:underline text-left leading-snug"
                    >
                      {job.company || "—"}
                    </button>
                    <p className="text-gray-500 truncate leading-snug mt-0.5">
                      {job.title || "Untitled"}
                    </p>
                  </td>

                  {/* Status */}
                  <td className="px-3 py-2 whitespace-nowrap">
                    <select
                      className="border border-gray-200 rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-blue-400 bg-white"
                      value={job.status}
                      onChange={(e) => patch(job.id, { status: e.target.value })}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>
                      ))}
                    </select>
                  </td>

                  {/* Applied date */}
                  <td className="px-3 py-2 whitespace-nowrap">
                    <input
                      type="date"
                      className="border border-gray-200 rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-blue-400"
                      value={job.date_applied ?? ""}
                      onChange={(e) => patch(job.id, { date_applied: e.target.value || null })}
                    />
                  </td>

                  {/* Follow-up date */}
                  <td className="px-3 py-2 whitespace-nowrap">
                    <input
                      type="date"
                      className={`border rounded px-1.5 py-0.5 text-xs focus:outline-none ${
                        isUpcoming(job.follow_up_date)
                          ? "border-amber-400 bg-amber-50 focus:border-amber-500"
                          : "border-gray-200 focus:border-blue-400"
                      }`}
                      value={job.follow_up_date ?? ""}
                      onChange={(e) => patch(job.id, { follow_up_date: e.target.value || null })}
                    />
                    {isUpcoming(job.follow_up_date) && (
                      <span className="text-amber-600 ml-1">⚑</span>
                    )}
                  </td>

                  {/* Added date */}
                  <td className="px-3 py-2 text-gray-400 whitespace-nowrap">
                    {job.date_added ? new Date(job.date_added).toLocaleDateString() : "—"}
                  </td>

                  {/* Notes (truncated, editable on blur) */}
                  <td className="px-3 py-2 max-w-[200px]">
                    <input
                      type="text"
                      className="w-full border-0 bg-transparent text-gray-500 focus:outline-none focus:bg-white focus:border focus:border-gray-200 rounded px-1 py-0.5 text-xs truncate"
                      placeholder="notes..."
                      defaultValue={job.notes ?? ""}
                      onBlur={(e) => {
                        if (e.target.value !== (job.notes ?? "")) {
                          patch(job.id, { notes: e.target.value });
                        }
                      }}
                    />
                  </td>

                  {/* Open link */}
                  <td className="px-2 py-2">
                    <button
                      onClick={() => onOpenJob(job.id)}
                      className="text-gray-300 hover:text-blue-500 transition-colors opacity-0 group-hover:opacity-100"
                      title="Open workspace"
                    >
                      →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { getFitGap, type FitGap } from "../api/jobs";

interface Props {
  jobId: number;
}

export default function FitGapPage({ jobId }: Props) {
  const [data, setData] = useState<FitGap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getFitGap(jobId)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [jobId]);

  useEffect(load, [load]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 text-sm py-8">
        <div className="animate-spin w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full" />
        Computing fit analysis...
      </div>
    );
  }

  if (error) return <p className="text-red-600 text-sm">{error}</p>;
  if (!data) return null;

  const total = data.covered.length + data.not_covered.length;
  const pct = total > 0 ? Math.round((data.covered.length / total) * 100) : 0;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-baseline gap-3 mb-2">
            <span className="text-3xl font-bold">{pct}%</span>
            <span className="text-gray-500 text-sm">
              skill coverage ({data.covered.length} of {total} must-have skills)
            </span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-2 rounded-full transition-all duration-500"
              style={{
                width: `${pct}%`,
                backgroundColor: pct >= 70 ? "#22c55e" : pct >= 40 ? "#f59e0b" : "#ef4444",
              }}
            />
          </div>
          {data.using_tailored ? (
            <p className="text-xs text-blue-600 mt-1.5">
              Using your tailored bullets — reflects what you'll submit.
            </p>
          ) : (
            <p className="text-xs text-gray-400 mt-1.5">
              Using base resume. Run the Bullet Workshop to see updated fit after tailoring.
            </p>
          )}
        </div>

        <button
          onClick={load}
          className="shrink-0 px-3 py-1.5 text-xs border border-gray-200 rounded-md text-gray-500 hover:bg-gray-50 transition-colors"
        >
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <h3 className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
            Covered ({data.covered.length})
          </h3>
          {data.covered.length === 0 ? (
            <p className="text-xs text-gray-400">None yet</p>
          ) : (
            <ul className="space-y-1.5">
              {data.covered.map((s) => (
                <li key={s} className="flex items-start gap-2 text-sm">
                  <span className="text-green-500 mt-0.5 shrink-0 text-xs">✓</span>
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
            Not covered ({data.not_covered.length})
          </h3>
          {data.not_covered.length === 0 ? (
            <p className="text-xs text-gray-400">All skills covered</p>
          ) : (
            <ul className="space-y-1.5">
              {data.not_covered.map((s) => (
                <li key={s} className="flex items-start gap-2 text-sm text-gray-500">
                  <span className="text-gray-300 mt-0.5 shrink-0 text-xs">○</span>
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-400 border-t border-gray-100 pt-4 leading-relaxed">
        {data.note}
      </p>
    </div>
  );
}

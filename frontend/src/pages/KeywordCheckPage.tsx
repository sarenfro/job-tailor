import { useState, useEffect, useCallback } from "react";
import KeywordBadge from "../components/KeywordBadge";
import {
  getKeywordCoverage,
  getKeywordSuggestions,
  type KeywordCoverage,
  type KeywordSuggestion,
} from "../api/bullets";

interface Props {
  jobId: number;
}

export default function KeywordCheckPage({ jobId }: Props) {
  const [coverage, setCoverage] = useState<KeywordCoverage | null>(null);
  const [suggestions, setSuggestions] = useState<KeywordSuggestion[] | null>(null);
  const [loadingCoverage, setLoadingCoverage] = useState(true);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);

  const loadCoverage = useCallback(() => {
    setLoadingCoverage(true);
    setError(null);
    setSuggestions(null);
    getKeywordCoverage(jobId)
      .then(setCoverage)
      .catch((e) => setError(e.message))
      .finally(() => setLoadingCoverage(false));
  }, [jobId]);

  useEffect(loadCoverage, [loadCoverage]);

  const loadSuggestions = async () => {
    setLoadingSuggestions(true);
    setSuggestionError(null);
    try {
      setSuggestions(await getKeywordSuggestions(jobId));
    } catch (e) {
      setSuggestionError(e instanceof Error ? e.message : "Failed to generate suggestions");
    } finally {
      setLoadingSuggestions(false);
    }
  };

  if (loadingCoverage) {
    return (
      <div className="flex items-center gap-2 text-gray-400 text-sm py-8">
        <div className="animate-spin w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full" />
        Checking coverage...
      </div>
    );
  }

  if (error) return <p className="text-red-600 text-sm">{error}</p>;
  if (!coverage) return null;

  const total = coverage.covered.length + coverage.not_covered.length;
  const hasUncovered = coverage.not_covered.length > 0;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium">Keyword Coverage</h3>
          <p className="text-gray-500 text-sm mt-0.5">
            {coverage.covered.length} of {total} keywords appear in your tailored bullets
          </p>
        </div>
        <button
          onClick={loadCoverage}
          className="text-xs text-gray-400 hover:text-gray-600 underline"
        >
          Refresh
        </button>
      </div>

      {coverage.covered.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
            Covered
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {coverage.covered.map((kw) => (
              <KeywordBadge key={kw} keyword={kw} covered />
            ))}
          </div>
        </div>
      )}

      {hasUncovered && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Not in bullets
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {coverage.not_covered.map((kw) => (
              <KeywordBadge key={kw} keyword={kw} covered={false} />
            ))}
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">
            Only add a keyword if the underlying work genuinely involved it.
          </p>

          {/* Suggestions panel */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
              <div>
                <p className="text-sm font-medium text-gray-700">Where could these fit?</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Analyzes your bullets and suggests where high-priority keywords could be added naturally
                </p>
              </div>
              {!suggestions && !loadingSuggestions && (
                <button
                  onClick={loadSuggestions}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-md hover:bg-blue-700 shrink-0 ml-4"
                >
                  Get suggestions
                </button>
              )}
              {suggestions && (
                <button
                  onClick={loadSuggestions}
                  className="text-xs text-gray-400 hover:text-gray-600 underline shrink-0 ml-4"
                >
                  Regenerate
                </button>
              )}
            </div>

            {loadingSuggestions && (
              <div className="flex items-center gap-2 text-gray-400 text-sm px-4 py-5">
                <div className="animate-spin w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full" />
                Analyzing bullets against keywords...
              </div>
            )}

            {suggestionError && (
              <p className="text-red-600 text-xs px-4 py-3">{suggestionError}</p>
            )}

            {suggestions && !loadingSuggestions && (
              <ul className="divide-y divide-gray-100">
                {suggestions.map((s) => (
                  <li key={s.keyword} className="px-4 py-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-800">{s.keyword}</span>
                      {s.impact === "high" && (
                        <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded font-medium">
                          must-have
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 leading-relaxed">{s.suggestion}</p>
                  </li>
                ))}
                {suggestions.length === 0 && (
                  <li className="px-4 py-4 text-sm text-gray-400">
                    No specific suggestions — the uncovered keywords may not have a natural home in these bullets.
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      )}

      <p className="text-xs text-gray-400 border-t border-gray-100 pt-4 leading-relaxed">
        {coverage.note}
      </p>
    </div>
  );
}

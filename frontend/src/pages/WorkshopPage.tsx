import { useState, useEffect, useCallback } from "react";
import BulletCard from "../components/BulletCard";
import KeywordBadge from "../components/KeywordBadge";
import {
  getBullets,
  generateBullets,
  regenerateBullet,
  acceptEdit,
  getKeywordCoverage,
  getKeywordSuggestions,
  type BulletWorkshopItem,
  type KeywordCoverage,
  type KeywordSuggestion,
} from "../api/bullets";
import { getFitGap, type FitGap } from "../api/jobs";

interface Props {
  jobId: number;
}

function Spinner() {
  return (
    <div className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin shrink-0" />
  );
}

export default function WorkshopPage({ jobId }: Props) {
  // ── Bullets ──────────────────────────────────────────────
  const [bullets, setBullets]           = useState<BulletWorkshopItem[]>([]);
  const [bulletsLoading, setBulletsLoading] = useState(true);
  const [generating, setGenerating]     = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);
  const [bulletsError, setBulletsError] = useState<string | null>(null);

  // ── Scores (refresh together when bullets change) ─────────
  const [scoreVersion, setScoreVersion] = useState(0);
  const [fitGap, setFitGap]             = useState<FitGap | null>(null);
  const [fitGapLoading, setFitGapLoading] = useState(true);
  const [coverage, setCoverage]         = useState<KeywordCoverage | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(true);
  const [suggestions, setSuggestions]   = useState<KeywordSuggestion[] | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  // Load bullets once on mount.
  useEffect(() => {
    getBullets(jobId)
      .then(setBullets)
      .catch((e) => setBulletsError(e.message))
      .finally(() => setBulletsLoading(false));
  }, [jobId]);

  // Reload fit/gap and keyword coverage on mount and after every bullet change.
  useEffect(() => {
    setFitGapLoading(true);
    getFitGap(jobId)
      .then(setFitGap)
      .catch(() => {})
      .finally(() => setFitGapLoading(false));
  }, [jobId, scoreVersion]);

  useEffect(() => {
    setCoverageLoading(true);
    getKeywordCoverage(jobId)
      .then((c) => { setCoverage(c); setSuggestions(null); })
      .catch(() => {})
      .finally(() => setCoverageLoading(false));
  }, [jobId, scoreVersion]);

  const notifyChanged = useCallback(() => {
    setScoreVersion((v) => v + 1);
    setSuggestions(null);
  }, []);

  // ── Bullet actions ────────────────────────────────────────
  const handleGenerate = async () => {
    const hasAny = bullets.some((b) => b.tailored_text !== null);
    if (hasAny && !confirm("Regenerate all bullets? Saved edits will be replaced.")) return;
    setGenerating(true);
    setBulletsError(null);
    try {
      setBullets(await generateBullets(jobId));
      notifyChanged();
    } catch (e) {
      setBulletsError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async (baseBulletId: number) => {
    setRegeneratingId(baseBulletId);
    try {
      const updated = await regenerateBullet(jobId, baseBulletId);
      setBullets((prev) =>
        prev.map((b) =>
          b.base_bullet_id === baseBulletId
            ? { ...b, tailored_text: updated.generated_text, version: updated.version }
            : b
        )
      );
      notifyChanged();
    } catch (e) {
      setBulletsError(e instanceof Error ? e.message : "Regeneration failed");
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleSave = async (baseBulletId: number, text: string) => {
    const saved = await acceptEdit(jobId, baseBulletId, text);
    setBullets((prev) =>
      prev.map((b) =>
        b.base_bullet_id === baseBulletId
          ? { ...b, tailored_text: saved.generated_text, version: saved.version }
          : b
      )
    );
    notifyChanged();
  };

  // ── Suggestions ───────────────────────────────────────────
  const loadSuggestions = async () => {
    setSuggestionsLoading(true);
    setSuggestionsError(null);
    try {
      setSuggestions(await getKeywordSuggestions(jobId));
    } catch (e) {
      setSuggestionsError(e instanceof Error ? e.message : "Failed");
    } finally {
      setSuggestionsLoading(false);
    }
  };

  // ── Derived ───────────────────────────────────────────────
  const hasGenerated  = bullets.some((b) => b.tailored_text !== null);
  const sections      = [...new Set(bullets.map((b) => b.section))];
  const total         = (fitGap?.covered.length ?? 0) + (fitGap?.not_covered.length ?? 0);
  const fitPct        = total > 0 ? Math.round(((fitGap?.covered.length ?? 0) / total) * 100) : null;
  const barColor      = fitPct === null ? "#e5e7eb" : fitPct >= 70 ? "#22c55e" : fitPct >= 40 ? "#f59e0b" : "#ef4444";

  const PAGE_BUDGET   = 2_800;
  const tailoredChars = bullets.reduce((sum, b) => sum + (b.tailored_text?.length ?? 0), 0);
  const pagePct       = Math.min(Math.round((tailoredChars / PAGE_BUDGET) * 100), 115);
  const pageColor     = pagePct > 100 ? "#ef4444" : pagePct > 80 ? "#f59e0b" : "#22c55e";

  return (
    <div className="flex gap-4 items-start">

      {/* ── Left sticky sidebar ── */}
      <div className="w-60 shrink-0">
        <div className="sticky top-4 space-y-3 max-h-[calc(100vh-7rem)] overflow-y-auto pr-1">

          {/* Fit & Gap card */}
          <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Fit & Gap</p>
              {fitGapLoading && <Spinner />}
            </div>

            {fitPct !== null && (
              <>
                <div>
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="text-xl font-bold transition-all">{fitPct}%</span>
                    <span className="text-xs text-gray-400">skill coverage</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-1.5 rounded-full transition-all duration-700"
                      style={{ width: `${fitPct}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {fitGap?.using_tailored ? "Using tailored bullets" : "Using base resume — run workshop to update"}
                  </p>
                </div>

                <div className="space-y-2 text-xs">
                  {(fitGap?.covered.length ?? 0) > 0 && (
                    <div>
                      <p className="text-green-700 font-medium mb-1">
                        Covered ({fitGap!.covered.length})
                      </p>
                      <ul className="space-y-0.5">
                        {fitGap!.covered.map((s) => (
                          <li key={s} className="flex gap-1.5 text-gray-600">
                            <span className="text-green-500 shrink-0">✓</span>{s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(fitGap?.not_covered.length ?? 0) > 0 && (
                    <div>
                      <p className="text-gray-400 font-medium mb-1">
                        Not covered ({fitGap!.not_covered.length})
                      </p>
                      <ul className="space-y-0.5">
                        {fitGap!.not_covered.map((s) => (
                          <li key={s} className="flex gap-1.5 text-gray-400">
                            <span className="shrink-0">○</span>{s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </>
            )}

            {!fitGap && !fitGapLoading && (
              <p className="text-xs text-gray-400">No resume data found.</p>
            )}

            <p className="text-xs text-gray-300 border-t border-gray-100 pt-1.5">
              Approximation — not an ATS score.
            </p>
          </div>

          {/* Keyword Coverage card */}
          <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Keywords</p>
              {coverageLoading && <Spinner />}
            </div>

            {coverage && (
              <>
                {coverage.covered.length > 0 && (
                  <div>
                    <p className="text-xs text-green-700 font-medium mb-1.5">
                      Covered ({coverage.covered.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {coverage.covered.map((kw) => (
                        <KeywordBadge key={kw} keyword={kw} covered />
                      ))}
                    </div>
                  </div>
                )}

                {coverage.not_covered.length > 0 && (
                  <div>
                    <p className="text-xs text-gray-400 font-medium mb-1.5">
                      Not in bullets ({coverage.not_covered.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {coverage.not_covered.map((kw) => (
                        <KeywordBadge key={kw} keyword={kw} covered={false} />
                      ))}
                    </div>

                    <div className="mt-3 pt-3 border-t border-gray-100">
                      {!suggestions && !suggestionsLoading && (
                        <button
                          onClick={loadSuggestions}
                          className="text-xs text-blue-600 hover:text-blue-700 underline"
                        >
                          Where could these fit? →
                        </button>
                      )}
                      {suggestionsLoading && (
                        <div className="flex items-center gap-1.5 text-xs text-gray-400">
                          <Spinner />Analyzing...
                        </div>
                      )}
                      {suggestionsError && (
                        <p className="text-red-500 text-xs">{suggestionsError}</p>
                      )}
                      {suggestions && !suggestionsLoading && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-gray-600">Where they could fit</p>
                            <button
                              onClick={loadSuggestions}
                              className="text-xs text-gray-400 hover:text-gray-600 underline"
                            >
                              Refresh
                            </button>
                          </div>
                          {suggestions.length === 0 ? (
                            <p className="text-xs text-gray-400">No natural matches found in these bullets.</p>
                          ) : (
                            suggestions.map((s) => (
                              <div key={s.keyword} className="space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-medium text-gray-700">{s.keyword}</span>
                                  {s.impact === "high" && (
                                    <span className="text-xs bg-amber-100 text-amber-700 px-1 rounded">
                                      must-have
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-500 leading-relaxed">{s.suggestion}</p>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Right: Bullet Workshop ── */}
      <div className="flex-1 min-w-0 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-700">Bullet Workshop</h3>
            <p className="text-gray-400 text-xs mt-0.5">
              {hasGenerated
                ? `${bullets.filter((b) => b.tailored_text).length} of ${bullets.length} tailored`
                : "Tailor your resume bullets for this role"}
            </p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generating || bulletsLoading}
            className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:opacity-50 shrink-0"
          >
            {generating ? "Tailoring..." : hasGenerated ? "Regenerate All" : "Generate Bullets"}
          </button>
        </div>

        {/* One-page budget indicator */}
        {hasGenerated && (
          <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500 font-medium">Page budget</span>
              <span style={{ color: pageColor }} className="font-semibold">
                {tailoredChars.toLocaleString()} / {PAGE_BUDGET.toLocaleString()} chars
                {pagePct > 100 ? " — over limit" : pagePct > 80 ? " — approaching limit" : " — on track"}
              </span>
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(pagePct, 100)}%`, backgroundColor: pageColor }}
              />
            </div>
            {pagePct > 100 && (
              <p className="text-xs text-red-600">
                Bullets exceed the one-page budget. Trim individual bullets (aim for 100-130 chars each) before exporting.
              </p>
            )}
          </div>
        )}

        {bulletsError && <p className="text-red-600 text-sm">{bulletsError}</p>}

        {(generating) && (
          <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
            <div className="animate-spin w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full" />
            Tailoring {bullets.length} bullets — takes 15-30 seconds...
          </div>
        )}

        {bulletsLoading && !generating && (
          <p className="text-gray-400 text-sm py-4">Loading...</p>
        )}

        {!bulletsLoading && !generating && sections.map((section) => (
          <div key={section}>
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              {section}
            </h4>
            <div className="space-y-2">
              {bullets
                .filter((b) => b.section === section)
                .map((item) => (
                  <BulletCard
                    key={item.base_bullet_id}
                    item={item}
                    onRegenerate={handleRegenerate}
                    onSave={handleSave}
                    regenerating={regeneratingId === item.base_bullet_id}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

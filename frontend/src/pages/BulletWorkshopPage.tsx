import { useState, useEffect } from "react";
import BulletCard from "../components/BulletCard";
import {
  getBullets,
  generateBullets,
  regenerateBullet,
  acceptEdit,
  type BulletWorkshopItem,
} from "../api/bullets";

interface Props {
  jobId: number;
}

export default function BulletWorkshopPage({ jobId }: Props) {
  const [items, setItems] = useState<BulletWorkshopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getBullets(jobId)
      .then(setItems)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [jobId]);

  const hasGenerated = items.some((i) => i.tailored_text !== null);

  const handleGenerate = async () => {
    if (hasGenerated && !confirm("Regenerate all bullets? Any saved edits will be replaced.")) return;
    setGenerating(true);
    setError(null);
    try {
      setItems(await generateBullets(jobId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async (baseBulletId: number) => {
    setRegeneratingId(baseBulletId);
    setError(null);
    try {
      const updated = await regenerateBullet(jobId, baseBulletId);
      setItems((prev) =>
        prev.map((i) =>
          i.base_bullet_id === baseBulletId
            ? { ...i, tailored_text: updated.generated_text, version: updated.version }
            : i
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Regeneration failed");
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleSave = async (baseBulletId: number, text: string) => {
    const saved = await acceptEdit(jobId, baseBulletId, text);
    setItems((prev) =>
      prev.map((i) =>
        i.base_bullet_id === baseBulletId
          ? { ...i, tailored_text: saved.generated_text, version: saved.version }
          : i
      )
    );
  };

  if (loading) return <p className="text-gray-400 text-sm py-6">Loading...</p>;

  const sections = [...new Set(items.map((i) => i.section))];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium">Bullet Workshop</h3>
          <p className="text-gray-500 text-sm mt-0.5">
            {hasGenerated
              ? `${items.filter((i) => i.tailored_text).length} bullets tailored. Edit inline or regenerate individually.`
              : "Generate tailored bullets from your base resume for this role."}
          </p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
        >
          {generating
            ? "Tailoring..."
            : hasGenerated
            ? "Regenerate All"
            : "Generate Tailored Bullets"}
        </button>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {generating && (
        <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
          <div className="animate-spin w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full" />
          Tailoring {items.length} bullets — this takes 15-30 seconds...
        </div>
      )}

      {!generating && hasGenerated && sections.map((section) => (
        <div key={section}>
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
            {section}
          </h4>
          <div className="space-y-3">
            {items
              .filter((i) => i.section === section)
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
  );
}

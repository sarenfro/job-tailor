import { useState } from "react";
import type { BulletWorkshopItem } from "../api/bullets";

interface Props {
  item: BulletWorkshopItem;
  onRegenerate: (baseBulletId: number) => Promise<void>;
  onSave: (baseBulletId: number, text: string) => Promise<void>;
  regenerating?: boolean;
}

export default function BulletCard({ item, onRegenerate, onSave, regenerating = false }: Props) {
  const [editText, setEditText] = useState(item.tailored_text ?? item.original_text);
  const [saving, setSaving]     = useState(false);
  const [dirty, setDirty]       = useState(false);

  const displayText = item.tailored_text ?? item.original_text;
  if (!dirty && editText !== displayText) setEditText(displayText);

  const handleChange = (v: string) => { setEditText(v); setDirty(true); };

  const handleSave = async () => {
    setSaving(true);
    try { await onSave(item.base_bullet_id, editText); setDirty(false); }
    finally { setSaving(false); }
  };

  return (
    <div className={`bg-white border rounded-lg p-3 space-y-2 ${
      regenerating ? "opacity-60 pointer-events-none border-gray-200" : "border-gray-200"
    }`}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">
          {item.section}
        </span>
        {item.version > 0 && (
          <span className="text-xs text-gray-300">v{item.version}</span>
        )}
        <div className="ml-auto flex gap-2">
          {dirty && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-2.5 py-0.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          <button
            onClick={() => onRegenerate(item.base_bullet_id)}
            disabled={regenerating}
            className="px-2.5 py-0.5 text-xs border border-gray-200 rounded hover:bg-gray-50 text-gray-500"
          >
            {regenerating ? "…" : "Regen"}
          </button>
        </div>
      </div>

      <textarea
        className="w-full text-sm border border-gray-200 rounded px-2 py-1.5 focus:outline-none focus:border-blue-400 resize-none leading-snug"
        rows={2}
        value={editText}
        onChange={(e) => handleChange(e.target.value)}
      />

      <div className="bg-amber-50 border border-amber-100 rounded px-2 py-1">
        <span className="text-xs font-medium text-amber-700">Outcome: </span>
        <span className="text-xs text-amber-800">{item.business_outcome}</span>
      </div>

      <details className="text-xs">
        <summary className="text-gray-400 cursor-pointer hover:text-gray-500 select-none">
          Original
        </summary>
        <p className="mt-1 text-gray-400 leading-snug pl-2 border-l border-gray-100">
          {item.original_text}
        </p>
      </details>
    </div>
  );
}

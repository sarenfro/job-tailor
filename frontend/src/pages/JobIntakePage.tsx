import { useState } from "react";
import { createJob } from "../api/jobs";

interface Props {
  onJobCreated: (jobId: number) => void;
}

type InputMode = "paste" | "url";

export default function JobIntakePage({ onJobCreated }: Props) {
  const [mode, setMode] = useState<InputMode>("paste");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thinPrompt, setThinPrompt] = useState<{ text: string } | null>(null);

  const submit = async () => {
    setError(null);
    setThinPrompt(null);
    setLoading(true);
    try {
      const data = mode === "paste"
        ? { raw_jd: text }
        : { url: url.trim() };
      const job = await createJob(data);
      onJobCreated(job.id);
    } catch (e: unknown) {
      if (e && typeof e === "object" && "thin" in e) {
        const t = e as { thin: boolean; message: string; text: string };
        setThinPrompt({ text: t.text });
        setError(t.message);
      } else {
        setError(e instanceof Error ? e.message : "Something went wrong");
      }
    } finally {
      setLoading(false);
    }
  };

  const useFetchedText = () => {
    if (thinPrompt) {
      setText(thinPrompt.text);
      setMode("paste");
      setThinPrompt(null);
      setError(null);
    }
  };

  const canSubmit =
    !loading &&
    (mode === "paste" ? text.trim().length > 100 : url.trim().length > 0);

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-xl font-semibold">New Application</h2>
        <p className="text-gray-500 text-sm mt-1">
          Paste the job description or provide a URL. The LLM will parse it into structured fields.
        </p>
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {(["paste", "url"] as InputMode[]).map((m) => (
          <button
            key={m}
            onClick={() => { setMode(m); setError(null); setThinPrompt(null); }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              mode === m ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {m === "paste" ? "Paste JD" : "URL"}
          </button>
        ))}
      </div>

      {mode === "paste" ? (
        <textarea
          className="w-full h-64 border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:border-blue-400 resize-none leading-relaxed"
          placeholder="Paste the full job description here..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      ) : (
        <div className="space-y-2">
          <input
            type="url"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
            placeholder="https://company.com/jobs/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <p className="text-xs text-gray-400">
            If the page content is thin (many JD sites block scraping), you will be prompted to paste instead.
          </p>
        </div>
      )}

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
          <p className="text-amber-700 text-sm">{error}</p>
          {thinPrompt && (
            <button
              onClick={useFetchedText}
              className="text-xs underline text-amber-600 hover:text-amber-800"
            >
              Use what was fetched as a starting point
            </button>
          )}
        </div>
      )}

      <button
        onClick={submit}
        disabled={!canSubmit}
        className="px-5 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {loading ? "Parsing..." : "Parse Job Description"}
      </button>
    </div>
  );
}

import { useState } from "react";

interface Props {
  onFile: (file: File) => void;
  loading?: boolean;
  id?: string;
}

const ACCEPTED = /\.(pdf|docx?)$/i;

export default function FileDropZone({ onFile, loading = false, id = "resume-upload" }: Props) {
  const [dragging, setDragging] = useState(false);

  const handle = (f: File) => {
    if (!ACCEPTED.test(f.name)) {
      alert("Please upload a PDF or Word document (.pdf, .doc, .docx).");
      return;
    }
    onFile(f);
  };

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => { e.preventDefault(); if (!loading) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (loading) return;
        const f = e.dataTransfer.files[0];
        if (f) handle(f);
      }}
      className={[
        "block border-2 border-dashed rounded-lg p-14 text-center transition-colors",
        dragging
          ? "border-blue-500 bg-blue-50"
          : "border-gray-300 hover:border-gray-400",
        loading ? "opacity-60 cursor-not-allowed" : "cursor-pointer",
      ].join(" ")}
    >
      <input
        id={id}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        disabled={loading}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handle(f);
          e.target.value = "";
        }}
      />
      {loading ? (
        <div className="space-y-2">
          <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto" />
          <p className="text-gray-500 text-sm">Parsing resume...</p>
        </div>
      ) : (
        <>
          <p className="text-gray-600 font-medium">Drop your resume here</p>
          <p className="text-gray-400 text-sm mt-1">PDF or Word (.docx) — or click to browse</p>
        </>
      )}
    </label>
  );
}

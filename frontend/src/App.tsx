import { useState } from "react";
import BaseResumePage from "./pages/BaseResumePage";
import JobIntakePage from "./pages/JobIntakePage";
import LibraryPage from "./pages/LibraryPage";
import DashboardPage from "./pages/DashboardPage";
import JobWorkspacePage from "./pages/JobWorkspacePage";
import ProfileWidget from "./components/ProfileWidget";

type MainTab = "resume" | "new_job" | "library" | "dashboard";

const TABS: { id: MainTab; label: string }[] = [
  { id: "resume",    label: "Base Resume" },
  { id: "new_job",   label: "New Application" },
  { id: "library",   label: "Library" },
  { id: "dashboard", label: "Dashboard" },
];

export default function App() {
  const [tab, setTab] = useState<MainTab>("resume");
  const [activeJobId, setActiveJobId] = useState<number | null>(null);

  const openJob = (id: number) => setActiveJobId(id);
  const closeJob = () => setActiveJobId(null);

  if (activeJobId !== null) {
    return <JobWorkspacePage jobId={activeJobId} onBack={closeJob} />;
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-white border-b border-gray-200 px-5 py-2.5 flex items-center gap-6">
        <h1 className="text-sm font-semibold tracking-tight text-gray-800">Job Tailor</h1>
        <nav className="flex gap-0.5 flex-1">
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
        <ProfileWidget />
      </header>

      <main className="max-w-5xl mx-auto px-5 py-5">
        {tab === "resume"  && <BaseResumePage />}
        {tab === "new_job" && (
          <JobIntakePage
            onJobCreated={(id) => {
              setTab("resume");
              openJob(id);
            }}
          />
        )}
        {tab === "library"   && <LibraryPage onOpenJob={openJob} />}
        {tab === "dashboard" && <DashboardPage onOpenJob={openJob} />}
      </main>
    </div>
  );
}

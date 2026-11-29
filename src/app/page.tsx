import { BackendStatus } from "@/components/BackendStatus";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { config } from "@/lib/config";

export default function Home() {
  const name = config.candidateName ?? "the candidate";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
      <header className="flex flex-col gap-2 border-b border-zinc-200 py-8 dark:border-zinc-800">
        <h1 className="text-3xl font-semibold tracking-tight">Portfolio AI</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Ask questions about {name}&apos;s education, projects, skills and
          experience. Every answer is based only on verified sources.
        </p>
        <BackendStatus />
      </header>
      <ChatPanel candidateName={name} />
    </main>
  );
}

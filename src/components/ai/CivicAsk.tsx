"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CornerDownLeft,
  Loader2,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { Panel, PanelHeader } from "@/components/ui/Panel";
import { SUGGESTED_QUESTIONS } from "@/lib/ask-suggestions";
import type { AskAnswer } from "@/lib/ask";

/**
 * `initialQuestion`: a question someone already typed elsewhere (the home
 * page's Ask box sends it as ?q=). It is asked once when the page opens.
 */
export default function CivicAsk({ initialQuestion }: { initialQuestion?: string } = {}) {
  const [question, setQuestion] = useState("");
  const askedInitial = useRef(false);
  const [history, setHistory] = useState<AskAnswer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      setError("Ask a question of at least 3 characters.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const payload = (await response.json()) as AskAnswer | { error?: string };

      if (!response.ok || !("answer" in payload)) {
        setError(
          "error" in payload && payload.error
            ? payload.error
            : `The question failed with HTTP ${response.status}.`
        );
        return;
      }

      setHistory((previous) => [payload, ...previous].slice(0, 6));
      setQuestion("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const text = initialQuestion?.trim();
    if (!text || askedInitial.current) return;
    askedInitial.current = true; // once, even when React runs effects twice in development
    void ask(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  return (
    <Panel glow className="flex flex-col gap-4 p-5">
      <PanelHeader
        title="Ask the Civic Record"
        description="Answers are grounded strictly in the stored project and issue dataset. Ask in English or বাংলা — answers come back in the language you ask in."
        icon={<MessageSquare className="h-4 w-4" />}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
        className="flex flex-wrap items-center gap-2.5"
      >
        <label className="flex min-w-[240px] flex-1 items-center gap-2.5 rounded-full border border-black/[0.08] bg-paper-2 px-4 py-2.5 transition-colors focus-within:border-ink focus-within:bg-white">
          <Sparkles className="h-4 w-4 shrink-0 text-ink" />
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="e.g. Why has the link road been repaired three times? / লিংক রোড কেন বারবার মেরামত হয়?"
            aria-label="Ask a civic question"
            maxLength={300}
            className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-ink-3" />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-semibold text-white transition-all hover:bg-ink-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {loading ? "Analyzing…" : "Ask"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] font-medium text-ink-3">Suggested</span>
        {SUGGESTED_QUESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => {
              setQuestion(suggestion);
              void ask(suggestion);
            }}
            lang={/[\u0980-\u09FF]/.test(suggestion) ? "bn" : undefined}
            className="rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium text-ink-2 transition-colors hover:bg-black/[0.08] hover:text-ink cursor-pointer"
          >
            {suggestion}
          </button>
        ))}
      </div>

      {error ? (
        <p className="flex items-start gap-2 rounded-card border border-gap/20 bg-gap/[0.08] px-3.5 py-2.5 text-[13px] text-gap">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}

      {history.length === 0 && !loading ? (
        <p className="rounded-card bg-paper-2 px-4 py-7 text-center text-[13px] text-ink-3">
          Ask a question or pick a prompt above. Every answer links directly to its source records.
        </p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {history.map((entry, index) => (
          <li
            key={`${entry.question}-${index}`}
            className="ct-fade-up rounded-card border border-black/[0.06] bg-paper p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p
                lang={entry.language === "bn" ? "bn" : undefined}
                className="text-[13.5px] font-semibold text-ink"
              >
                {entry.question}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  entry.source === "gemini"
                    ? "bg-ink/[0.1] text-ink"
                    : "bg-black/[0.05] text-ink-3"
                }`}
              >
                {entry.source === "gemini"
                  ? entry.usedFallback
                    ? `Gemini · backup model${entry.model ? ` (${entry.model})` : ""}`
                    : "Gemini live"
                  : "Rules engine"}
              </span>
            </div>

            {entry.notice ? (
              <p lang="bn" className="mt-2 rounded-card bg-st-open/[0.08] px-3 py-1.5 text-[12px] text-st-open">
                {entry.notice}
              </p>
            ) : null}
            <p
              lang={entry.language === "bn" && entry.source === "gemini" ? "bn" : undefined}
              className="mt-2 text-[13.5px] leading-relaxed text-ink"
            >
              {entry.answer}
            </p>

            {entry.citations.length > 0 ? (
              <div className="mt-3 border-t border-black/[0.05] pt-2.5">
                <p className="text-[11.5px] font-medium text-ink-3">Sources</p>
                <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                  {entry.citations.map((citation) => (
                    <li key={citation.href}>
                      <Link
                        href={citation.href}
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ink hover:underline"
                      >
                        {citation.label}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

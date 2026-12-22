"use client";

import { useEffect, useState } from "react";
import type { Question } from "@/lib/contracts";
import { formatOpenQuestions, formatWhatsApp, replyHint, TOP_QUESTIONS } from "@/lib/templates";
import CopyButton from "./CopyButton";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

export default function QuestionsPanel({
  questions,
  onChosenChange,
}: {
  questions: Question[];
  // The numbered list the client receives, so a coded reply can be read back.
  onChosenChange?: (chosen: Question[]) => void;
}) {
  const [mode, setMode] = useState<"choices" | "open">("choices");
  const [extra, setExtra] = useState<string[]>([]);

  const top = questions.slice(0, TOP_QUESTIONS);
  const more = questions.slice(TOP_QUESTIONS);
  const chosen = [...top, ...more.filter((q) => extra.includes(q.id))];
  const chosenKey = JSON.stringify(chosen);
  useEffect(() => {
    onChosenChange?.(chosen);
    // chosenKey captures every change to the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey]);

  if (questions.length === 0) {
    return <p className="empty">No questions needed: everything required is confirmed.</p>;
  }

  return (
    <div className="questions">
      <div className="segmented" role="group" aria-label="Question style">
        <button
          type="button"
          aria-pressed={mode === "choices"}
          className={mode === "choices" ? "on" : ""}
          onClick={() => setMode("choices")}
        >
          One-reply choices
        </button>
        <button
          type="button"
          aria-pressed={mode === "open"}
          className={mode === "open" ? "on" : ""}
          onClick={() => setMode("open")}
        >
          Open questions
        </button>
      </div>
      <p className="group-note">
        {mode === "choices"
          ? "The client can answer everything in one short message."
          : "Plain questions, one per unclear or missing decision."}
      </p>

      <ol className="question-list">
        {chosen.map((q) => (
          <li key={q.id}>
            <p className="q-text">{q.text}</p>
            {mode === "choices" ? (
              <p className="q-options">
                {q.options.map((o, i) => (
                  <span key={o} className="opt">
                    <b>{LETTERS[i]})</b> {o}
                  </span>
                ))}
                {q.allowsFreeText ? <span className="opt opt-free">{q.field === "deadline" ? "or ____ (date)" : "or ____ (your answer)"}</span> : null}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {mode === "choices" ? <p className="reply-hint">{replyHint(chosen)}</p> : null}

      {more.length > 0 ? (
        <details className="more-questions">
          <summary>More questions ({more.length})</summary>
          <ul>
            {more.map((q) => (
              <li key={q.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={extra.includes(q.id)}
                    onChange={(e) =>
                      setExtra((x) => (e.target.checked ? [...x, q.id] : x.filter((id) => id !== q.id)))
                    }
                  />{" "}
                  {q.text}
                </label>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="row-actions">
        {mode === "choices" ? (
          <>
            <CopyButton variant="primary" label="Copy for WhatsApp" getText={() => formatWhatsApp(chosen)} />
            <a
              className="btn btn-secondary"
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}
              href={`https://wa.me/?text=${encodeURIComponent(formatWhatsApp(chosen))}`}
              target="_blank"
              rel="noreferrer"
            >
              Open in WhatsApp
            </a>
          </>
        ) : (
          <CopyButton variant="primary" label="Copy questions" getText={() => formatOpenQuestions(chosen)} />
        )}
      </div>
    </div>
  );
}

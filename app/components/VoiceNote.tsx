"use client";

import { useEffect, useRef, useState } from "react";
import { AUDIO_ACCEPT, checkAudio } from "@/lib/audio";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "error"; message: string } | { kind: "done"; unsure: boolean };

// Turns a client's voice note into text the freelancer checks before using it.
export default function VoiceNote({ id, disabled, onText }: { id: string; disabled?: boolean; onText: (text: string) => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [url, setUrl] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => running.current?.abort(), []);

  async function use(file: File | undefined) {
    if (!file || running.current || disabled) return;
    const controller = new AbortController();
    running.current = controller;
    setState({ kind: "busy" });
    setUrl(null);
    try {
      const checked = checkAudio(file.size, new Uint8Array(await file.slice(0, 16).arrayBuffer()));
      if (!checked.ok) return setState({ kind: "error", message: checked.message });
      setUrl(URL.createObjectURL(file));
      const res = await fetch("/api/transcribe", {
        method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(55_000)]),
      });
      const data = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok || typeof data?.text !== "string" || !data.text.trim()) {
        const message = typeof data?.error?.message === "string" ? data.error.message
          : res.status === 429 ? "Too many recordings in the last minute. Wait a minute and try again."
          : "The recording couldn't be turned into text. You can still type or paste what the client said.";
        return setState({ kind: "error", message });
      }
      onText(data.text.trim());
      setState({ kind: "done", unsure: data.unsure === true });
    } catch {
      if (!controller.signal.aborted) setState({ kind: "error", message: "Couldn't reach BriefReady's server. Check your connection, or type what the client said." });
    } finally {
      running.current = null;
      if (input.current) input.current.value = "";
    }
  }

  const busy = state.kind === "busy";
  return <div className={`voice${over ? " is-over" : ""}`}
    onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
    onDragLeave={() => setOver(false)}
    onDrop={(e) => { e.preventDefault(); setOver(false); void use(e.dataTransfer.files[0]); }}>
    <input ref={input} id={id} type="file" className="visually-hidden" accept={AUDIO_ACCEPT} disabled={busy || disabled}
      aria-describedby={`${id}-note`} onChange={(e) => void use(e.target.files?.[0])} />
    <div className="voice-row">
      <label htmlFor={id} className="btn btn-secondary" aria-disabled={busy || disabled}>{busy ? "Writing it down…" : "Add a voice note"}</label>
      {busy && <button type="button" className="btn btn-quiet" onClick={() => { running.current?.abort(); setState({ kind: "idle" }); }}>Stop</button>}
      <span className="group-note" id={`${id}-note`}>Hindi, English or Hinglish. Drop a WhatsApp .ogg, .mp3, .m4a or .wav here, up to 4 MB. The recording goes to Groq as it is: names can&apos;t be masked in audio.</span>
    </div>
    <p role="status" className={state.kind === "error" ? "voice-error" : state.kind === "done" ? "voice-done" : undefined}>
      {state.kind === "error" ? state.message : state.kind === "done"
        ? (state.unsure ? "Parts of this recording were hard to hear. " : "") + "Transcript added to the message. Listen again and fix names, numbers and dates before you check it."
        : ""}
    </p>
    {url && !busy && <audio controls src={url} aria-label="The voice note you added" />}
  </div>;
}

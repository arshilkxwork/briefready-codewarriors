"use client";
import CopyButton from "./CopyButton";
import Corrections from "./Corrections";

import { useEffect, useRef, useState } from "react";
import { speechWarnings } from "@/lib/speechReview";
import { AUDIO_ACCEPT, checkAudio } from "@/lib/audio";
import { clock, corrections, type Moment, type Recording } from "@/lib/evidence";
import { MAX_TRANSCRIPT, takeTranscriptReply, transcriptPath } from "@/lib/transcriptLink";
import type { Cue } from "@/lib/transcribe";
import { forgetVoice, keepAudio, keepState, readVoice, type VoiceState } from "@/lib/voiceStore";

type Note = { file: File; url: string };
type Transcript = NonNullable<VoiceState["review"]>;

// A computer voice reading an invented request. docs/voice-checks.md says how it was made.
const SAMPLE = "/sample-voice-note.mp3";

export type Playback = Recording & { play: (start:number)=>void };

// Plays the moment one decision was said.
export function Replay({ moment, play }: { moment: Moment; play: Playback["play"] }) {
  return <button type="button" className="link-btn replay" onClick={()=>play(moment.start)}>
    Replay {clock(moment.start)} in the voice note{moment.corrected && " · corrected in the transcript"}</button>;
}

export default function VoiceNote({ id, disabled, sample = false, onText, onPlayback }: { sample?: boolean; onPlayback?: (p: Playback | null)=>void; id: string; disabled?: boolean; onText: (text: string, before: string) => void }) {
  const [note,setNote] = useState<Note | null>(null);
  const [review,setReview] = useState<Transcript | null>(null);
  const [detailsChecked,setDetailsChecked] = useState(false);
  const [added,setAdded] = useState(false);
  // The text already in the request, so a later correction replaces it.
  const [used,setUsed] = useState("");
  const [language,setLanguage] = useState("auto");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [over,setOver] = useState(false);
  const [isSample,setIsSample] = useState(false);
  const [tooBig,setTooBig] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const running = useRef<AbortController | null>(null);
  const selection = useRef(0);
  useEffect(() => () => { if (note) URL.revokeObjectURL(note.url); }, [note]);
  const report = useRef(onPlayback);
  useEffect(() => { report.current = onPlayback; });
  // Without the player there is nothing left to replay.
  useEffect(() => () => { selection.current++; running.current?.abort(); report.current?.(null); }, []);

  // A refresh brings back the recording, the transcript and its links to the decisions.
  useEffect(() => {
    const kept = readVoice(id);
    if (!kept) return;
    const { review, used } = kept.state;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from sessionStorage
    setNote({file:kept.file, url:URL.createObjectURL(kept.file)});
    setLanguage(kept.state.language);
    setIsSample(kept.state.isSample);
    setReview(review);
    setAdded(kept.state.added);
    setUsed(used);
    if (review && used) report.current?.({transcript:used, cues:review.cues, play});
  }, [id]);
  useEffect(() => {
    if (note && !tooBig) keepState(id, {language, isSample, review, added, used});
  }, [id, note, tooBig, language, isSample, review, added, used]);

  function discard() {
    selection.current++;
    running.current?.abort();
    running.current = null;
    setDetailsChecked(false);
    setNote(null);
    onPlayback?.(null);
    setReview(null);
    setAdded(false);
    setUsed("");
    setBusy(false);
    setError("");
    setIsSample(false);
    setTooBig(false);
    forgetVoice(id);
  }

  function open(file: File) {
    const current = selection.current;
    setNote({file, url:URL.createObjectURL(file)});
    void keepAudio(id, file, ()=>selection.current === current).then(kept=>{
      if (kept || selection.current !== current) return;
      forgetVoice(id);
      setTooBig(true);
    });
  }

  async function choose(file?: File) {
    if (!file || disabled || running.current) return;
    discard();
    const current = selection.current;
    try {
      const checked = checkAudio(file.size, new Uint8Array(await file.slice(0,16).arrayBuffer()));
      if (selection.current !== current) return;
      if (!checked.ok) return setError(checked.message);
      open(file);
    } catch {
      if (selection.current === current) setError("Could not read the recording. Choose it again.");
    }
  }

  async function trySample() {
    discard();
    const current = selection.current;
    try {
      const res = await fetch(SAMPLE);
      if (!res.ok) throw new Error();
      const file = new File([await res.blob()], "sample-voice-note.mp3", { type: "audio/mpeg" });
      if (selection.current !== current) return;
      setLanguage("en");
      setIsSample(true);
      open(file);
    } catch {
      if (selection.current === current) setError("Couldn't load the sample. Check your connection and try again.");
    }
  }

  async function transcribe() {
    if (!note || disabled || running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/transcribe", {
        method:"POST", headers:{"Content-Type":"application/octet-stream","X-Speech-Language":language},
        body:note.file, signal:AbortSignal.any([controller.signal,AbortSignal.timeout(55_000)]),
      });
      const data = await res.json().catch(()=>null);
      if (controller.signal.aborted) return;
      if (!res.ok || typeof data?.text !== "string" || !data.text.trim()) {
        return setError(typeof data?.error?.message === "string" ? data.error.message :
          res.status === 429 ? "Too many recordings. Wait a minute and try again." : "Transcription failed. Type or paste the request instead.");
      }
      const cues = Array.isArray(data.cues) ? data.cues.filter((c:Cue) =>
        typeof c?.text === "string" && Number.isFinite(c.start) && c.start >= 0 && c.end > c.start) : [];
      setReview({heard:data.text.trim(), text:data.text.trim(), cues, unsure:data.unsure === true, fromClient:false});
    } catch {
      if (!controller.signal.aborted) setError("Couldn't reach BriefReady's server. You can still type or paste what the client said.");
    } finally {
      if (running.current === controller) { running.current = null; setBusy(false); }
    }
  }

  // A reply from the client's page replaces the text, wherever it was pasted.
  function edit(value: string) {
    if (!review) return;
    setDetailsChecked(false);
    const reply = takeTranscriptReply(value);
    setReview({...review, text:reply ?? value, fromClient:reply !== null});
  }

  function play(start:number) {
    const player = audio.current;
    if (!player) return;
    player.currentTime = start;
    void player.play().catch(()=>setError("Use the audio controls to replay this recording."));
  }

  // The provider missed amounts and exclusions even at high confidence.
  const verifyDetails = review && /[\u0900-\u097f]/.test(review.heard) && !review.fromClient;
  const path = review && transcriptPath(review.text);
  return <div className={over ? "voice is-over" : "voice"}
    onDragOver={e=>{ if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
    onDragLeave={()=>setOver(false)}
    onDrop={e=>{e.preventDefault();setOver(false);void choose(e.dataTransfer.files[0]);}}>
    <input id={id} type="file" className="visually-hidden" accept={AUDIO_ACCEPT} disabled={busy || disabled}
      aria-describedby={id+"-note"} onChange={e=>{void choose(e.target.files?.[0]); e.target.value="";}}/>
    <div className="voice-row">
      <label htmlFor={id} className="btn btn-secondary" aria-disabled={busy || disabled}>Add a voice note</label>
      {sample && !note && <button type="button" className="btn btn-secondary" disabled={disabled} onClick={()=>void trySample()}>Try a sample recording</button>}
      <span className="group-note" id={id+"-note"}>Hindi, English or Hinglish. Drop a WhatsApp .ogg, .mp3, .m4a or .wav here, up to 4 MB.</span>
    </div>
    {note && <>
      <audio ref={audio} controls src={note.url} aria-label={isSample ? "The sample recording" : "The voice note you added"}/>
      {tooBig && <p className="group-note">This recording is too big to survive a refresh. Add its text to your message before you leave this page.</p>}
      {!review && <div className="voice-row">
        <p>{isSample ? "This is a computer voice reading an invented request, so nobody's permission is needed. Groq receives the recording."
          : "Only continue with the speaker's permission. Groq receives the entire recording, including names."}</p>
        <span className="group-note" id={id+"-caution"}>Hindi and Hinglish can lose numbers or reverse a “no”. Check the wording against the audio or ask the client to correct it.</span>
        <label>Spoken language <select aria-describedby={id+"-caution"} value={language} disabled={busy} onChange={e=>setLanguage(e.target.value)}>
          <option value="auto">Auto-detect</option><option value="hi">Hindi or Hinglish</option><option value="en">English</option>
        </select></label>
        <button type="button" className="btn btn-secondary" onClick={()=>void transcribe()} disabled={busy || disabled}>
          {busy ? "Transcribing…" : isSample ? "Transcribe the sample" : "I have permission, transcribe"}</button>
      </div>}
      {review && <>
        <p className="voice-done" role="status">{review.unsure && "Parts were hard to hear. "}
          {!added && (language === "hi" || /[\u0900-\u097f]/.test(review.heard)) && "Check Hindi and English words against the audio, especially नहीं, मत and amounts in rupees. "}
          {added ? review.fromClient ? "Added the text your client sent back." : "Reviewed transcript added." : "Replay the recording before adding this text. Check every “no”, page count, amount, currency and date. Even a clear-sounding transcript can be wrong."}</p>
        {review.cues.length > 0 && <div aria-label="Original spoken evidence" className="voice-evidence">
          {review.cues.map((c,i)=><button key={i} type="button" className="link-btn voice-cue" onClick={()=>play(c.start)}>
            Play {clock(c.start)} · {c.text}</button>)}
        </div>}
        {added ? <button type="button" className="btn btn-secondary" disabled={disabled} onClick={()=>{setDetailsChecked(false);setAdded(false);}}>Correct the transcript</button> : <>
          <label>Review transcript<textarea rows={4} maxLength={MAX_TRANSCRIPT} value={review.text}
            onPaste={e=>{ const pasted = e.clipboardData.getData("text"); if (takeTranscriptReply(pasted)) { e.preventDefault(); edit(pasted); } }}
            onChange={e=>edit(e.target.value)}/></label>
          {speechWarnings(review.text).map(warning => <p className="unread" role="status" key={warning}>{warning}</p>)}
          <Corrections list={corrections(review.heard, review.text)}/>
          {review.fromClient && <p className="group-note" role="status">This is the text your client sent back.</p>}
          {review.text.trim() && <div className="ask-client">
            <strong>Not sure about a word? Ask the client</strong>
            {path ? <>
              <p>They correct the words on their own page and send you a reply. Paste it into the box above. Send this only to the client.</p>
              <div className="row-actions">
                <CopyButton key={path} label="Copy link for the client" getText={()=>window.location.origin + path}/>
                <a href={path} target="_blank" rel="noreferrer">Open the client&apos;s page</a>
              </div>
            </> : <>
              <p>This transcript is too long for a link. Send the text to the client, then paste their corrections into the box above.</p>
              <CopyButton label="Copy transcript as text" getText={()=>`Please check this voice-note transcript, especially quantities, currency, dates and exclusions. Reply with the corrected text if anything is wrong.\n\n${review.text.trim()}`}/>
            </>}
          </div>}
          {verifyDetails && <p><label><input type="checkbox" checked={detailsChecked}
            onChange={e=>setDetailsChecked(e.target.checked)}/> I checked the numbers and exclusions against the recording.</label></p>}
          <button className="btn btn-primary" type="button" disabled={disabled || !review.text.trim() || (!!verifyDetails && !detailsChecked)}
            onClick={()=>{
              const text = review.text.trim();
              onPlayback?.({transcript:text, cues:review.cues, play});
              onText(text, used);
              setUsed(text);
              setAdded(true);
            }}>Use reviewed transcript</button>
        </>}
      </>}
      <button className="btn btn-quiet" type="button" onClick={discard}>{busy ? "Stop" : "Discard recording"}</button>
    </>}
    {error && <p role="alert" className="voice-error">{error}</p>}
  </div>;
}

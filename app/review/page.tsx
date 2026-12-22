"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readReview } from "@/lib/share";
import CopyButton from "../components/CopyButton";
import "./review.css";

export default function ClientPage() {
  const [lines,setLines] = useState<string[] | null>(null);
  const [answers,setAnswers] = useState<Record<number,string>>({});
  const [note,setNote] = useState("");
  useEffect(() => {
    function read() {
      setLines(readReview(window.location.hash));
      setAnswers({});
      setNote("");
    }
    read();
    window.addEventListener("hashchange",read);
    return () => window.removeEventListener("hashchange",read);
  },[]);
  if (!lines) return <main className="page">Opening review…</main>;
  if (!lines.length) return <main className="page shared-review">
    <strong>BriefReady · Client review</strong>
    <h1>This link is incomplete</h1>
    <p>Part of it may have been cut off when it was copied. Ask the sender for a fresh review link.</p>
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;
  const count = lines.filter((_,i)=>answers[i]).length;
  const reply = ["My scope review", ...lines.map((line,i)=> (i+1) + ". " + answers[i] + " · " + line), note.trim()].join("\n");
  return <main className="page shared-review">
    <strong>BriefReady · Client review</strong>
    <h1>What should go ahead?</h1>
    <p>These items came from a shared link. Verify them with the sender. Your choices stay here until you copy and send your reply.</p>
    {lines.map((line,i)=><fieldset className="step" key={i}>
      <legend>{i+1}. {line}</legend>
      <div className="row-actions">{["Approve","Change","Not sure"].map(choice=>
        <label key={choice}><input type="radio" name={"line"+i} checked={choice===answers[i]}
          onChange={()=>setAnswers(prev=>({...prev,[i]:choice}))}/> {choice}</label>)}</div>
    </fieldset>)}
    <label>Changes or questions<textarea maxLength={1200} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <p role="status">{count} of {lines.length} reviewed.{count < lines.length && " Answer every item to get your reply."}</p>
    {count===lines.length && <>
      <pre>{reply}</pre>
      <CopyButton variant="primary" label="Copy my reply" getText={()=>reply}/>
      <p>Paste this in your conversation. No message was sent automatically.</p>
    </>}
  </main>;
}

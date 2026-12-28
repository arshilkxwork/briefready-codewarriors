import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioKind, checkAudio, MAX_AUDIO_BYTES } from "../lib/audio";
import { readTranscript } from "../lib/transcribe";

const bytes = (s: string, size = 200) => { const b = new Uint8Array(size); [...s].forEach((c, i) => { b[i] = c.charCodeAt(0); }); return b; };
const OGG = bytes("OggS");
let ip = 0;
const send = (body: BodyInit | null, headers: Record<string, string> = {}) => POST(new Request("https://example.org/api/transcribe", {
  method: "POST", body, headers: { "content-type": "application/octet-stream", host: "example.org", "x-real-ip": `10.1.0.${ip}`, ...headers },
}));
const groq = vi.fn();
// The route also limits all addresses together, so each group of requests gets a fresh route.
let POST: typeof import("../app/api/transcribe/route").POST;
const freshRoute = async () => { vi.resetModules(); ({ POST } = await import("../app/api/transcribe/route")); };
beforeEach(async () => { ip++; groq.mockReset(); vi.stubEnv("GROQ_API_KEY", "test-key"); vi.stubGlobal("fetch", groq); await freshRoute(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const heard = (text: string) => Response.json({ text, segments: [{ text, no_speech_prob: 0.01, avg_logprob: -0.2 }] });

describe("audio files", () => {
  it("knows them by their content", () => {
    expect([bytes("OggS"), bytes("ID3"), bytes("\xff\xfb"), bytes("RIFF....WAVE"), bytes("....ftypM4A "), bytes("....ftypisom")].map(audioKind)).toEqual(["ogg", "mp3", "mp3", "wav", "m4a", "m4a"]);
    for (const other of ["\x89PNG", "%PDF-1.7", "PK\x03\x04", "\xff\xd8\xff", "RIFF....WEBP", "....ftypheic", "<html>", ""]) expect(audioKind(bytes(other))).toBeNull();
    expect(audioKind(new Uint8Array(3))).toBeNull();
  });
  it("refuses empty and oversized ones", () => {
    expect(checkAudio(0, OGG).ok).toBe(false);
    expect(checkAudio(MAX_AUDIO_BYTES + 1, OGG)).toMatchObject({ ok: false, message: expect.stringContaining("4 MB") });
    expect(checkAudio(MAX_AUDIO_BYTES, OGG).ok).toBe(true);
  });
});

describe("the voice note route", () => {
  it("sends one recording to the speech model and returns the words", async () => {
    groq.mockResolvedValue(heard(" Website chahiye, login nahi. "));
    const res = await send(OGG);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ text: "Website chahiye, login nahi.", model: "whisper-large-v3-turbo", unsure: false });
    const [url, options] = groq.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect(options).toMatchObject({ redirect: "error", headers: { Authorization: "Bearer test-key" } });
    expect(options.body.get("model")).toBe("whisper-large-v3-turbo");
    expect(options.body.get("file")).toMatchObject({ name: "voice-note.ogg", size: 200 });
  });
  it("stops bad uploads before they reach the speech service", async () => {
    expect((await send(OGG, { origin: "https://other.org" })).status).toBe(403);
    expect((await send("{}", { "content-type": "application/json" })).status).toBe(415);
    expect((await send(null)).status).toBe(400);
    expect((await send(bytes("%PDF-1.7"))).status).toBe(400);
    expect((await send(bytes("OggS", MAX_AUDIO_BYTES + 1))).status).toBe(413);
    expect((await send(OGG, { "content-length": "99999999" })).status).toBe(413);
    expect(groq).not.toHaveBeenCalled();
  });
  it("explains each failure without passing on the provider's text", async () => {
    for (const [reply, status, code] of [
      [new Response("secret detail", { status: 401 }), 503, "not_configured"], [new Response("", { status: 429, headers: { "retry-after": "7" } }), 429, "rate_limited"],
      [new Response("secret detail", { status: 500 }), 502, "provider_error"], [new Response("not json"), 502, "provider_error"],
      [new Response("", { status: 400 }), 422, "bad_audio"], [heard(""), 422, "no_speech"],
    ] as const) {
      await freshRoute();
      groq.mockResolvedValueOnce(reply);
      const res = await send(OGG);
      const body = await res.text();
      expect([res.status, JSON.parse(body).error.code]).toEqual([status, code]);
      expect(body).not.toContain("secret detail");
    }
    groq.mockRejectedValueOnce(new TypeError("fetch failed"));
    await freshRoute();
    expect((await send(OGG)).status).toBe(502);
    await freshRoute();
    vi.stubEnv("GROQ_API_KEY", "");
    expect((await send(OGG)).status).toBe(503);
  });
  it("limits one address to three a minute", async () => {
    groq.mockImplementation(async () => heard("ok"));
    for (let i = 0; i < 3; i++) expect((await send(OGG)).status).toBe(200);
    const res = await send(OGG);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(groq).toHaveBeenCalledTimes(3);
  });
  it("limits everyone together to eight a minute, to protect the shared allowance", async () => {
    groq.mockImplementation(async () => heard("ok"));
    for (let i = 0; i < 8; i++) { ip++; expect((await send(OGG)).status).toBe(200); }
    ip++;
    expect((await send(OGG)).status).toBe(429);
  });
});

it("drops words Whisper makes up over silence, and flags the ones it wasn't sure of", () => {
  const silent = { text: " Thank you.", no_speech_prob: 0.9, avg_logprob: -0.9 };
  expect(readTranscript({ text: "Thank you.", segments: [silent] }).text).toBe("");
  expect(readTranscript({ segments: [{ text: " Need a website.", no_speech_prob: 0.1, avg_logprob: -0.8 }, silent] })).toEqual({ text: "Need a website.", unsure: true });
  expect(readTranscript({ text: "Need a site." })).toEqual({ text: "Need a site.", unsure: false });
  expect(readTranscript({}).text).toBe("");
});

it("passes an explicit Hindi hint and returns timestamps only for audible speech", async () => {
  groq.mockResolvedValue(Response.json({segments:[
    {text:"वेबसाइट चाहिए।",start:0,end:1.2},
    {text:"Thank you.",start:1.2,end:2,no_speech_prob:0.95,avg_logprob:-1},
    {text:"No login.",start:2,end:3},
  ]}));
  const res = await send(OGG,{"x-speech-language":"hi"});
  expect(groq.mock.calls[0][1].body.get("language")).toBe("hi");
  expect(await res.json()).toMatchObject({text:"वेबसाइट चाहिए। No login.",cues:[
    {text:"वेबसाइट चाहिए।",start:0,end:1.2},{text:"No login.",start:2,end:3},
  ]});
});
it("keeps text but never offers invalid or incomplete time links",()=>{
  expect(readTranscript({segments:[{text:"OK",start:0,end:1},{text:"No login",start:3,end:2}]}))
    .toEqual({text:"OK No login",unsure:false});
});

// Text and times are what the live service returned on 27 December 2026.
it.each([
  ["ten seconds of silence", "Thank you.", 0, 29.98], ["the same with the Hindi setting", "झाल झाल", 0, 29.98], ["background noise", ".", 0, 6],
])("hears no speech in %s", (_, text, start, end) => {
  expect(readTranscript({ text, segments: [{ text, start, end, no_speech_prob: 0, avg_logprob: -0.2 }] }).text).toBe("");
});
it.each([["Thank you.", 0, 0.58], ["Thank you.", 0, 3.68], ["वेबसाइट चाहिए", 0, 2], ["Okay, bye.", 12, 19]])("keeps a real “%s”", (text, start, end) => {
  expect(readTranscript({ text, segments: [{ text, start, end }] })).toEqual({ text, unsure: false, cues: [{ text, start, end }] });
});
it("keeps the request and drops only the words made up over the silence after it", () => {
  const segments = [{ text: "Need a website.", start: 0, end: 2 }, { text: "Thank you.", start: 30, end: 59.98 }];
  expect(readTranscript({ segments })).toEqual({ text: "Need a website.", unsure: false, cues: [segments[0]] });
});
it("keeps a longer line with odd timing but says it was hard to hear", () => {
  expect(readTranscript({ segments: [{ text: "Need a five page website", start: 0, end: 29.98 }] })).toMatchObject({ text: "Need a five page website", unsure: true });
});
it("answers silence with a clear message, not a transcript", async () => {
  groq.mockResolvedValue(Response.json({ text: "Thank you.", segments: [{ text: "Thank you.", start: 0, end: 29.98 }] }));
  const res = await send(OGG);
  expect(res.status).toBe(422);
  expect((await res.json()).error).toMatchObject({ code: "no_speech", message: expect.stringContaining("No speech was heard") });
});

it("uses a single full multilingual model call for Hindi or Hinglish, even if confidence appears high", async () => {
  groq.mockResolvedValue(heard("वेबसाइट चाहिए।"));
  const res = await send(OGG, {"x-speech-language":"hi"});
  expect(groq).toHaveBeenCalledTimes(1);
  expect(groq.mock.calls[0][1].body.get("model")).toBe("whisper-large-v3");
  expect(await res.json()).toMatchObject({model:"whisper-large-v3",text:"वेबसाइट चाहिए।"});
});

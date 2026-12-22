import {it, expect, vi} from "vitest";
import {callModel} from "../lib/model";
import {POST} from "../app/api/analyze/route";
vi.mock("../lib/model",()=>({callModel:vi.fn()}));
const send = (body: string, headers={})=>POST(new Request("https://example.org/api/analyze", {
  method:"POST",headers:{"content-type":"application/json",host:"example.org", ...headers},body,
}));
it("blocks malformed, cross-site and oversized requests before provider access",async()=>{
  expect((await send("oops")).status).toBe(400);
  expect((await send("{}",{origin:"https://other.org"})).status).toBe(403);
  expect((await send("{}",{"content-type":"text/plain"})).status).toBe(415);
  expect((await send(JSON.stringify({text:"a".repeat(10001)}))).status).toBe(413);
  expect(callModel).not.toHaveBeenCalled();
});
it("masks before transport, checks the provider result and enforces a request limit",async()=>{
  vi.mocked(callModel).mockResolvedValue({ok:true, model:"test",usage:{},rejected:[],output:{items:[
    {field:"pages",value:"5",quote:"5 pages",proposedStatus:"Confirmed",polarity:"include",qualifier:"none",note:"",supersedes:[]}
  ]}});
  const req=()=>send(JSON.stringify({text:"Priya here. Need 5 pages minimum."}));
  const res=await req();
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect((await res.json()).items[0].qualifier).toBe("at_least");
  expect(vi.mocked(callModel).mock.calls[0][0]).not.toContain("Priya");
  for(let i=0;i<4;i++) expect((await req()).status).toBe(200);
  const limited=await req();
  expect(limited.status).toBe(429);
  expect(limited.headers.has("retry-after")).toBe(true);
  expect(callModel).toHaveBeenCalledTimes(5);
});

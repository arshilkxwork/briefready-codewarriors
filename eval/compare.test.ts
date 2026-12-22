import { expect, it, vi } from "vitest";
import { proposalLines } from "../lib/proposals";
import { POST } from "../app/api/analyze/route";
import { callModel } from "../lib/model";

vi.mock("../lib/model", () => ({callModel: vi.fn()}));
it("keeps proposals separate from the original commitments", () => {
  expect(proposalLines([
    {key:"pages", label:"Pages", value:"5", edited:false, itemIds:["1"]},
    {key:"budget", label:"Budget", value:"40k", edited:true, itemIds:[]},
  ],[{id:"2",text:"Include photography",edited:true}])).toEqual(["Budget · 40k","Include photography"]);
});
it("runs the masked baseline on demand without returning a checked draft", async () => {
  vi.mocked(callModel).mockResolvedValue({ok:true, model:"test",usage:{},rejected:[], output:{items:[
    { field:"budget", value:"50k", quote:"50k", qualifier:"none", polarity:"include", proposedStatus:"Confirmed", note:"",supersedes:[] },
  ]}});
  const response = await POST(new Request("https://example.org/api/analyze", {
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({text:"Priya here. Need a website under 50k",mode:"baseline"}),
  }));
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({model:"test",lines:["Budget · Confirmed · 50k"],invented:[]});
  expect(callModel).toHaveBeenCalledWith(expect.not.stringContaining("Priya"),expect.objectContaining({mode:"baseline"}));
});

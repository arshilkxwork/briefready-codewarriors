import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

const read = (text: string) => localAnalysis(text).items.map((i) => `${i.status} ${i.polarity === "exclude" ? "no " : ""}${i.value}`);

it("keeps the kind of payment the client refused", () => {
  expect(read("We want an ecommerce store for sarees, COD must, no wallet payments.")).toEqual(["Confirmed ecommerce store", "Confirmed COD", "Confirmed no wallet payments"]);
  expect(read("Need a website. Card payments, but no EMI payments.")).toEqual(["Confirmed website", "Confirmed Card payments", "Confirmed no EMI payments"]);
  expect(read("Need a website. No payments.")).toEqual(["Confirmed website", "Confirmed no payments"]);
});
it("doesn't promise work another service already does", () => {
  expect(read("Need site for restaurant. Swiggy handles our orders so no ordering needed, just menu.")).toEqual(["Confirmed site", "Unclear orders", "Confirmed no ordering", "Confirmed menu"]);
  expect(read("Need an app that handles our orders.")).toEqual(["Confirmed app", "Confirmed orders"]);
});
it("reads a ready logo as something the client has", () => {
  expect(read("I need a website with 4 pages. Logo ready. Launch 1st Feb pakka.")).toContain("Unclear Logo");
  expect(read("I need 4 pages. Logo is ready.")).toContain("Unclear Logo");
  expect(read("Need a website. Need the logo ready by Friday.")).toContain("Confirmed logo");
});
it("leaves a wish for later open", () => {
  expect(read("No app, only website. Actually an app would also be nice but later.")).toContain("Unclear app");
  for (const wish of ["A blog would also be great.", "A blog would also be nice but we need login.", "A blog but later.", "blog lekin baad mein.", "Also a blog but not now."]) {
    expect(read("Need a website. " + wish), wish).toContain("Unclear blog");
  }
  expect(read("Need a website. A blog but we also need login.")).toEqual(["Confirmed website", "Confirmed blog", "Confirmed login"]);
});

import { readAnswers, stamp } from "@/lib/approval";
import CopyButton from "./CopyButton";

const SAID: [string, string][] = [["Approve", "approved"], ["Change", "to change"], ["Not sure", "not sure"]];

// Signed client replies added to this brief, oldest first.
export default function Approvals({ records }: { records: string[] }) {
  if (!records.length) return null;
  return <section>
    <h3>Client approvals on record</h3>
    <ul className="approvals">{records.map((record) => {
      const { rows, name, receipt } = readAnswers(record);
      const counts = SAID.map(([choice, said]) => [rows.filter((r) => r.choice === choice).length, said] as const).filter(([n]) => n > 0);
      return receipt && <li key={record}>
        <span><strong>Version {receipt.version}</strong> · {stamp(receipt.at)}{name && ` · “${name}” (name as typed)`} · {counts.map(([n, said]) => `${n} ${said}`).join(", ")}</span>{" "}
        <CopyButton label="Copy record" getText={() => record} />
      </li>;
    })}</ul>
    <p className="group-note">Every copy, download and PDF of the brief includes them word for word. Either side can check one on the <a href="/receipt" target="_blank">receipt page</a>.</p>
  </section>;
}

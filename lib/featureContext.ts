// Keep a feature and its audience together without copying arbitrary client
// text (names, email addresses, or the next request) into a review link.
const ROLE = String.raw`(?:admins?|administrators?|staff|members?|customers?|clients?|users?|guests?|employees?|managers?|vendors?|teachers?|students?|sellers?|buyers?)`;
const GROUP = String.raw`(?:the |our )?` + ROLE + "(?: (?:and|&) " + ROLE + ")?";
const SUFFIX = new RegExp("^(?: (?:only |just |exclusively )?for " + GROUP + "(?: only)?| sirf " + GROUP + " ke liye)(?= *(?:[.!?;\\n]|$|and (?:a |an )?(?:gallery|blog|login|checkout|booking|contact form)\\b))", "i");
const PREFIX = new RegExp("\\b" + ROLE + "[- ]only $", "i");
const OLD = /\b(?:old|previous|earlier|former|original|legacy) (?:web ?site|site|app|version|portal)\b/i;
const NEGATED_REMOVAL = /(?:\b(?:not|never|dont|didnt|havent)|n['’]t) (?:really )?(?:(?:want|need|agreed?|decided?|plan|intend) to|to) (?:drop|remove|delete|skip|avoid|exclude|leave out|get rid of|cancel|scrap|ditch)(?: the| a| an)? $/i;

export function featureContext(before: string, after: string) {
  const pre = before.slice(-180).split(/[.!?;,\n]|\b(?:but|now|instead)\b/i).pop() ?? "";
  const post = after.slice(0,180);
  const issue = /^ (?:page )?(?:issues?|bugs?|problems?|errors?)\b/i.exec(post)?.[0];
  if (issue) {
    return {rule:"issue-object", suffix:issue, reason:"Confirm what to do about the problem separately from the feature"};
  }
  const listLead = before.slice(-180).split(/[.!?;\n]/).pop() ?? "";
  const lead = listLead.replace(/(?:\b(?:login|gallery|blog|checkout|booking|contact form|payments?)\s*(?:,|and|or|aur)\s*)+$/i, "");
  if (NEGATED_REMOVAL.test(lead.replace(/\s+/g," "))) {
    return {rule:"removal-negated", reason:"The client questioned removing this. Check whether to keep it"};
  }
  // Propagate history across a list, stopping at a new instruction.
  const tail = post.replace(/^(?:\s*(?:,|and|or|aur)\s+(?:a |the )?(?:login|gallery|blog|checkout|booking|contact form|payments?)\b)+/i, "");
  if ((OLD.test(lead) && /\b(?:had|included|used|supported|offered|featured) (?:a |the )?$/i.test(lead))
    || /^ (?:was |existed |used to be )?(?:on|in|part of) (?:our |my |the )?(?:old|previous|earlier|former|original|legacy) (?:web ?site|site|app|version|portal)\b/i.test(tail)) {
    return {rule:"background", reason:"This describes the previous project. Check whether it carries over"};
  }
  const prefix = PREFIX.exec(pre)?.[0];
  const suffix = SUFFIX.exec(post)?.[0];
  if (prefix || suffix || /^ (?:(?:only|just|exclusively) for |for [\w -]{1,48} only\b|sirf )/i.test(post)
    || /\b(?:only [\w -]{1,35} (?:can|should|may|must) (?:have |use )?|[\w-]+-only )$/i.test(pre)) {
    return {rule:prefix || suffix ? "audience" : "check-audience", prefix, suffix,
      reason:"Check who this feature is for before including it"};
  }
  return null;
}

// A joined negative can reverse a decision. Never rewrite the client's words
// or infer an amount from an isolated number.
const joinedNegative = /(?:^|[\s,।])((?:मत|नहीं)(?:लग|जोड़|जोड|रख|बना|कर|डाल|चाह)[\p{L}\p{M}]*)/u;
export function possibleNegation(text:string) {
  return joinedNegative.exec(text)?.[1];
}

export function speechWarnings(text:string) {
  const warnings:string[] = [];
  const joined = possibleNegation(text);
  if (joined) warnings.push(`“${joined}” may contain a negative. Replay it and separate the words before deciding what to include.`);
  const count = /(?:^|\s)(साथ\s+पेज[\p{M}\p{L}]*)/u.exec(text);
  if (count) warnings.push(`“${count[1]}” has no clear page count. Check the number against the recording.`);
  return warnings;
}

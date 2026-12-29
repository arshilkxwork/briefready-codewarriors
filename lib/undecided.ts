// Has the client settled this item? "We have yet to decide on a blog", "a blog, but it
// isn't a requirement" and "if it is inexpensive, add a blog" all leave it open. The known
// ways of saying so are listed by kind. A "not" that none of them explains also leaves the
// item open, so wording nobody thought of becomes a question and never a confirmation.

const NOT = String.raw`(?:\b(?:not|never|cannot|dont|isnt|arent|wasnt|havent|hasnt|wont|cant)|n['’]t)`;
const ADVERB = String.raw`(?:(?:yet|fully|quite|really|totally|entirely|completely|even|been|actually|still|formally|officially|currently|exactly|strictly|absolutely|very|so|too|that|super|all|100%)\s+)*`;
// Customers and admins who approve or confirm things are using the product.
const NOT_USERS = String.raw`(?!(?:[\w'’-]+\s+){0,3}(?:customers?|users?|visitors?|buyers?|sellers?|admins?|members?|guests?|patients?|students?|drivers?|vendors?|orders?|payments?|bookings?|appointments?)\b)`;
const YES_FROM = String.raw`(?:approv\w+|sign(?:ed|s|ing)?[\s-]?offs?|go[\s-]?ahead|green[\s-]?light\w*|blessing|permission|nod)`;

const UNDECIDED = [
  String.raw`\b(?:yet|still|need|needs|have|has|got|remains?)\s+to\s+(?:be\s+)?(?:decid|finali[sz]|confirm|agree|approv|choos|chosen|settl|discuss|determin|think|consider|figure|weigh|evaluat|work\s+out|sign)\w*`,
  String.raw`\bstill\s+(?:being\s+)?(?:decid|debat|discuss|think|consider|figur|weigh|evaluat|work(?:ing)?\s+out|undecided|open|unsure|tentative|talking)\w*`,
  String.raw`\b(?:under|up\s+for)\s+(?:discussion|review|consideration|debate|evaluation)\b`,
  String.raw`${NOT}\s+${ADVERB}(?:finali[sz]ed?|settled?|confirmed?|decided?|certain|sure|agreed?|approved|convinced|locked|committed|sold\s+on|final|set\s+in\s+stone|made\s+up\s+(?:my|our)\s+minds?)\b`,
  String.raw`\b(?:up\s+in\s+the\s+air|on\s+the\s+fence|(?:in|of)\s+two\s+minds|undecided|unsure|uncertain|unconfirmed|unclear|unresolved|tentative(?:ly)?|provisional(?:ly)?|hesitant|reluctant|s[ck]eptical|doubtful|tbc|open\s+question|question\s+mark|jury(?:['’]s|\s+is)\s+(?:still\s+)?out)\b`,
  String.raw`(?<!\b(?:no|without|without\s+a)\s)\bdoubt\b(?=\s+(?:we|i|if|that|whether|the|a|about)\b)|\bdoubts\s+(?:about|over|on)\b|\btorn\s+(?:on|about|over|between)\b`,
  String.raw`\bto\s+be\s+(?:decided|confirmed|discussed|finali[sz]ed|determined|agreed)\b`,
  String.raw`\b(?:chang(?:e|ed|ing)|making\s+up)\s+(?:my|our)\s+minds?\b(?!\s+and\b)`,
  String.raw`\b(?:board|team|committee|partners?|directors?|members?|owners?|management|we|they)\s+(?:(?:will|still|must|have\s+to|need\s+to)\s+)?votes?\s+on\b`,
  String.raw`\bno\s+(?:final\s+|firm\s+|clear\s+)?decision\b|\bdecision\s+(?:is\s+)?(?:pending|awaited)\b`,
  String.raw`\b(?:let|get\s+back\s+to)\s+you\s+(?:know\s+)?(?:about|on|whether|if|regarding)\b`,
  String.raw`(?:\b(?:will|let['’]?s|(?:we|i)\s+should|can\s+we|could\s+we|shall\s+we|need\s+to|want\s+to|have\s+to)|\b(?:we|i)['’]ll)\s+(?:then\s+|first\s+|just\s+)?(?:decide|discuss|talk\s+about|think|see\s+(?:about|if|whether|how)|figure)\b`,
  String.raw`\b(?:sochna|decide\s+karna|discuss\s+karna)\s+(?:hai|hoga|padega)\b|\b(?:confirm|final|pakka|decide|tay)\s+(?:nahi|nhi|nahin)\b`,
];

const NEEDS_A_YES = [
  String.raw`\b(?:await(?:ing|s)?|pending|wait(?:ing)?\s+(?:on|for)|subject\s+to|depend(?:s|ing|ent)?\s+(?:on|upon)|conditional\s+(?:on|upon)|contingent\s+(?:on|upon)|until|till)\s+(?:[\w'’-]+\s+){0,5}?(?:${YES_FROM}|consent|clearance|confirmation|decision|verdict|feedback|answer|reply|yes)\b`,
  String.raw`\b(?:needs?|requires?|without)\s+(?:[\w'’-]+\s+){0,4}?${YES_FROM}`,
  String.raw`\b(?:is|are|still)\s+(?:still\s+)?pending\b`,
  String.raw`\b(?:once|if|after|until|till|unless|provided|assuming|as\s+long\s+as|as\s+soon\s+as|only\s+when)\s+${NOT_USERS}(?:[\w'’-]+\s+){0,5}?(?:approves?|approved|agrees?|agreed|signs?\s+(?:it\s+)?off|signed\s+(?:it\s+)?off|says?\s+(?:yes|ok(?:ay)?|so)|gives?\s+(?:the|a|his|her|their|us)|confirms?|okays|allows?|permits?|decides?|(?:is|are)\s+(?:ok|okay|happy|fine|on\s+board)|likes?\s+(?:it|the\s+idea))\b`,
  String.raw`\b(?:has|have|needs?|must|should|will|wants?)\s+(?:first\s+)?(?:to\s+)?(?:first\s+)?(?:approve|sign\s+off|okay)\b`,
  String.raw`\b(?:approve|confirm)\s+(?:kar(?:enge|ega|egi|ne|de|do|dega|dein)\w*|ho(?:ne|ga|gi|te))\b|\bget\s+(?:[\w'’-]+\s+){1,5}(?:approved|signed\s+off)\b|\bpermission\s+(?:lena|leni|chahiye)\b`,
];

const OPTIONAL = [
  String.raw`${NOT}\s+${ADVERB}(?:(?:a|an|our|the|of)\s+)?${ADVERB}(?:(?:hard|strict|top|big|high|huge|real|main)\s+)?(?:requirements?|must(?:[\s-]haves?)?|mandatory|essential|critical|crucial|priority|necessity|deal[\s-]?breaker|important|importance|compulsory|vital|urgent|obligatory|deal)\b`,
  String.raw`\b(?:would|could|might|will|['’]d)\s+(?:also\s+|really\s+|just\s+|only\s+)?be\s+(?:a\s+|an\s+)?(?:(?:nice|big|real|added|great|small)\s+)?(?:bonus|plus|helpful|useful|handy|lovely|ideal|fantastic|wonderful|amazing|sweet|welcome|advantage|fun|extra|nice|good|great)\b`,
  String.raw`\b(?:is|are|as|be|just|only)\s+(?:just\s+|only\s+|simply\s+|more\s+of\s+)*(?:a|an)\s+(?:(?:nice|big|real|added|small)\s+)?(?:bonus|plus|nice[\s-]to[\s-]have|luxury|afterthought|wish|optional\s+\w+)\b|['’]s\s+(?:just\s+|only\s+)*(?:a|an)\s+(?:bonus|plus|nice[\s-]to[\s-]have|luxury|afterthought)\b`,
  String.raw`\b(?:good|great|nice|lovely|cool)\s+to\s+have\b|\bideally\b|\b(?:low|lower|lowest|least)\s+priority\b|\boptional(?:ly)?\b(?<!\bnot\s+optional)`,
  String.raw`\b(?:can|could|will|would|happy\s+to|fine\s+to|ok(?:ay)?\s+to)\s+(?:also\s+|probably\s+|easily\s+)?(?:live|manage|launch|survive|do|go|cope|start)\s+without\b`,
  String.raw`${NOT}\s+${ADVERB}(?:keen|fussed|bothered|crazy|a\s+(?:big\s+|huge\s+)?fan|in\s+love|excited|attached)\b`,
  String.raw`\b(?:leaning|toying|playing\s+with|tempted|mulling|exploring|floating|debating|weighing)\b|\b(?:we|i|they|you)\s+may\b`,
  String.raw`(?<!${NOT}\s+)\b(?:hold|park|pause|postpone|defer|shelve|put\s+off|push\s+back)\s+(?:on\s+)?(?:the|that|this|our|any|on|it)\b`,
  String.raw`\b(?:after|post)[\s-](?:the\s+)?(?:launch|go[\s-]?live)\b|\b(?:some|an)other\s+(?:time|day|phase)\b|\b(?:next|second|later|future|following)\s+(?:phase|version|stage|release|round|iteration)\b|\b(?:version|stage|phase|round)\s+(?:2|two)\b|\bv2\b|\bcan\s+wait\b`,
  String.raw`\b(?:hold(?:ing)?|held)\s+(?:fire|off)\b|\brevisit(?:ing)?\b|\bsqueeze\s+in\b|\btreat\b.*\bas\s+(?:open|optional|tentative)\b|\b(?:give|need)\s+(?:me|us)?\s*(?:a\s+)?(?:few|couple\s+of|some|more|\d+)\s+(?:more\s+)?(?:days?|weeks?|time)\s+(?:on|for|about|to\s+think)\b|\bquestion\s+(?:with|to|for)\s+(?:me|us|my|our)\b`,
  String.raw`\bwish\s*-?list\b|\bpencil(?:led)?\s+in\b|\bquote\s+(?:me|us)\b|\b(?:will|to|going\s+to)\s+vote\s+on\b|\b(?:will|to|['’]ll|yet\s+to|still)\s+finali[sz]e\b|\b(?:been|just)\s+thinking\b|\b(?:would|might|may)\s+(?:also\s+)?like\s+to\s+see\b(?<!\b(?:we|i)\s+would\s+(?:also\s+)?like\s+to\s+see)`,
  String.raw`\bno\s+(?:pressure|big\s+deal|obligation|biggie)\b`,
  String.raw`\bdepend(?:s|ing|ent)?\s+(?:on|upon)\b|\b(?:zaroori|zaruri|jaroori|jaruri|compulsory|mandatory|urgent)\s+(?:nahi|nhi|nahin)\b`,
];

// What a condition on the work is about. "If the visitor has an account" is how the product
// behaves; "if it is inexpensive" decides whether the work happens at all.
const OUR_SIDE = String.raw`(?:inexpensive|cheap\w*|affordable|free|costs?|pric\w+|budget\w*|money|cash|fund\w*|invest\w*|sponsor\w*|quick\w*|fast|easy|easily|simple|long|longer|delays?|late|possible|feasible|doable|viable|practical|fits?|extra|charg\w+|expensive|pricey|effort|difficult|hard|tough|complicated|manage|afford|worth|sense|room|scope|spare|left|time|reasonable|sasta|sasti|mehenga|mehnga|paisa|paise|approv\w+|agree\w*|allows?|permits?|bach\w*|sake)`;
const IF = String.raw`(?:only\s+if|if|agar|provided(?:\s+that)?|providing|assuming|as\s+long\s+as|so\s+long\s+as|in\s+case|unless|on\s+condition\s+that)`;
const CONDITION = [
  String.raw`(?<!\bno\s+problem\s+)\b${IF}\s+(?:[^.!?;,\n]{0,60}?\b)?${OUR_SIDE}\b`,
  String.raw`\b(?:if|as\s+long\s+as|provided|assuming)\s+(?:it|that|this)(?:['’]s|\s+(?:is|isn|does|doesn|can|won|stays|takes|works|keeps|only))`,
  String.raw`\b(?:when|once|after|until|till)\s+(?:we|i)(?:['’](?:ve|re|m))?\s+(?:finally\s+|actually\s+|can\s+)?(?:get|got|have|hire|raise|afford|grow|expand|win|sell|are|reach|start|earn|make)\b`,
  String.raw`\b(?:budget|time|money|funds|price|cost|space)\s+(?:permitting|allowing|permits|allows)\b|\bsubject\s+to\b|\bshould\s+(?:there\s+be|we\s+have|you\s+have|(?:the|our)\s+(?:budget|time|cost))\b`,
  String.raw`\b(?:sast[ai]|free|possible|time|budget)\s+(?:ho|hua|mila|hui)\s+to(?:h)?\b`,
];
const LEADING_IF_RE = new RegExp(String.raw`^\s*(?:(?:and|also|but|so|then|ok(?:ay)?|aur)[\s,]+)*((?:(?:budget|time|money|funds|price|cost|space)\s+(?:permitting|allowing)|${IF}|should\s+(?:the|there|our|we|you|it|time|money)|depending\s+on|once|after)\b[^.!?\n,]*),`, "i");
const OUR_SIDE_RE = new RegExp(String.raw`\b${OUR_SIDE}\b`, "i");
const PRODUCT_USE_RE = new RegExp(String.raw`^\s*\w+\s+(?!${NOT_USERS})|\b(?:someone|somebody|anyone|people|they|he|she|person|items?|products?|page|screen|form|internet|network|connection)\b`, "i");
const POLITE_IF_RE = /^(?:if|agar)\s+(?:(?:i|we)\s+(?:may|remember|recall|understand|am\s+not|are\s+not)|i['’]m\s+not|(?:we|i)(?:['’]re|\s+are)?\s+(?:want|wish|hope|plan|going)\s+to\b|you\s+(?:ask|want\s+my|look|see|need\s+(?:any|more))|you\s+(?:can|could|would|please|don['’]?t\s+mind)\s*$|not\b)/i;

const any = (parts: string[]) => new RegExp(parts.join("|"), "i");
// "We'll decide the budget next week" says when they decide, not that next week is in doubt.
const UNDECIDED_RE = any([...UNDECIDED.filter((p) => !p.includes("talk\\s+about")), NEEDS_A_YES[0], NEEDS_A_YES[2],
  String.raw`\b(?:if|as\s+long\s+as|provided|agar)\s+(?:(?:the|our|my|we|i|you|it)\s+)*(?:can\s+(?:afford|manage)|budget|money|funds|cost)\b`]);
const OPEN_RE = any([...UNDECIDED, ...NEEDS_A_YES, ...OPTIONAL, ...CONDITION]);
const LATER_REMARK_RE = any([...UNDECIDED, ...NEEDS_A_YES, ...OPTIONAL, String.raw`\bonly\s+if\b`]);

// "And we need a gallery" starts a request of its own.
const NEW_REQUEST_RE = /\b(?:and|so|then|plus|therefore|hence|aur)\s+(?:(?:we|i|please|also|now|just|definitely|really|do|must|you)\s+)*(?=(?:need|want|add|include|build|make|create|put|keep|require|have\s+to\s+have)\b)/gi;
const ENDS_RE = /[.!?;,\n।]|\s(?:but|however|although|though|lekin|magar|so|because|since|which|who|where|whose|while|that)\s/i;
const NAME = String.raw`(?!(?:is|are|was|were|isn|aren|if|once|only|provided|should|must|needs?|has|have|hasn|haven|can|could|will|would|may|might|for|on|in|at|by|with|to|from|as|after|until|unless|assuming|depending|pending|subject|not|later|add|want|include|build|please|but|though|we|i|it|that|this|chahiye|nahi|mat|hai|abhi)\b)[\p{L}\p{M}\p{N}-]+`;
// Lists are read word by word: one pattern for a whole list can split the same words in so
// many ways that a long message never finishes.
const LIST_WORDS_RE = new RegExp(String.raw`^(?:(?: ?, ?| )(?:&(?= )|${NAME}))+`, "iu");
const LAST_ENTRY_RE = new RegExp(String.raw`(?: ?, ?| )(?:and|or|aur|plus|&) (?:(?:a|an|the|our|some) )?${NAME}(?: ${NAME}){0,2}$`, "iu");
const LIST_VERB_RE = /^ (?:are|aren|were|have|haven|need|if|once|only|provided|assuming|depending|subject|pending|as long)\b/i;
const LIST_TAIL_RE = /(?: ?, ?(?:(?:and|or) )?| (?:and|or|aur) )(?:(?:a|an|the|our) )?$/i;
const LIST_ENTRY_RE = new RegExp(String.raw`^(?:(?:and|or) )?(?:(?:a|an|the|our) )?${NAME}(?: ${NAME}){0,2}$`, "iu");
const LIST_LEAD_RE = new RegExp(String.raw`\b(about|on|for|with|have|having|add|adding|include|including|want|need|of|between) (?:(?:a|an|the|our|some|whether) )*${NAME}(?: ${NAME}){0,2}$`, "iu");

// "[The blog], gallery and map are still under discussion": what is said after the list.
function afterList(after: string): string | null {
  const flat = after.replace(/\s+/g, " ");
  const words = LIST_WORDS_RE.exec(flat)?.[0] ?? "";
  const rest = flat.slice(words.length);
  return LIST_VERB_RE.test(rest) && LAST_ENTRY_RE.test(words) ? rest : null;
}

// "Unsure about a blog, gallery and [map]": the words up to "about".
function beforeList(before: string): string | null {
  const flat = before.replace(/\s+/g, " ");
  const tail = LIST_TAIL_RE.exec(flat);
  if (!tail) return null;
  const parts = flat.slice(0, tail.index).split(",");
  let i = parts.length - 1;
  while (i > 0 && LIST_ENTRY_RE.test(parts[i].trim())) i--;
  for (; i < parts.length; i++) {
    const lead = LIST_LEAD_RE.exec(parts[i].trimEnd());
    if (lead) return [...parts.slice(0, i), parts[i].slice(0, lead.index + lead[1].length)].join(",");
  }
  return null;
}
const LINKED_RE = /^\s*[,–—-]*\s*(?:(?=(?:[\w-]+\s+)?permitting\b)|(?:(?:but|though|although|however|yet|and|only|even\s+though|while)\s+)*(?=(?:(?:it|that|this|they|those|these)(?:['’]\w+)?|is|are|isn['’]t|aren['’]t|not|only|optional|still|just|no|if|once|provided|assuming|subject|pending|depending|as\s+long|tbd|tbc|maybe|can|could|would|again)\b|(?:we|i)(?:['’]\w+)?\s+[^.!?;,\n]*\b(?:it|that|one|them|sure|unsure|undecided|decided|without)\b))/i;
const NEXT_IS_ABOUT_IT_RE = /^\s*(?:(?:but|though|although|however|and|also)[\s,]+)*(?:it|that|this|they|these|those|both)(?:['’]\w+)?\b/i;
const FRAGMENT_RE = new RegExp(String.raw`^\s*(?:(?:but|though|and|well)[\s,]+)*(?:maybe|perhaps|optional|tentative|undecided|tbd|tbc|nice\s+to\s+have|not\s+(?:\w+\s+)?(?:sure|decided|final|finali[sz]ed|confirmed|urgent|a\s+must|mandatory|essential|important|a\s+priority)|still\s+(?:deciding|thinking|undecided|discussing)|no\s+decision|pending\s+approval|${IF}\s+[^,]*${OUR_SIDE}[^,]*|only\s+if\b[^,]*)(?:\s+(?:about|on)\s+(?:it|that|this))?(?:\s+(?:yet|though|now|for\s+now|honestly|really|either))*\s*$`, "i");

// These ask for the item in spite of the "not".
const WANTED_ANYWAY_RE = new RegExp([
  String.raw`(?<!\bdecided\s+)${NOT}\s+(?:\w+\s+)?(?:forget|forgot|skip|miss|drop|remove|omit|lose|ignore|cut|delete|cancel|exclude|avoid|postpone|delay|overlook|neglect|hesitate|worry|scrap|ditch|swap|replac|switch|leave\s+(?:out|off)|leaving\s+out|optional|negotiable)\w*`,
  String.raw`${NOT}\s+(?:only|just|merely|simply|to\s+mention)\b`,
  String.raw`${NOT}\s+(?:[\w'’]+\s+){0,6}?(?:without|until|unless|before)\b`,
  String.raw`\bno\s+(?:rush|hurry|problems?|doubt|worries|issues?|matter|objections?)\b|\bwhy\s+not\b|\bif\s+not\b`,
  String.raw`\b(?:that|which|who)\s+[^,]*?(?=\b(?:with|including|plus)\b)`,
].join("|"), "gi");
const NEGATIVE_RE = new RegExp(String.raw`${NOT}\b|\b(?:nobody|no\s*one|none|neither|nor|nothing|nowhere|hardly|barely|scarcely|against|refuse[sd]?|unlikely)\b`, "i");
// "The blog shouldn't be slow" is about how the blog works.
const NEGATIVE_AFTER_RE = new RegExp(String.raw`^\s+(?:pages?\s+|section\s+|feature\s+)?(?:(?:is|are|was|will|would|has|have|does|do|did|can|could)\s+)?${NOT}\s+(?!(?:\w+\s+)?(?:too|so|that|need|have|require|be|look|show|work|load|only|just|slow|visible|accessible|expire|optional|negotiable)\b)`, "i");

// "The blog is a question for my co-founder": what is said about the item has to be a firm
// statement. Anything else that starts like a statement leaves the item open.
const FIRMLY = String.raw`(?:(?:also|really|very|definitely|absolutely|now|still|most|quite|always|certainly|already|been|finally|extremely|super|highly|just|so|all|too|surely|obviously|clearly|therefore)\s+)*`;
const FIRM_STATE = String.raw`(?:(?:a\s+|an\s+|the\s+|our\s+|my\s+|of\s+)?(?:(?:hard|strict|top|main|key|core|real|big|high|number\s+one|first|utmost|most|only|absolute|basic)\s+)*(?:needed|required|must\b|essential|necessary|necessity|mandatory|important|importance|critical|crucial|vital|key|confirmed|approved|finali[sz]ed|final|agreed|decided|signed\s+off|locked|non-?negotiable|compulsory|wanted|expected|requirement|priority|part\s+of|included|definite|certain|fixed|settled|in\s+scope|urgent|requested|missing|there|thing\b|feature|bit)|where\b|how\b|(?:what|something|one\s+thing)\s+(?:we|i)\s+(?:really\s+|definitely\s+)?(?:need|want)|not\s+(?:optional|negotiable)|for\s+(?!(?:us|me|later|now|another|discussion)\b)|there\s+to\b|to\s+(?:show|help|let|be\s+(?:built|included|added|made|on|in|used|placed|shown))\b|(?:on|in|at|under|next|below|above)\s+(?:the|our|every|each|all|to)\b)`;
const GIVES_UP = String.raw`(?:go(?!\s+(?:live|on|in|at|under|to|with|below|above|up|first))|wait|come\s+(?:later|after|next|second)|stay\s+out|leave|disappear|vanish|be\s+(?:dropped|removed|taken\s+(?:out|off|away|down)|stripped|thrown|killed|binned|cancell?ed|optional|skipped|cut|left|scrapped|avoided|decided|discussed|agreed|confirmed|approved|signed|extra|later|last|deleted|gone|out|reconsidered|reviewed|postponed|delayed|good|nice|great|useful|helpful|considered))\b`;
const FIRM_REMARK_RE = new RegExp(String.raw`^(?:(?:is|are|['’]s|has\s+been|have\s+been|was|were|got|remains?)\s+${FIRMLY}${FIRM_STATE}|(?:must|should|shall|will|needs?\s+to|has\s+to|have\s+to|ought\s+to|can|does|do|has|have)\s+(?:n['’]t|not\s+)?(?:(?:also|really|definitely|always|then|ideally|just|only)\s+)*(?!no\b|nothing\b|${GIVES_UP})|stays?\b|needs?\b(?!\s+to\s+${GIVES_UP})|requires?\b|must(?=\s*(?:hai|chahiye|[.,!]|$)))`, "i");
const REMARK_RE = /^(?:is|are|was|were|isn|aren|wasn|weren|has|have|had|hasn|haven|hadn|can|can['’]t|cannot|could|couldn|would|wouldn|may|might|must|mustn|should|shouldn|will|won|shall|does|doesn|do(?=\s+not\b)|don['’]t|got|gets|seems?|looks|feels|sounds|remains?|needs?\s+to|['’](?:s|ll|d))\b/i;
const PROPERTY_NOT_RE = /^(?:(?:should|must|can|will|does|do|has|have|is|are)(?:\s+not|n['’]t)|cannot|won['’]t|can['’]t)\s+(?:(?:too|very|that|so|overly)\s+\w+|(?:\w+\s+)?(?:be\s+(?:slow|hard|difficult|too|ugly|confusing|complicated|empty|public|blank|heavy|boring|cluttered|visible|shown|editable|longer|bigger|broken)|need\s+(?:to\s+be\s+|a\s+|any\s+|to\s+)?|have\s+to\s+be|crash|break|take|look|feel|open|load|show|require|ask|slow|lag|cost|expire|optional|negotiable|too|that|visible|hard|difficult|complicated))\b/i;
const HINDI_ORDER_RE = /^(?:(?:ko|bhi|toh?|ab|abhi|hi|please|pls|plz)\s+)*(?!(?:add|include|bana|banwa|laga|daal|dal|de|rakh|kar|jod|chahiye|ready|taiyar|taiyaar|complete|finish|set|start|shuru|integrate|dikha|likh|design|thik|theek|fix|update|sahi)\b)[a-z]+\s+(?:do|dena|dijiye|dijiyega|denge)\b/i;
const HINDI_ASK_RE = /^(?:ka|ki|ke|se|ko)\s+(?!bina\b)(?:(?!(?:skip|bhool\w*|bhul\w*|miss|hata\w*|nika\w*|cancel|drop|remove|chod\w*|chhod\w*|band|delete|ignore|avoid|mat|na)\b)[a-z]+\s+){0,3}(?:nahi|nhi|nahin|door)\b|\btabhi\b|\bsoch(?:na|enge|ke|kar)\b|\bjab\s+(?:budget|paisa|paise|time)\b|\b(?:pata\s+nahi|poo?ch\w*|puch\w*|batat\w*|bataung\w*|bataeng\w*|jaldi\s+nahi|sakta\s+hai\s+nahi)\b/i;

// The word that rules the item: "wondering about a blog", "we shelved the blog", "ask my boss about the blog".
const LEADS_NOWHERE_RE = new RegExp([
  String.raw`\b(?:about|regarding|concerning|over|re)\s+(?:(?:having|adding|getting|including|whether|the|a|an|our|this|that|any)\s+)*(?:[\w-]+\s+)?$`,
  String.raw`\b(?:whether|wonder\w*|if)\s+(?:[\w'’]+\s+){0,7}$`,
  String.raw`\bback\s+and\s+forth\b|\b(?:run|pass|check|clear|discuss|confirm|raise|bring\s+up|ask|look\s+(?:at|into)|think|decide)\s+(?:on\s+)?(?:the|a|an|this|that)\s+(?:[\w-]+\s+)?$`,
  String.raw`\b(?:we|i|they)(?:['’]ve|\s+have|\s+had)?\s+(?:(?:already|now|just|all|since|even|never)\s+)*(?!need\b)(?!(?:need|want|request|agre|approv|confirm|finali|select|pick|lik|lov|add|includ|prefer|requir|decid|ask|plann|order|chos)\w*ed\b)[a-z]+ed\s+(?:on\s+)?(?:(?:the|a|an|our|this|that|any)\s+)+(?:[\w-]+\s+)?$`,
].join("|"), "i");
const SURE_ABOUT_RE = /\b(?:sure|certain|excited|serious|firm|clear|clearly|positive|adamant)\s+(?:about|over|on)\b|\b(?:no\s+problem|fine|ok(?:ay)?|happy|great|good|appreciate\w*|glad)\s+if\b|\bif\s+(?:possible|you\s+(?:can|could))\b|\babout\s+(?:an?\s+)?\d/i;

// "Take out the blog", "we've had enough of the blog": the word before it pushes it away.
const PUSHED_AWAY_RE = /(?:^|\s)(?:out|off|away|of|from|past|against|beyond)\s+(?:(?:a|an|the|any|some|another|this|that|our|my)\s+)+(?:[\p{L}\p{N}'’-]+\s+){0,2}$/iu;
const ASKS_BEFORE_RE = /\b(?:needs?|needed|wants?|wanted|add(?:ing)?|includ\w+|build|make|create|design|develop|put|give|have|having|has|get|set|show|love|like|require\w*|use|ask\w*|keep|start|link|place|insert|must|should|please\s+(?!take|strip)|agreed|decided|signed|approv\w+|ready|good|great|works?|see|forget|skip|miss|instead|part|part\s+of|kind|sort|type|version|copy|list|number|lots?|one|fond|proud|think\w*|because|copy|top|bottom|middle|end|front|back|side|yes|sign\w*|check\w*|carry|find|point|figure|work|roll|try|lay|fill|test|start|show|kick|take\s+(?:orders|payments|bookings))\b/i;

const NEGATED_RE = new RegExp(NOT, "i");
function pushedAway(clause: string): string | null {
  const m = PUSHED_AWAY_RE.exec(clause);
  // "Do not leave out the blog" keeps it.
  return !m || NEGATED_RE.test(clause) || ASKS_BEFORE_RE.test(clause.slice(0, m.index + m[0].length)) || !clause.slice(0, m.index).trim() ? null : clause.trim().split(/\s+/).slice(-6).join(" ");
}

function saidAboutIt(clause: string, after: string): string | null {
  const nowhere = LEADS_NOWHERE_RE.exec(clause);
  if (nowhere && !SURE_ABOUT_RE.test(clause)) return nowhere[0].trim();
  const pushed = pushedAway(clause);
  if (pushed) return pushed;
  const words = after.replace(/\s+/g, " ").trim();
  const order = HINDI_ORDER_RE.exec(words) ?? HINDI_ASK_RE.exec(words);
  if (order) return order[0].trim();
  // "We need the blog to be ..." already asks for it before the item.
  if (/\b(?:need|want|add|include|build|make|create|please|must|require|give|with|have|show|see|visit|use|open)\w*\b/i.test(clause)) return null;
  // "The gallery page is ...": up to two words can belong to the name.
  const at = [0, 1, 2].map((n) => words.split(" ").slice(n).join(" ")).find((w) => REMARK_RE.test(w));
  // "The blog is where people find us": the rest was cut off, so it says nothing against it.
  if (!at || !at.includes(" ") || FIRM_REMARK_RE.test(at) && !NEGATIVE_RE.test(at.split(" ").slice(0, 3).join(" ")) || PROPERTY_NOT_RE.test(at) || new RegExp(String.raw`^\w+\s+${FIRMLY}${FIRM_STATE}`, "i").test(at)) return null;
  return at.split(" ").slice(0, 6).join(" ");
}

export type Kind = "thing" | "project" | "quantity";

// from and to: where the item sits in the text. bounds: the message it belongs to.
// "My wife is against the blog, I am for it" and "we looked at checkout, then decided
// against it for now": the answer comes after a comma or a "but".
const SPLIT_RE = /^[^.!?\n]{0,40}?[\s,]+(?:but\s+|while\s+|and\s+)?(?:(?:i|we|he|she|they|(?:my|our|the)\s+[\w-]+)(?:['’](?:m|re|s)|\s+(?:am|are|is))?\s+(?:all\s+|really\s+)?(?:for|in\s+favou?r)|(?:i|we|he|she|they)\s+(?:(?:do|does|really)\s+)?(?:wants?|likes?|loves?))(?=\s+(?:it|one|that|this)\b|\s*(?:[.!?\n]|$))/i;
const FOR_NOW_RE = /^[^.!?;\n]{0,40}?\b(?:decided|voted|chose|opted)\s+(?:against|not\s+to)\b[^.!?;\n]*\bfor\s+now\b/i;
export function disputed(text: string, from: number, to: number, bounds: { start: number; end: number }): string | null {
  const after = text.slice(to, bounds.end);
  const before = text.slice(bounds.start, from).split(/[.!?;,\n]/).pop() ?? "";
  const hit = (/\bagainst\b/i.test(before) ? SPLIT_RE.exec(after) : null) ?? FOR_NOW_RE.exec(after);
  return hit && hit[0].replace(/^[\s,]+/, "").trim();
}

export function undecided(text: string, from: number, to: number, bounds: { start: number; end: number }, kind: Kind): string | null {
  const all = text.slice(bounds.start, from);
  const sentenceAt = Math.max(...[".", "!", "?", "\n", ";", "।"].map((c) => all.lastIndexOf(c))) + 1;
  const said = all.slice(sentenceAt);
  const rest = text.slice(to, bounds.end);
  const sentenceEnd = /[.!?;\n।]/.exec(rest)?.index ?? rest.length;

  let clause = said.split(/,|(?<!\b(?:anything|everything|all))\s(?:but|however|lekin|magar)\s/i).pop() ?? "";
  for (const m of [...clause.matchAll(NEW_REQUEST_RE)].reverse().slice(0, 1)) clause = clause.slice(m.index + m[0].length);
  // An item that ends its own sentence ("Add a blog.") has nothing after it.
  const closed = /[.!?;\n]\s*$/.test(text.slice(from, to));
  const own = closed ? "" : rest.slice(0, sentenceEnd);
  const cut = own.search(ENDS_RE);
  const after = (cut < 0 ? own : own.slice(0, cut)).split(/\s(?:and|or|aur|plus)\s/i)[0].slice(0, 90);
  const near = clause + text.slice(from, to) + after;

  const hit = (re: RegExp, s: string) => re.exec(s.replace(/\s+/g, " "))?.[0].trim() ?? null;
  const direct = hit(kind === "quantity" ? UNDECIDED_RE : OPEN_RE, near);
  if (direct || kind === "quantity") return direct;
  // "Add a blog if the quote comes in low" is a condition too, whatever it is about.
  const unless = kind === "thing" && /\b(?:add|include|put|build|make|do|want|need|give|have)\b/i.test(clause)
    ? new RegExp(String.raw`\s(${IF}\s+.+)$`, "i").exec(after) : null;
  if (unless && !PRODUCT_USE_RE.test(unless[1]) && !POLITE_IF_RE.test(unless[1])) return unless[1].trim();

  // "If the budget allows, add a blog, a gallery and a map" puts all three on that condition.
  const lead = LEADING_IF_RE.exec(said);
  if (lead && !POLITE_IF_RE.test(lead[1]) && !new RegExp(NEW_REQUEST_RE.source, "i").test(said.slice(lead[0].length))
    && !/\s(?:but|however|lekin)\s/i.test(said.slice(lead[0].length))) {
    const ours = kind === "project" ? /\b(?:budget|money|cash|fund\w*|invest\w*|sponsor\w*|approv\w+|agree\w*)\b/i.test(lead[1])
      : OUR_SIDE_RE.test(lead[1]) || /^(?!once|after)/i.test(lead[1]) && !PRODUCT_USE_RE.test(lead[1]) || any(NEEDS_A_YES).test(lead[1]);
    if (ours) return lead[1].trim();
  }

  // "The blog, gallery and map are still under discussion", "unsure about a blog, gallery and map".
  const list = afterList(own);
  const sharedAfter = list && hit(OPEN_RE, list.split(/[,;]/)[0].slice(0, 90));
  if (sharedAfter) return sharedAfter;
  const upTo = beforeList(said);
  const sharedBefore = upTo && (hit(any(UNDECIDED), upTo.split(/,|\s(?:but|however|lekin)\s/i).pop()!)
    ?? hit(/\b(?:toying|leaning|debating|exploring|tempted)\b/i, upTo));
  if (sharedBefore) return sharedBefore;

  // "..., but it isn't a requirement" and "... Only if it's cheap." come after the item.
  const linked = own.slice(after.length);
  const link = LINKED_RE.exec(linked);
  if (link && kind === "thing" && !/^\s+(?:and|so)\b/i.test(linked)) {
    const words = linked.slice(link[0].length).split(/[,;]/)[0].slice(0, 100).replace(/\s+/g, " ");
    const remark = hit(OPEN_RE, words);
    // "A blog, but not sure about chat" leaves the chat open.
    const other = remark && /^\s*(?:about|on|of)\s+(?!(?:it|that|this|them|these|those|both|all)\b)(.+)/i.exec(words.slice(words.toLowerCase().indexOf(remark.toLowerCase()) + remark.length));
    if (remark && (!other || other[1].toLowerCase().includes(text.slice(from, to).trim().toLowerCase()))) return remark;
  }
  const last = !/,|\s(?:and|or|with|plus|aur)\s/i.test(own);
  const next = closed ? rest : rest.slice(sentenceEnd).replace(/^[.!?;।]+/, "");
  const nextSentence = /^[ \t]*[^.!?;\n।]*/.exec(next)![0].slice(0, 140);
  const spoken = nextSentence.replace(/^\s*(?:(?:actually|h+m+|um+|well|wait|sorry|honestly|or|on\s+second\s+thoughts?|thinking\s+again)[\s,.…-]+)+/i, "");
  if (nextSentence.trim() && (last || /^\s*(?:but\s+)?(?:they|these|those|both)\b/i.test(nextSentence))) {
    if (kind === "thing" && (FRAGMENT_RE.test(spoken) || /^\s*(?:maybe|perhaps)\s+not\s*$/i.test(spoken))) return nextSentence.trim();
    if (kind === "thing" && /^\s*(?:let\s+me|(?:we|i)(?:['’]ll|\s+will|\s+need\s+to|\s+have\s+to)?)\s+(?:think|check|ask|decide|discuss|confirm|get\s+back)\b[^,]*\b(?:it|that|this|you)\s*$/i.test(spoken)) return nextSentence.trim();
    if (NEXT_IS_ABOUT_IT_RE.test(nextSentence)) {
      const remark = hit(kind === "thing" ? LATER_REMARK_RE : any(UNDECIDED), nextSentence);
      if (remark && (kind === "thing" || new RegExp(`${remark.replace(/[.*+?^${"$"}{}()|[\]\\]/g, "\\$&")}(?:\\s+(?:yet|though|now|either|really))*\\s*$`, "i").test(nextSentence.replace(/\s+/g, " ")))) return remark;
    }
  }

  if (kind !== "thing") return null;
  const plain = clause.split(/\s(?:and|aur|or|plus|also|&)\s/i).pop()!.replace(WANTED_ANYWAY_RE, " ");
  return hit(NEGATIVE_RE, plain) ?? hit(NEGATIVE_AFTER_RE, after) ?? hit(/^\s+\w+\s+(?:nothing|nowhere|no\s+value)\b/i, after) ?? saidAboutIt(clause, after);
}

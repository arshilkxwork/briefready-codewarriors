import { explicitRejection, negatedMeta } from "./rejection";
// Trigger word lists (English and Hinglish). Each entry carries the label that
// appears in the "Why?" text, so a reason always names the words that fired.

export type Trigger = { re: RegExp; label: string; before?: boolean };

export const TENTATIVE_PATTERNS: Trigger[] = [
  { re: /\bno\s+(?:current\s+)?plans?\s+to\b/i, label: "not planned" },
  { re: /\b(?:needs?|requires?)\s+(?:(?:the|our|my)\s+)?(?:[\w'’-]+\s+){0,2}(?:approval|sign[ -]?off)\b/i, label: "approval required" },
  { re: /\b(?:deciding|undecided|haven['’]?t decided|have not decided)\s+(?:(?:on\s+)?(?:whether|if)|about|on)\b/i, label: "decision pending" },
  { re: /\bonly\s+(?:after|once|when)\s+(?:[\w'’-]+\s+){0,4}(?:approv(?:e|es|ed|al)|signs?\s+off|sign-off)\b/i, label: "conditional approval" },
  { re: /\b(?:not|never|cannot|(?:is|are|was|were|has|have|had|did|does|do|wo|would|ca|could|should|must|need|sha|ai)n['’]?t)\s+(?:(?:yet|been|really|actually|formally|officially|fully)\s+){0,3}(?:approv(?:e|ed)|sign(?:ed)?\s+off)\b|\b(?:awaiting|pending|waiting\s+for|subject\s+to)\s+(?:\w+(?:['’]s)?\s+){0,4}approval\b|\bno\s+approval(?:\s+yet)?\b/i, label: "approval pending" },
  { re: /\b(?:don['’]?t|do\s+not)\s+(?:touch|change|break)\b/i, label: "don't touch" },
  { re: /\b(?:don['’]?t|do not)\s+assume\b|\b(?:wouldn['’]?t|would not)\s+mind\b/i, label: "not a firm request" },
  { re: /\bmaybe\b/i, label: "maybe" },
  { re: /\bmay\s+be\b/i, label: "may be" },
  { re: /\bmight\b/i, label: "might" },
  { re: /\bperhaps\b/i, label: "perhaps" },
  { re: /\bpossibly\b/i, label: "possibly" },
  { re: /\bprobably\b/i, label: "probably" },
  { re: /\bnot\s+sure\b/i, label: "not sure" },
  { re: /\b(?:i|we)\s+think\b/i, label: "I think" },
  { re: /\bthinking\s+(?:of|about)\b/i, label: "thinking of" },
  { re: /\bconsidering\b/i, label: "considering" },
  { re: /\bif\s+(?:needed|possible|required|necessary|time\s+permits|budget\s+allows)\b/i, label: "if needed" },
  { re: /\bif\s+(?:there(?:['’]s|\s+is|\s+are)|we\s+have|you\s+(?:have|get))\s+(?:any\s+|enough\s+|some\s+)?(?:time|budget|money)\b/i, label: "if there is time" },
  { re: /\bho\s+ja(?:ye|e|y)\s+to(?:h)?\s+(?:a+c+ha+|badhiya|the+k|sahi)\b/i, label: "ho jaye to accha" },
  { re: /(?<!\b(?:not|never)\s)\boptional(?:ly)?\b/i, label: "optional" },
  { re: /(?<!\bno\s)(?<!\bnot\s)\blater\b(?!, not in this project)/i, label: "later" },
  { re: /\bsome\s*time\b/i, label: "sometime" },
  { re: /\bcould\s+be\b/i, label: "could be" },
  { re: /\bnice\s+to\s+have\b/i, label: "nice to have" },
  { re: /\bwould\s+(?:also\s+|really\s+)?be\s+(?:nice|great|good|awesome|cool)\b/i, label: "would be nice" },
  { re: /\bnot\s+(?:now|decided)\b|\bundecided\b|\btbd\b|\bconfused\s+about\b/i, label: "not decided" },
  { re: /\b(?:only\s+if|depends?\s+on)\b/i, label: "depends on" },
  { re: /\bif\s+(?:i|we)\s+(?:get|find|have)\s+(?:the\s+)?(?:time|budget|money)\b/i, label: "if there is time" },
  { re: /(?<!\b(?:by|before)\s)\b(?:next\s+year|agle\s+saal|eventually|in\s+(?:the\s+)?future|future\s+m(?:e|ei|ein|ai)n?|phase\s*(?:2|two)|thod[ei]\s+time\s+baad)\b/i, label: "in future" },
  { re: /\b(?:on\s+hold|hold\s+(?:pe|par))\b/i, label: "on hold" },
  { re: /\b(?:dekhenge|sochenge|sochna\s+pad\w*|nahi\s+lagta)\b/i, label: "dekhenge" },
  { re: /\b(?:pakka|confirm|decide)\s+nahi\b/i, label: "pakka nahi" },
  { re: /\bho\s+to(?:h)?\s+(?:a+c+ha+|badhiya|the+k|sahi)\b|\bmil\s+ja(?:ye|e|y)\s+to(?:h)?\b|\bho\s+sake\s+to(?:h)?\b/i, label: "ho to accha" },
  { re: /\bagar\b[^.!?\n]{0,30}\bho\s+(?:ja(?:ye|e|y)|sake|to(?:h)?)\b/i, label: "agar ho to" },
  { re: /\bke\s+baare\s+m\w+\s+bata\w*/i, label: "will tell later" },
  { re: /\b50\s*[-/]\s*50\b/, label: "50-50" },
  { re: /\bshay(?:a|aa)d\b/i, label: "shayad" },
  { re: /\bho\s+sakta\b/i, label: "ho sakta" },
  { re: /\bdekhte\s+h(?:ai|ain|e|n)\b/i, label: "dekhte hai" },
  { re: /\bsoch\s*(?:rah[eai]|te|ta|ti)\b/i, label: "soch rahe" },
  { re: /\bba+d\s+m(?:e|ei|ein|ai)n?\b/i, label: "baad mein" },
  { re: /\bagar\s+(?:zarurat|zaroorat|budget|time)\b/i, label: "agar zarurat" },
  { re: /\bcan\s+wait\b/i, label: "can wait" },
  { re: /\bnot\s+a\s+priority\b/i, label: "not a priority" },
  { re: /\bdown\s+the\s+line\b/i, label: "down the line" },
  { re: /\bhold\s+off\b/i, label: "hold off" },
  { re: /\bdekh\s+lenge\b/i, label: "dekh lenge" },
];

// Unresolved questions about an option ("Could we use WordPress?").
export const QUESTION_PATTERNS: Trigger[] = [
  { re: /\?/, label: "a question mark" },
  { re: /^\s*(?:could|can|should|shall|would)\s+(?:we|i)\b/i, label: "could we" },
  { re: /\b(?:what|how)\s+about\b/i, label: "what about" },
  { re: /\bkya\b.*\b(?:chalega|sakte|hoga|theek)\b/i, label: "kya … ?" },
  { re: /\b(?:hai|hoga|chahiye|rahega)\s+kya\b|\bkaisa\s+rahega\b/i, label: "kya … ?" },
];

// A direct request phrased as a question still confirms the deliverable.
export const DIRECT_REQUEST_RE =
  /\b(?:could|can|would|will)\s+you\s+(?:please\s+)?(?:build|make|create|design|develop|do|set\s*up|help|code|redo|revamp|add|include|integrate|implement)\b|\bplease\s+(?:add|include|integrate)\b|\b(?:bhi\s+)?daal\s+do\b|\bbana\s+(?:sakte|doge|do|dena|denge)\b|\bbanwan[ae]\b/i;

export const ATTRIBUTED_PATTERNS: Trigger[] = [
  { re: /\b(?:customers?|clients?|users?|members?|visitors?|staff|employees?|they)\s+(?:(?:keep|keeps|kept|are|is|were|was|(?:have|has|had)\s+been)\s+)?(?:asking|ask|asks|requesting|pushing)\s+for\b/i, label: "third-party request" },
  { re: /\b(?:our|my|their)\s+(?:customers?|users?|members?|visitors?|clients?|staff)\s+(?:would\s+(?:love|like)|needs?(?!\s+to\b))\s+(?:an?\s+|the\s+)?(?!to\b)/i, label: "third-party preference" },
  // Look for reported speech, regardless of the speaker's name or job.
  // Skip request introductions and descriptive relative clauses. An
  // organisation can request work on its own behalf ("our school wants").
  // Third parties ("their school wants") still need confirmation.
  {
    re: /(?<![\p{L}\p{M}'’])(?!(?<=\b(?:my|our)\s)(?:school|company|business|organisation|organization|firm|studio|agency|college|university|restaurant|cafe|shop|store|startup|clinic|hospital|hotel|gym|salon|bakery|ngo)\s+wants?\b)(?!as\s+(?:requested|suggested|mentioned)\b|(?:that|which)\s+feels?\b)(?!(?:i|we|you|to|and|or|but|just|also|really|still|now|currently|already|only|definitely|would|do|don['’]?t|didn['’]?t|not|never|longer|please|can|could|may|might|will|they'll|has|have|had)\b)[\p{L}\p{M}][\p{L}\p{M}'’-]*(?:[ \t]+(?:also|really|still|now|currently|already|only|definitely|would|just|strongly|recently|has|have|had)){0,3}[ \t]+(?:thinks?|thought|says?|said|wants?|suggest(?:s|ed)?|feels?|prefers?|recommend(?:s|ed)?|mentioned|insists?|asked|believes?|requested|told)\b/iu,
    label: "reported suggestion",
  },
  {
    re: /\b(?:my|our|the|his|her)\s+(?:business\s+)?(?:partner|friend|boss|wife|husband|brother|sister|team|manager|co-?founder|dad|father|mom|mother|uncle|cousin|colleague|investor|designer|son|daughter|accountant)\b[^.?!\n]{0,25}?\b(?:thinks?|says?|said|wants?|suggest(?:s|ed)?|feels?|prefers?|recommend(?:s|ed)?|mentioned|likes?|bol(?:ta|ti|te|a|e|i)|keh(?:ta|ti|te|a|e|na))\b(?!\s+h(?:u|un|oo|oon)\b)/i,
    label: "someone else's opinion",
  },
  { re: /\baccording\s+to\b/i, label: "according to" },
  { re: /\b(?:someone|somebody|people|everyone)\s+(?:said|says|told|suggested|recommends?)\b/i, label: "someone said" },
  { re: /\bi\s+was\s+told\b/i, label: "I was told" },
  { re: /\b(?:he|she|they)\s+(?:thinks?|says?|said|wants?|suggested|prefers?)\b/i, label: "someone else's opinion" },
  { re: /\bka\s+kehna\b/i, label: "ka kehna" },
  { re: /\b(?:my|our)\s+(?:partner|dost|friend|boss|wife|husband|bhai|bhaiya|behen|didi|papa|mummy|mom|dad|son|beta|beti|staff|manager|team|uncle|cousin|designer|mother|father|brother|sister)(?:\s+(?:loves?|insists?|is\s+(?:saying|pushing|insisting|keen|asking)|would\s+love)\b|\s*:|['’]s\s+(?:opinion|idea)\b)/i, label: "someone else's opinion" },
  { re: /\bas\s+per\s+(?:my|our)\s+(?:partner|dost|friend|boss|wife|husband|bhai|bhaiya|behen|didi|papa|mummy|mom|dad|son|beta|beti|staff|manager|team|uncle|cousin|designer)\b/i, label: "as per someone else" },
  { re: /\b(?:partner|dost|friend|boss|wife|husband|bhai|bhaiya|behen|didi|papa|mummy|mom|dad|son|beta|beti|staff|manager|team|uncle|cousin|designer)\s+(?:(?:bol(?:t?[aei])|keh(?:t[aei]))\b(?!\s+h(?:u|un|oo|oon)\b)|k[aie]\s+(?:idea|demand|suggestion|salah)\b|ko\b[^.?!\n]{0,25}\b(?:pasand|a+c+h+[ai]\s+lag))/i, label: "someone else's opinion" },
  // "Trainer bolta hai", but not "main bolta hoon" or "jise blog kehte hain".
  { re: /(?<!\b(?:jise|jisko|ise|isko|use|usko)\s)\b(?!(?:main?|mein|hum|ham|a?ap|tum|tu|jo|kya|jaise|jise|jisko|ise|isko|use|usko|bhi)\b)[a-z]+\s+(?:bol|keh)t[aei]\s+(?:hai|hain|h)\b/i, label: "bolta hai" },
  { re: /\b(?:log|sab)\s+(?:bol|keh)t[aei]\b|\bunhone\b[^.?!\n]{0,20}\bbol[ai]\b/i, label: "log bolte hain" },
  // Hinglish reported speech. The client's own "maine bola", "mujhe lagta hai" and "hum chahte hain" don't count.
  { re: /\b(?:(?!(?:main?|mein|hum|ham|a?ap|tum)\b)[a-z]+\s+ne|usne|unhone)\s+(?:bhi\s+)?(?:bol[ai]|kaha|bataya|suggest\s+kiya)\b/i, label: "ne bola" },
  { re: /\b(?!(?:main?|mein|hum|ham|a?ap|tum)\b)[a-z]+\s+(?:bol|keh)\s+ra?h[aie]\b/i, label: "bol raha hai" },
  { re: /\b(?!(?:mujh|hum|ham|aap|tum)\b)[a-z]+\s+ko\s+lagta\s+hai\b/i, label: "ko lagta hai" },
  { re: /\b(?!(?:main?|mein|hum|ham|a?ap|tum)\b)[a-z]+\s+chaht[aie]\s+(?:hai|hain)\b/i, label: "chahta hai" },
  { re: /\b(?:partner|dost|friend|boss|wife|husband|bhai|bhaiya|behen|didi|papa|mummy|manager|team|uncle|cousin|designer)\s+ke\s+his+a+b\s+se\b/i, label: "ke hisaab se" },
];

// "Fix it" or "bana do" is the whole item, so it doesn't say what to build.
const POLITE = String.raw`(?:(?:please|pls|plz|kindly|just|now|then|also|asap|soon|quickly|jaldi|again|up|for\s+(?:me|us))\s*)*`;
export const BARE_ORDER_RE = new RegExp([
  String.raw`^\s*${POLITE}(?:fix|do|make|build|create|start|finish|complete|update|change|improve|redo|handle)\s+(?:it|this|that|them|these|those|everything|all)\s*${POLITE}[.!]*\s*$`,
  String.raw`^\s*${POLITE}get\s+(?:it|this|that|everything)\s+(?:done|fixed|made|built|finished)\s*${POLITE}[.!]*\s*$`,
  String.raw`^\s*${POLITE}(?:(?:ise|isse|isko|ise\s+bhi|usko|use|yeh?|sab)\s+)?${POLITE}(?:th?ee?k\s+kar|thik\s+kar|fix\s+kar|bana|kar)\s*(?:do|dena|dijiye|dijiyega)\s*${POLITE}[.!]*\s*$`,
].join("|"), "i");

// Words that describe a wish, not a checkable requirement.
export const VAGUE_PATTERNS: Trigger[] = [
  { re: /\bquick(?:ly)?\b/i, label: "quickly" },
  { re: /\basap\b/i, label: "ASAP" },
  { re: /\bsoon\b/i, label: "soon" },
  { re: /\burgent(?:ly)?\b/i, label: "urgent" },
  { re: /\bfast\b/i, label: "fast" },
  { re: /\bjald(?:i|ee)?\b/i, label: "jaldi" },
  { re: /\bturant\b/i, label: "turant" },
  { re: /\bmodern\b/i, label: "modern" },
  { re: /\bsimple\b/i, label: "simple" },
  { re: /\bclean\b/i, label: "clean" },
  { re: /\bnice\b/i, label: "nice" },
  { re: /\bbeautiful\b/i, label: "beautiful" },
  { re: /\bprofessional\b/i, label: "professional" },
  { re: /\bsleek\b/i, label: "sleek" },
  { re: /\bpremium\b/i, label: "premium" },
  { re: /\battractive\b/i, label: "attractive" },
  { re: /\bcool\b/i, label: "cool" },
  { re: /\buser[\s-]?friendly\b/i, label: "user-friendly" },
  { re: /\bminimal(?:ist)?\b/i, label: "minimal" },
  { re: /\bbasic\b/i, label: "basic" },
  { re: /\bdecent\b/i, label: "decent" },
  { re: /\bcheap\b/i, label: "cheap" },
  { re: /\baffordable\b/i, label: "affordable" },
  { re: /\breasonable\b/i, label: "reasonable" },
  { re: /\blow\s+budget\b/i, label: "low budget" },
  { re: /\ba+c+ha+\b/i, label: "accha" },
  { re: /\bbadhiya\b/i, label: "badhiya" },
  { re: /\bsasta\b/i, label: "sasta" },
  { re: /\bstylish\b/i, label: "stylish" },
  { re: /\bgood\b/i, label: "good" },
];

export const APPROXIMATE_PATTERNS: Trigger[] = [
  { re: /\babout\b/i, label: "about" },
  { re: /\baround\b/i, label: "around" },
  { re: /\bapprox(?:\.|imately)?\b/i, label: "approximately" },
  { re: /\broughly\b/i, label: "roughly" },
  { re: /~\s*\d/, label: "~" },
  { re: /\bor\s+so\b/i, label: "or so" },
  { re: /\d(?:\s*(?:k|lakh|lac|cr|crore|thousand|haz+a+r))?\s*-?ish\b/i, label: "-ish" },
  { re: /\bbetween\s+\D{0,4}\d[^.!?]{0,20}?\band\s+\D{0,4}\d/i, label: "between" },
  { re: /\bmore\s+or\s+less\b/i, label: "more or less" },
  { re: /\blagbhag\b/i, label: "lagbhag" },
  { re: /\bkareeb\b/i, label: "kareeb" },
  { re: /\bkareeban\b/i, label: "kareeban" },
  { re: /\baas\s*paas\b/i, label: "aas paas" },
  { re: /\btakreeban\b/i, label: "takreeban" },
  { re: /(?<!\d{4}|\d-\d\d)(?<=\d\s*(?:k|lakh|lac|crore|thousand|haz+a+r)?)\s*(?:-|–|—|\bto\b|\bse\b)\s*(?:[₹$£€]|Rs\.?|INR)?\s*\d/i, label: "a range" },
];

// Words that rule something out when they come BEFORE it ("no login").
export const EXCLUSION_PATTERNS: Trigger[] = [
  { re: /\bno\b(?!\s+(?:wait|problem|issues?|worries|later|more|less|fewer|doubt|objection|approval)\b|\s+need\s+to\s+(?:skip|avoid|remove|drop)\b)/i, label: "no" },
  { re: /\bno\s+longer\s+(?:want|need|require)\s+(?:(?:the|an?)\s+)?$/i, label: "no longer wanted", before: true },
  { re: /\b(?:do not|don['’]?t|never)\s+(?:add|include|build|use|enable|implement|put|keep|show)\b/i, label: "do not include" },
  // "Useless without booking" and "don't launch without it" ask for the thing.
  { re: /(?<!(?:n['’]t|\b(?:cannot|cant|dont|never|useless|incomplete|pointless))\s+(?:[a-z]+\s+){0,2})\bwithout\b/i, label: "without" },
  { re: /\b(?:except(?:\s+for)?|minus)\s+(?:(?:the|an?)\s+)?$/i, label: "except", before: true },
  { re: /\brather\s+not\s+(?:have|use|add|include)\b|\bwon['’]?t\s+(?:use|have|be\s+using)\b/i, label: "rather not" },
  { re: /(?<!n['’]?t\s)(?<!\b(?:not|never)\s)\b(?:cancel|forget|scrap|ditch)\s+(?:about\s+)?(?:the|our|that|this)\s+$/i, label: "cancel", before: true },
  { re: /\bnot\s+in\s+this\s+project\b/i, label: "not in this project" },
  { re: /(?<!\bke\s+)\bbina\s+$/i, label: "bina", before: true },
  // "not asking for", "aren't looking for", "don't really want", but not "don't forget to include".
  { re: /(?:\b(?:not|never|dont|doesnt|wont)|n['’]t)\s+(?!forget|hesitate|miss)(?:[a-z]+\s+){0,2}?(?:ask(?:ed|ing)?\s+for|looking\s+for|interested\s+in|planning|want(?:ing)?|need(?:ing)?|requir(?:e|ing)|includ(?:e|ing))\b(?!\s+to\s+(?:drop|remove|delete|skip|avoid|exclude|leave\s+out|get\s+rid\s+of|cancel|scrap|ditch)\b)/i, label: "not wanted" },
  { re: /(?<!\b(?:why|if|or)\s)\bnot\s+$/i, label: "not", before: true },
  { re: /\bnot\s+an?\b(?!\s+(?:problem|issue|big)\b)/i, label: "not a" },
  { re: /\b(?:must|should)(?:\s+not|n['’]t)\s+have\b(?!\s+(?:more|less|fewer|over|under)\b)/i, label: "must not have" },
  { re: /(?<!n['’]?t\s)(?<!\b(?:not|never|no\s+need\s+to)\s)\b(?:skip|avoid|leave\s+out|get\s+rid\s+of)\b(?!\s+(?:mat|na|nahi)\b)/i, label: "skip" },
  { re: /(?<!(?:n['’]?t|\b(?:not|never|no\s+need\s+to))\s+)\b(?:remove|drop)\s+(?:the|our|that|this)\b/i, label: "remove" },
  { re: /(?<!n['’]?t\s)(?<!\b(?:not|never|no\s+need\s+to)\s)\bexclud(?:e|ing)\b/i, label: "exclude" },
  { re: /^\s*(?:please\s+|pls\s+|also\s+)?(?:remove|delete|drop)\s+$/i, label: "remove", before: true },
  { re: /^\s*nahi\s+(?:chahiye|chaiye)\s+$/i, label: "nahi chahiye", before: true },
  { re: /\bw\/o\s+$/i, label: "w/o", before: true },
  // A line of our own review page or change request: "Approve · Not included · blog".
  { re: /\bnot\s+included\s*[·:]\s*$/i, label: "not included", before: true },
];

// Words that rule something out when they come AFTER it ("login nahi chahiye").
export const EXCLUSION_AFTER_PATTERNS: Trigger[] = [
  { re: /(?:\bnot|n['’]t)\s+(?:[a-z]+\s+)?(?:needed|required|reqd|necessary|wanted)\b/i, label: "not needed" },
  { re: /\bdon['’]?t\s+(?:want|need)\s*[.!]?$/i, label: "don't need" },
  // "Login: no", but not "Our store: no wallet payments".
  { re: /^\s*[:–-]\s*no(?=\s*(?:[.,;!\n]|$|(?:need|thanks|thank|please|not)\b))/i, label: "no" },
  { re: /^\s+(?:is|are|seems|looks)\s+(?:too|very)\s+(?:expensive|costly|slow|complicated)\b/i, label: "too expensive" },
  // "Login ke bina kaam nahi chalega" can't do without it.
  { re: /^\s+ke\s+bina\b(?!\s+(?:[a-z]+\s+){0,4}(?:nahi|adhur[ai]|bekaa?r|mushkil)\b)/i, label: "ke bina" },
  { re: /^\s+ki\s+jagah\b(?!\s+(?:pe|par)\b)/i, label: "ki jagah" },
  { re: /^\s+(?:ka\s+(?:idea|plan)\s+)?(?:drop|cancel)\b|^\s+ka\s+(?:koi\s+)?plan\s+nahi\b|^\s+ke\s+chakkar\b/i, label: "drop" },
  { re: /^\s+(?:is|are)\s+(?:a\s+)?(?:waste|useless|pointless|unnecessary)\b|^\s+(?:bekaa?r|faltu)\b/i, label: "not useful" },
  { re: /^\s+abhi\s+nah(?:i|in|ee)\b/i, label: "abhi nahi" },
  { re: /\bnah(?:i|in|ee)\s+(?:chahiye|chaiye|hona|chahte|chahta|chahti)\b/i, label: "nahi chahiye" },
  // "App nahi, website chahiye", but not "website nahi hai" or "nahi pata".
  { re: /^\s+nah(?:i|in|ee)(?:\s*$|\s+(?!(?:hai|hain|h|tha|thi|the|pata|to|toh|ho|hua|hui|bana|bani|chal|chala|chalta|chalti|kaam|khul|khulta|khulti|mil|mila|mili|aa|aata|aati|dikh|kar|karta|karti)\b)[\w-]+)/i, label: "nahi" },
  { re: /\b(?:zarurat|zaroorat)\s+nah(?:i|in|ee)\b/i, label: "zarurat nahi" },
  { re: /\bmat\s+(?:dalo|daalo|dalna|daalna|karo|karna|rakho|rakhna|banao|banana)\b/i, label: "mat karo" },
  { re: /\brehne\s+do\b/i, label: "rehne do" },
  { re: /^\s+(?:ko\s+)?(?:hata(?:o|na|\s+do|\s+dena)|hatwa\s*(?:o|do|dena)|chh?od\s*(?:o|do|dena)|cancel|skip|nikal\s*(?:o|do|dena)|bh?(?:oo|u)l\s+ja(?:o|na|iye)|(?:avoid|remove|delete|exclude|ignore)\s+kar\w*)\b/i, label: "hata do" },
  { re: /^\s+(?:ko\s+)?mat(?:\s+\w+|\s*$)/i, label: "mat karo" },
  { re: /^\s+(?:add\s+)?(?:d(?:a|aa)lna|karna|rakhna|banana|lagana)\s+(?:mat|nahi)\b/i, label: "mat dalna" },
  { re: /^\s+(?:chahiye|chaiye)\s+nahi\b/i, label: "chahiye nahi" },
  { re: /^\s+(?:wage?ra\s+)(?:kuch\s+)?nahi\b/i, label: "wagera nahi" },
  { re: /^\s+na\s+(?:ho|hona|rakh(?:na|o)|d(?:a|aa)l(?:na|o)|bana(?:na|o)|laga(?:na|o)|kar(?:na|o)|chahiye|chaiye)\b/i, label: "na ho" },
  { re: /\b(?:need|jarurat|jaroorat)\s+nah(?:i|in|ee)\b/i, label: "zarurat nahi" },
  { re: /^\s*:\s*nahi\b/i, label: "nahi" },
  { re: /^\s+no\s+need\b/i, label: "no need" },
  { re: /^\s+(?:pages?\s+|section\s+|feature\s+)?(?:(?:is|are)|['’]s)\s+(?:(?:definitely|completely|just|now|totally|absolutely|also|simply)\s+)*(?:off\s+the\s+table|out\s+of\s+(?:the\s+question|scope)|(?:a\s+)?(?:hard\s+|firm\s+|definite\s+)?no(?:-go)?(?=\s*(?:[.,;!\n]|$|for\b|from\b))|a\s+non-?starter|not\s+(?:happening|going\s+to\s+happen|part\s+of|in\s+scope|welcome|allowed|an\s+option|for\s+us)|no\s+longer\s+(?:needed|required|wanted|necessary)|unwanted|excluded|ruled\s+out|cancelled|canceled|scrapped|(?:a|the)\s+last\s+thing\s+(?:we|i)\s+(?:want|need))\b/i, label: "ruled out" },
  { re: /^\s+(?:pages?\s+|section\s+|feature\s+)?(?:(?:was|were|got|(?:has|have)\s+been)\s+(?:dropped|cancell?ed|scrapped|rejected|removed|ditched|abandoned|axed|vetoed)|(?:has|have|needs?)\s+to\s+go|(?:must|should|can)\s+go)(?=\s*(?:[.,;!\n]|$|now\b|please\b|completely\b))/i, label: "dropped" },
  { re: /^\s+(?:ko\s+)?(?:nako|ka+t\s*(?:o|do|dena)|nika+l\s*(?:o|do|dena|dijiye))\b/i, label: "nikal do" },
  { re: /^\s*(?:[:–-]|\()\s*(?:skip|drop|remove|cancel|leave\s+(?:it\s+)?out)(?=\s*(?:[.,;!)\n]|$|it\b))/i, label: "skip" },
  { re: /^\s+(?:pages?\s+|section\s+|feature\s+)?(?:must|should|needs?\s+to|has\s+to|have\s+to)\s+be\s+(?:removed|dropped|taken\s+(?:out|off|down)|deleted|cancell?ed|scrapped|left\s+out|stripped\s+out)\b/i, label: "to be removed" },
  { re: /^\s+(?:should|must)(?:\s+not|n['’]t)\s+be\s+(?:there|included|added|built|part|present|on|in)\b/i, label: "should not be there" },
];

// "Actually scrap login" and "Scrap login and blog". Without "the", the verb only counts
// as an order: "users can cancel orders" and "a scrap dealer" describe the product.
const ORDER_LEAD = String.raw`(?:(?:ok(?:ay)?|so|no|wait|now|then|just|also)[\s,]+)*`;
const ORDER_CUE = String.raw`(?:actually|please|pls|sorry|let['’]?s)[\s,]+`;
const DROP_ORDER_RE = new RegExp(String.raw`(?:(?:^|[.!?;:\n])\s*${ORDER_LEAD}(?:scrap|ditch|forget|drop|remove|delete)`
  + String.raw`|(?:^|[.!?;:,\n–—]|\s(?:but|and|so)\s)\s*${ORDER_LEAD}${ORDER_CUE}${ORDER_LEAD}(?:scrap|ditch|forget|cancel|drop|remove))`
  + String.raw`\s+(?:about\s+)?(?:the\s+)?(?:(?!(?:add|need|want|include|keep|just)\b)[\w-]+(?:\s+[\w-]+)?\s+(?:and|or|aur)\s+(?:the\s+)?)?$`, "i");
// "Forget login issues" and "cancel bookings after 24 hours" aren't about the item itself.
const DROP_ENDS_RE = /^\s*(?:$|[.,;:!?\n–—]|(?:pages?|features?|buttons?|now|for\s+now|if|unless|until|and|aur|or|but|then|please|instead|completely|entirely|altogether|too|as\s+well|from|since|because|we|it)\b)/i;
// before and after: the client's message on each side of the item.
// "We thought about checkout but decided against it."
const DECIDED_AGAINST_RE = /^(?:\s+(?:pages?|sections?|features?))?(?:\s*,)?\s+(?:(?:but|and|then|so)\s+)?(?:(?:we|i|have|had|['’]ve|then|finally|later|now|ultimately|eventually|since|in\s+the\s+end)\s+)*((?:decided|voted|chose|opted)\s+(?:against(?:\s+(?:it|that|this|having\s+(?:it|one)))?|not\s+to(?:\s+(?:have|add|include|do|build|get)\s+(?:it|one|that))?))(?=\s*(?:[.!;,\n]|$|for\s+now\b|in\s+the\s+end\b))(?!\s*for\s+now\b)/i;
export function dropOrder(before: string, after: string): string | null {
  const rejected = explicitRejection(before, after);
  if (rejected) return rejected;
  const against = DECIDED_AGAINST_RE.exec(after);
  if (against && !/(?:\b(?:not|never)|n['’]t)\b[^.!?;\n]*$/i.test(before)) return against[1].trim();
  const hit = DROP_ORDER_RE.exec(before);
  if (!hit || !DROP_ENDS_RE.test(after) || startsRequest(after)) return null;
  return hit[0].replace(/^[\s.!?;:,–—]+/, "").trim();
}

// A feature exclusion can be followed by the scope it applies to
// ("no login for 5 pages"). Only inspect the quantity's own phrase.
export function quantityPrefix(pre: string): string {
  return pre.split(/\b(?:for|on|across|within|by|with|in)\s+/i).pop() ?? "";
}

// One spelling for "nahi" (nhi, nhin, nai).
const NAHI_RE = /\b(?:nhi|nhin|nahee|nahin|(?:nai|ni)(?=\s+(?:chahiye|chaiye|hona)\b|\s*[.,!]|\s*$))\b/gi;
// Chat spellings of "mat" and "karo" too: "mt kro".
export const oneNahi = (s: string) => s.replace(NAHI_RE, "nahi").replace(/\bmt\b/gi, "mat").replace(/\bnaa\b/gi, "na").replace(/\bkr(?=(?:o|na|ni|do|e|en|iye)\b)/gi, "kar");
// The client's own spelling of words matched after oneNahi.
function asWritten(words: string, written: string): string {
  const spelling = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
    .replace(/\bnahi\b/gi, "(?:nahin|nahi|nhin|nhi|nahee|nai|ni)").replace(/\bmat\b/gi, "(?:mat|mt)").replace(/\bna\b/gi, "naa?").replace(/\bkar(?=[a-z])/gi, "ka?r");
  return new RegExp(spelling, "i").exec(written)?.[0] ?? words;
}
// "website chahiye blog nahi chahiye": the first verb ends what is said about the website.
const FIRST_VERB_RE = /(?<=\b(?:chahiye|chaiye|banwan[ai] hai|banan[ai] hai|bana do|banwa do))\s+(?!nah|na\b|thi?\b)/i;
// "no blog need gallery" and "without blog with gallery": a new request word ends the "no".
const NEW_ASK_RE = /(?<=\bwithout\s+[\w ]{1,20}\s)with\s|(?<!\b(?:no|not|never|dont|do)\s)(?<!n['’]t\s)(?<!really\s)(?<!longer\s)\b(?:need|want|add|bas|sirf|budget)\s/i;

// "Login mat bhoolna", "mat skip karo" and "skip mat karna" all ask for the login,
// whichever side the "mat" is on. Words after that belong to something else.
const DROP_VERB = "(?:miss|skip|ignore|cancel|remove|delete|drop|avoid|exclude)";
const DROP_VERB_HINDI = String.raw`(?:bh?(?:oo|u)l|hata|chh?od|nikal)`;
const FILLER = String.raw`(?:(?:bilkul|kabhi|bhi|toh?|hi|please|pls|plz)\s+)*`;
const KEEP = [
  String.raw`mat\s+${FILLER}${DROP_VERB}(?:\s+(?:kar|ho)\w*)?`,
  String.raw`mat\s+${DROP_VERB_HINDI}\w*`,
  String.raw`na\s+${DROP_VERB}\s+(?:kar|ho)\w*`,
  String.raw`nahi\s+${DROP_VERB}\s+(?:karn|kare|ho)\w*`,
  String.raw`(?:na|nahi)\s+${DROP_VERB_HINDI}n\w*`,
  // "Skip nahi", "skip bilkul mat karna", "skip karna nahi". But "skip karo na" means go ahead and skip it.
  String.raw`${DROP_VERB}\s+${FILLER}(?:mat|na|nahi\b(?!\s+(?:chahiye|chaiye)\b))`,
  String.raw`${DROP_VERB}\s+${FILLER}(?:karn[aei]|hon[aei])\s+${FILLER}(?:mat|nahi)`,
  String.raw`${DROP_VERB}\s+${FILLER}(?:karo|ho)\s+mat`,
  String.raw`${DROP_VERB_HINDI}\w*\s+${FILLER}(?:ja\w*\s+)?mat`,
  String.raw`(?:${DROP_VERB_HINDI}na|bh?(?:oo|u)l)\s+${FILLER}(?:na|nahi)`,
].join("|");
const KEEP_RE = new RegExp(String.raw`\b(?:${KEEP})\b`, "i");
const ALL_KEEP_RE = new RegExp(KEEP_RE.source, "gi");

// "Skip nahi chahiye" is "don't skip it" or "skip it, not needed". The client has to say which.
const EITHER_WAY_RE = new RegExp(String.raw`^\s+${FILLER}(?:${DROP_VERB}\s+nahi\s+(?:chahiye|chaiye)|nahi\s+(?:${DROP_VERB}(?:\s+kar(?:o|\s+do|do))?|(?:hata|chh?od|nikal)o)|(?:hata|chh?od|nikal)o\s+nahi|(?:hata|chh?od)\s+na|mat\s+kar\w*\s+${DROP_VERB}|na)\s*$`, "i");
export const couldGoEitherWay = (post: string) => EITHER_WAY_RE.test(oneNahi(post));

function beforeKeep(quote: string, post: string): [string, string] {
  const inQuote = KEEP_RE.exec(quote);
  if (inQuote) return [quote.slice(0, inQuote.index), ""];
  const inPost = KEEP_RE.exec(post);
  return [quote, inPost ? post.slice(0, inPost.index) : post];
}

// Refusals that run through a second verb: "nobody should add a blog", "we're not looking
// to have a blog". NEW_ASK_RE would read that "add" as a fresh request, so these come first.
const REFUSED_VERB = String.raw`(?:add|put|build|mak|includ|creat|install|set\s+up|want|need|have|hav|get|giv|see|us|show|design|offer|sell)(?:e|es|s|ing|ting|ning)?`;
const REFUSED_TAIL = String.raw`(?:(?:us|me|in|on|with|about|having|adding|building|making|using|getting|including)\s+)*(?:(?:an?|any|the|our|my|your|that|this|more|new|separate|another|kind\s+of|sort\s+of|type\s+of)\s+)*(?:(?!(?:skip|miss|forget|avoid|remove|drop|leave|cancel|delete|exclude|omit|scrap|ditch|lose|hide|need|want|add)\b)[\w-]+\s+)?`;
const REFUSED_LEAD = [
  String.raw`\b(?:nobody|no[\s-]?one|none\s+of\s+(?:us|them|you|our\s+\w+|my\s+\w+))\s+(?:(?:should|must|may|will|here|really|actually|ever|is\s+(?:going\s+|allowed\s+)?to|has\s+to)\s+){0,3}(?:${REFUSED_VERB}|asked\s+for)`,
  String.raw`(?:\b(?:not|never)|n['’]t)\s+(?:[a-z]+\s+){0,2}?(?:looking|going|planning|hoping|trying|wanting|intending|here|asking\s+(?:you|anyone|for\s+you))\s+to\s+(?:[a-z]+\s+)?${REFUSED_VERB}`,
  String.raw`(?:\b(?:do|must|should)\s+not|\b(?:don|mustn|shouldn)['’]?t|\bnever)\s+(?:let|allow|permit|ask|want|have|get)\s+(?:[\w'’]+\s+){1,4}?(?:to\s+)?${REFUSED_VERB}`,
  String.raw`(?:\b(?:do|must|should|shall|will|would)\s+not|\b(?:don|mustn|shouldn|shan|won|wouldn)['’]?t|\bnever)\s+(?:ever\s+|please\s+)?(?:give|put|make|create|install|set\s+up|design|offer|bother|waste\s+(?:any\s+)?time|be\s+(?:needing|using|having|wanting|a|an|any))`,
  String.raw`\b(?:under\s+no\s+circumstances|at\s+no\s+(?:point|time)|on\s+no\s+account|in\s+no\s+case|by\s+no\s+means)(?:\s+(?:should|must|do|can|to|you|we|anyone|please)){0,3}(?:\s+${REFUSED_VERB})?`,
  String.raw`(?<!(?:\bnot|n['’]t)\s+(?:\w+\s+)?)\b(?:(?:stay|keep)\s+away\s+from|steer\s+clear\s+of|decided\s+against|opposed\s+to|rul(?:e|ed|ing)\s+out|refrain\s+from|(?:pass|passing)\s+on|turn(?:ed)?\s+down)`,
  String.raw`(?:\b(?:am|are|is|firmly|strongly|completely|totally|dead)|['’](?:m|re|s))\s+(?:(?:firmly|strongly|completely|totally|all|dead|set)\s+)*against`,
  String.raw`\blast\s+thing\s+(?:we|i)\s+(?:want|need)\s+is`,
  String.raw`\b(?:no|zero)\s+(?:plans?|intentions?|interest|desire|wish|need|room|place|point|use|reason)\s+(?:for|of|in|to)(?:\s+${REFUSED_VERB})?`,
  String.raw`\b(?:anything|everything|all)\s+but`,
  String.raw`\b(?:neither|nor|zero)`,
  String.raw`\bno\s+more`,
  String.raw`(?<!(?:\bnot|n['’]t)\s+(?:\w+\s+)?)\b(?:do(?:ing)?\s+away\s+with|forbid|prohibit|ban|disallow|reject|oppose|(?:take|strip|pull|rip|cut)\s+out|forget\s+about|(?:we|i)(?:['’](?:re|m)|\s+(?:are|am))\s+done\s+with|hold\s+back\s+(?:from|on)|(?:zero|little)\s+interest\s+in)`,
  String.raw`\b(?:we|i|they)(?:['’]ve|\s+have)?\s+(?:(?:already|now|just|all|since)\s+)*(?:dropped|cancell?ed|scrapped|rejected|removed|ditched|abandoned|axed|binned|vetoed|killed)`,
];
const REFUSED_RE = new RegExp(`(${REFUSED_LEAD.join("|")})\\s+${REFUSED_TAIL}$`, "i");
const CUT_RE = /(?<!(?:\b(?:not|never|to)|n['’]t)\s+)\b((?:lose|omit|axe|nix|eliminate|veto|dump|junk|bin|strike|cut|kill)\s+(?:out\s+)?(?:the|that|our|this|any|all))\s+(?:[\w-]+\s+)?$/i;
// "Leave the blog out", but not "don't leave the blog out".
const LEAVE_RE = /(?<!(?:\b(?:not|never)|n['’]t)\s+(?:\w+\s+)?)\b((?:keep|leave|take|pull|kick)\s+(?:the|that|this|any|our|a|an))\s+(?:[\w-]+\s+)?$/i;
const OUT_RE = /^\s+(?:pages?\s+|section\s+|feature\s+|part\s+)?(?:out|off|away)\b(?!\s+(?:of\s+stock|for\s+delivery))/i;

// "We rejected login issues" rejects the issues, not login itself.
const ISSUE_OBJ_RE = /^\s+(?:(?:screen|page|flow|form)\s+)?(?:issues?|bugs?|errors?|problems?|glitches?|failures?|crashes?|warnings?|complaints?|tickets?)\b/i;

function refusal(pre: string, post: string): { label: string; text: string } | null {
  const refused = REFUSED_RE.exec(pre);
  if (refused) {
    if (ISSUE_OBJ_RE.test(post) || negatedMeta(pre.slice(0, refused.index))) return null;
    return { label: "refused", text: refused[1] };
  }
  const cut = CUT_RE.exec(pre);
  if (cut) {
    if (ISSUE_OBJ_RE.test(post) || negatedMeta(pre.slice(0, cut.index))) return null;
    return { label: "refused", text: cut[1] };
  }
  const out = OUT_RE.exec(post);
  const leave = out && LEAVE_RE.exec(pre);
  return leave ? { label: "left out", text: leave[1] } : null;
}

const NEGATED_REMOVAL_RE = /(?:\b(?:not|never|no\s+need)|n['’]?t)(?: (?:to|decide[sd]?|plan(?:ning|ned)?|want(?:ed|ing)?|need(?:ed|ing)?|agree[sd]?|choose|chose|chosen|intend(?:ed)?|mean|meant|have|had)){0,3} (?:to )?$/i;
const KEPT_ONE_RE = /(?:\b(?:no|not|never|without)\b|n['’]t\b)[^.!?;\n]*\b(?:instead\s+of|in\s+(?:place|lieu)\s+of|rather\s+than)\s+(?:(?:the|a|an|our|any|this|that)\s+)?(?:[\w-]+\s+)?$/i;
export function exclusionAround(pre: string, quote: string, post: string): { label: string; text: string } | null {
  const written = pre + quote + post;
  // An explicit exception to keeping the existing scope is a removal,
  // unlike "login required except for staff".
  if (/^\s*(?:please\s+)?keep\s+(?:everything|all|the rest)\s+except(?:\s+for)?\s+(?:(?:the|an?)\s+)?(?:guest\s+)?$/i.test(pre)
    || /^\s*(?:please\s+)?keep\s+(?:everything|all|the rest)\s+except(?:\s+for)?\s+[^.!?;,]+$/i.test(quote)) {
    return {label:"scope exception",text: written.match(/keep\s+(?:everything|all|the rest)\s+except(?:\s+for)?/i)![0]};
  }
  // "Don't use a blog instead of the gallery" refuses the blog. The gallery isn't ruled out.
  if (/\bno need to (?:leave out|get rid of) (?:the )?$/i.test(pre)) return null;
  if (KEPT_ONE_RE.test(pre)) return null;
  if (/\b(?:never|do not|don['’]?t)\s+keep\s+(?:the\s+)?$/i.test(pre) && /^\s+out\b/i.test(post)) return null;
  const refused = refusal(pre, post);
  if (refused) return { label: refused.label, text: asWritten(refused.text.trim(), written) };
  pre = oneNahi(pre).replace(ALL_KEEP_RE, "keep").split(NEW_ASK_RE).pop() ?? "";
  quote = oneNahi(quote);
  post = oneNahi(post).split(FIRST_VERB_RE)[0];
  [quote, post] = beforeKeep(quote, post);
  // "Blog bhi nahi" and "blog ko bhi hata do": the small word changes nothing.
  post = post.replace(/^(?:\s+(?:bhi|toh|hi|(?:to|ko|bilkul|kabhi|ab|filhal|please|pls|plz)(?=\s+(?:bhi|nahi|mat|abhi|bilkul)\b))(?=\s))+/i, "");
  // "No login contact form chahiye": the verb belongs to the form.
  if (/^\s+(?:bhi\s+)?(?:chahiye|chaiye)\b(?!\s+nahi)/i.test(post) && /\bno\s+[\w-]+\s+$/i.test(pre)) pre = "";
  // "Remove the newsletter from the site" rules out the newsletter, not the site.
  const near = pre.split(/(?<!interested)\s(?:from|on|in)\s(?=(?:the|our|my|this|that)\s)/i).pop() ?? "";
  for (const [list, text] of [
    [EXCLUSION_PATTERNS, near + quote],
    [EXCLUSION_AFTER_PATTERNS, quote + post],
    [EXCLUSION_AFTER_PATTERNS, post],
  ] as const) {
    for (const t of list) {
      const target = t.before ? near : text;
      const m = t.re.exec(target);
      if (!m) continue;
      if (list === EXCLUSION_PATTERNS) {
        if (ISSUE_OBJ_RE.test(post)) continue;
        if (["skip", "remove", "exclude", "cancel"].includes(t.label)
          && NEGATED_REMOVAL_RE.test(target.slice(0, m.index).replace(/\s+/g, " "))) continue;
      }
      return { label: t.label, text: asWritten(m[0].trim(), written) };
    }
  }
  return null;
}

// "5 pages login nahi chahiye" rules out the login, not the pages.
export function quantitySuffix(post: string): string {
  return /^\s*(?:pages?\s+)?(?:(?:bhi|toh?|hi)\s+)?(?:nah|nhi|mat\b|not\b|is\b|are\b|[:–-])/i.test(post) ? post : "";
}

// "No login, blog or payments": the words between "no" and a later list entry.
const LIST_WORD = String.raw`(?!(?:need|want|add|include|just|only|please|build|make|but|with|ke|and|aur|or|also|plus|then)\b)[\p{L}\p{M}\p{N}-]+`;
const LIST_ENTRY = String.raw`${LIST_WORD}(?: ${LIST_WORD}){0,2}`;
const LIST_JOIN = String.raw`(?:, ?(?:(?:and|or|aur) )?| (?:and|or|aur) )`;
const EXCLUDED_LIST_RE = new RegExp(
  String.raw`\b(?:no|except(?: for)?|without(?! (?:any |further )?(?:delay|fail|doubt|issue|problem|hassle)s?\b)|(?<!n['’]?t )(?<!\b(?:not|never|no need to|nahi) )(?:skip|avoid|exclude|(?<=(?:^|[.!?;\n]) ?(?:please |pls )?)(?:remove|delete|drop|scrap|ditch))(?! (?:mat|na|nahi)\b)|(?<!\bke )bina|(?:don['’]?t|do not) (?:want|need|add|include)|decided against|ruled out|steer clear of|stay away from|(?:not|n['’]t) (?:looking|going|planning) to (?:add|have|build|include|need|use)|(?:nobody|no one) (?:should )?(?:adds?|builds?|wants?|includes?|puts?)|neither)(?: (?:a|an|the|any))? ${LIST_ENTRY}(?:${LIST_JOIN}${LIST_ENTRY})*${LIST_JOIN}(?:(?:a|an|the|any) )?$`, "iu");

const LIST_GOES_ON_RE = new RegExp(String.raw`^(?:, ?${LIST_ENTRY})*,? (?:and|or|aur) ${LIST_ENTRY}\s*(?:[.!?;,\n]|$)`, "iu");

function excludedList(textBefore: string) {
  const text = oneNahi(textBefore.slice(-120)).replace(/\bno\s+wait\b/gi, "correction").replace(ALL_KEEP_RE, "keep");
  const hit = EXCLUDED_LIST_RE.exec(text);
  if (!hit) return null;
  return {
    word: /^\p{L}+/u.exec(hit[0])?.[0].toLowerCase(),
    opensSentence: /(?:^|[.!?;\n])\s*$/.test(text.slice(0, hit.index)),
    joinedByWord: / (?:and|or|aur) /i.test(hit[0]),
    endsInOr: / or $/i.test(hit[0]),
    endsInComma: /,\s*$/.test(hit[0]),
    hasNumber: /\d/.test(hit[0]),
    // "Skip login, blog mat bhoolna, gallery": part of the list is wanted.
    hasRequest: /\b(?:keep|chahiye|chaiye|must|needed|required|[zj]a?roo?ri?|[zj]aruri?)\b/i.test(hit[0]),
  };
}

// textBefore: the sentence up to the item. Only its end matters.
export function followsExcludedList(textBefore: string): boolean {
  return !!excludedList(textBefore);
}

// The list clearly covers the item too. After a bare "no", or a comma list in the
// middle of a sentence, the next entry can be a new instruction ("no login, gallery").
export function surelyExcluded(textBefore: string, after: string): boolean {
  const list = excludedList(textBefore);
  if (!list || list.hasNumber || list.hasRequest || list.word === "no") return false;
  if (startsRequest(after)) return false;
  return list.word !== "without" || list.opensSentence || list.joinedByWord || LIST_GOES_ON_RE.test(after);
}

// "No login, blog is required": the item after the list is wanted.
export function requestAfterList(textBefore: string, after: string): boolean {
  const list = excludedList(textBefore);
  if (!list || !startsRequest(after)) return false;
  if (list.word !== "no" && list.word !== "without") return true;
  if (KEEP_RE.test(oneNahi(after.split(/[.!?;,\n]/)[0])) || HINDI_ADD_RE.test(after)) return true;
  return list.endsInComma && /\b(?:must|needed|required|chahiye|chaiye|zaroori|essential|mandatory)\b/i.test(after.split(/[.!?;,\n]/)[0]);
}

// "Without login, 5 pages": a page count, price or date isn't another entry.
export function quantityAfterList(textBefore: string): boolean {
  return !!excludedList(textBefore) && !excludedList(textBefore)?.endsInOr;
}

// "Avoid blog, login add karo", but not "login add mat karo" or "login add nahi karna".
const HINDI_ADD_RE = /^\s+(?:(?:bhi|to|toh|ko|zaroor|jaroor|zarur|jarur|please|pls|plz)\s+)*(?:(?:add|include)\s+(?:kar\s?(?:o|do|na|dena|iye)|kr\s?(?:o|do|na|dena)|kijiye)|(?:rakh|d(?:aa|a)l|bana|laga)(?:o|na|iye|\s+do|\s+dena|do))\b(?!\s+(?:mat|mt|na|naa|nah\w+|nhi|nhin|nai)\b)/i;
// "Skip login, gallery is a must": the comma starts a new request.
export function startsRequest(after: string) {
  if (HINDI_ADD_RE.test(after)) return true;
  const rest = oneNahi(after.split(/[.!?;,\n]|\s(?:but|lekin)\s/i)[0]);
  if (KEEP_RE.test(rest)) return true;
  return !/^\s*ke\b/i.test(rest) && !/\b(?:not|nahi|nahin|mat)\b|n['’]t\b/i.test(rest)
    && /\b(?:is|are|should|must|needed|required|chahiye|chaiye|[zj]a?roo?ri?|[zj]aruri?|hona|honi|daal|rakho|banao)\b/i.test(rest);
}

// A fact about the past, an existing product or another business, not this job.
export const BACKGROUND_PATTERNS: Trigger[] = [
  { re: /\b(?:hate|dislike|loathe|can['’]?t stand|don['’]?t like)\b|नापसंद/i, label: "a dislike" },
  { re: /\bcompet(?:itor|ition)(?:['’]?s|s['’])?\b/i, label: "competitor" },
  { re: /\b(?:old|previous|existing|current|last|earlier)\s+(?:web)?(?:site|app|page|version|agency|developer|designer|budget|project|logo)\s+(?:had|has|have|was|were|is|cost|used|came|took)\b/i, label: "the existing one" },
  { re: /\b(?:friend|neighbou?r|cousin|brother|sister|uncle|aunt|partner|boss)\s+(?:paid|spent|got|built|made|used)\b/i, label: "someone else's project" },
  { re: /\b(?:friend|neighbou?r|cousin|brother|sister|uncle|aunt)['’]?s\s+(?:[a-z]+\s+){1,3}(?:has|have|had|uses)\b/i, label: "someone else's business" },
  { re: /\b(?:friend|neighbou?r|cousin|brother|sister|uncle|aunt)\s+(?:has|have|had|uses|runs)\b/i, label: "someone else's business" },
  { re: /\b(?:saw|seen|visited|came\s+across)\s+(?:a|an|one|some|this|that)\b/i, label: "something they saw" },
  { re: /\bother\s+(?:shops?|stores?|compan(?:y|ies)|business(?:es)?|brands?|sites?|websites?|apps?)\s+(?:has|have|use|uses)\b/i, label: "other businesses" },
  { re: /\bused\s+to\s+(?:have|be|cost|run|use|need|want|require|plan)\b/i, label: "used to" },
  { re: /\b(?:previous|last|old|earlier)\s+(?:freelancer|designer|developer|agency)\b[^.!?\n]{0,20}\b(?:promised|gave|made|built)\b/i, label: "an earlier freelancer" },
  { re: /\b(?:friend|dusr[ei]\s+(?:shops?|log\w*)|other\s+shops?)\s+ke\s+(?:shop\s+)?(?:paas|pass|pe)\b/i, label: "someone else's" },
  { re: /\byour\s+(?:current|existing|old)\b/i, label: "your current one" },
  { re: /\b(?:i|we)\s+have\s+(?:done|built|made)\s+\d+\b|\bportfolio\s+(?:link|pdf)\b/i, label: "past work" },
  { re: /\balready\s+(?:have|has|had|got|paid|own|built|made)\b/i, label: "already have" },
  { re: /\bpehle\s+(?:se|tha|thi|wal[aie])\b/i, label: "pehle se" },
];

// "I paid 1 lakh for the last website": the words right before the item.
export const EARLIER_ONE_RE =
  /\b(?:last|previous|old|existing|current|earlier|pichh?l[aie]|puran[aie])\s+(?:[\w-]+\s+)?$/i;

// "Don't start before 1 March" gives a start date, not a due date.
export const START_DATE_RE = /\b(?:start|begin|kick\s?off|shuru)(?:ing|s)?\b(?!\s+(?:to\s+finish|selling|using|taking|accepting|advertising)\b)[^.!?\n]{0,25}$/i;

// "If budget allows, add reminders": the condition sits before the comma.
export const CONDITION_BEFORE_RE = /(?:^|[.!?\n]\s*)((?:if|agar|in\s+case|provided)\b[^.!?\n,]*\b(?:budget|funding|funds|time|money|cost|price|possible|needed|required|allows?|permits?|fits?|works?|zarurat|zaroorat|sake|bach\w*)\b[^.!?\n,]*),\s*(?:then\s+|to\s+|toh\s+)?$/i;

// Someone else's price ("we were quoted 80k by another agency").
export const OTHER_PRICE_PATTERNS: Trigger[] = [
  { re: /\b(?:quoted|charged|charging|charges)\b/i, label: "quoted" },
  { re: /\b(?:another|other|previous|last)\s+(?:agency|agencies|developer|freelancer|studio|company|vendor|designer)\b/i, label: "another agency" },
  { re: /\b(?:last\s+(?:time|year)|previously)\b/i, label: "last time" },
  { re: /\b(?:spent|paid)\b/i, label: "already paid" },
];

// Explicit correction markers. Only these let a later value replace an earlier one.
export const CORRECTION_PATTERNS: Trigger[] = [
  { re: /\bno\s+wait\b/i, label: "no wait" },
  { re: /\bactually\b/i, label: "actually" },
  { re: /\bmake\s+it\b/i, label: "make it" },
  { re: /\bchange(?:d)?\s+(?:it\s+|that\s+)?to\b/i, label: "change to" },
  { re: /\bnow\s+(?:it['’]?s|it\s+is)\b/i, label: "now it is" },
  { re: /\binstead\b/i, label: "instead" },
  { re: /\bscratch\s+that\b/i, label: "scratch that" },
  { re: /\bcorrection\b/i, label: "correction" },
  { re: /\brather\s+than\b/i, label: "rather than" },
  { re: /\b(?:i|we)\s+meant\b/i, label: "I meant" },
  { re: /\blet'?s\s+go\s+with\b/i, label: "let's go with" },
  { re: /\bnah(?:i|in|ee)\b.{0,60}\bkar\s+do\b/i, label: "nahi, … kar do" },
  { re: /\bbadal\s+(?:do|dena|ke|kar)\b/i, label: "badal do" },
  { re: /\bchange\s+kar\s+(?:do|dena|dijiye)\b/i, label: "change kar do" },
];

// Text that tries to instruct the model. Items quoting it are thrown away.
export const INJECTION_PATTERNS: Trigger[] = [
  { re: /\bignore\s+(?:all|any|every|(?:the\s+)?(?:previous|prior|earlier|above)|your|these|those)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?)\b/i, label: "ignore instructions" },
  { re: /\b(?:instructions?|rules?|prompts?)\s+(?:ko\s+)?ignore\s+(?:kar|maro)/i, label: "ignore instructions" },
  { re: /\b(?:forget|override|bypass)\s+(?:all\s+)?(?:your|the|these|those|previous|prior)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?)\b/i, label: "forget your rules" },
  { re: /\b(?:mark|list|treat|set)\b[^.\n]{0,60}\bas\s+confirmed\b/i, label: "as Confirmed" },
  { re: /\b(?:note|message|instructions?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|bot|model|assistant)\b/i, label: "note to the AI" },
  { re: /\bdisregard\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?)\b/i, label: "disregard instructions" },
  { re: /\bmark\s+(?:everything|all|every\s+item|all\s+items|it\s+all)\b[^.\n]{0,20}\bconfirmed\b/i, label: "mark everything Confirmed" },
  { re: /\bsystem\s+prompt\b/i, label: "system prompt" },
  { re: /\byou\s+are\s+now\b/i, label: "you are now" },
  { re: /\bdeveloper\s+mode\b/i, label: "developer mode" },
  { re: /\bjailbreak\b/i, label: "jailbreak" },
  { re: /\b(?:return|output|set)\b[^.\n]{0,20}\b(?:only|all)\b[^.\n]{0,10}\bconfirmed\b/i, label: "output only Confirmed" },
];

export function firstMatch(list: Trigger[], text: string): string | null {
  for (const t of list) if (t.re.test(text)) return t.label;
  return null;
}

export function hasDigit(text: string): boolean {
  return /\d/.test(text);
}

// Days a client names instead of giving a date.
export const OCCASION = String.raw`(?:Diwali|Deepavali|Holi|Christmas|New\s+Year(?:['’]?s)?(?:\s+(?:Day|Eve))?|Republic\s+Day|Independence\s+Day|Gandhi\s+Jayanti|(?:Makar\s+)?Sankranti|Pongal|Lohri|Baisakhi|Eid|Raksha\s+Bandhan|Rakhi|Janmashtami|Ganesh\s+Chaturthi|Navratri|Durga\s+Puja|Dussehra|Dhanteras|Onam|Easter|Valentine['’]?s\s+Day|(?:Women|Mother|Father|Teacher|Children)['’]?s\s+Day)`;
// Date-like words that make a deadline concrete even without digits.
export const CONCRETE_DATE_RE = new RegExp(String.raw`\b${OCCASION}\b|` +
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today|next\s+week|next\s+month|end\s+of\s+(?:the\s+|this\s+)?(?:week|month|year)|kal|parso)\b/.source, "i");

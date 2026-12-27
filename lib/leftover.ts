// "Safe" needs every part of the client's message to be in the brief. No list of phrases can
// name every way to ask for something, so this works the other way round: whatever isn't in the
// brief, a greeting, a remark about the client or plain connecting words is left over.
import type { ReviewItem } from "./contracts";
import { costlyTerms } from "./costly";
import { scopeCoverage } from "./coverage";
import { hasHindi, hinglish, readHindi } from "./hindi";
import { agreesTo, parseThread, withoutNotices } from "./threads";
import { INJECTION_PATTERNS } from "./triggers";

const set = (words: string) => new Set(words.trim().split(/\s+/));

const PLAIN = set(`
  a an the this that these those it its he she they them him her his hers their theirs we us our ours i me my mine myself ourselves yourself himself herself itself themselves you your yours who whom whose which what when where why how
  be am is are was were been being do does did done doing have has had having will would shall should can could may might must cannot not no nor
  don doesn didn isn aren wasn weren won wouldn shouldn couldn hasn haven hadn mustn ain t s d m ll re ve im ive id youre its thats lets dont doesnt didnt cant wont isnt arent
  and or but so if plus then than because since while until till although though as at by for from in into of off on onto out over to towards under up upon with within without about above after
  again against all almost already also always among any anything anyway around away back before behind below between both during each either else enough ever every everything everyone everybody except few
  first further here just last later least less little lot lots many maybe more most much near neither never next nobody none nothing now often once one ones only other others otherwise own per perhaps
  please pls plz quite rather really right same several some someone somebody something soon still such sure there therefore thing things through together too usually very way well whatever whenever
  whole yes yet yeah yep nope no ok okay etc two three four five six seven eight nine ten dozen hundred couple today yesterday tomorrow
  um umm uh uhh hmm oh so basically matlab yaani arre arey
  need needs needed needing want wants wanted like likes liked love loved hope hoping expect expecting expected wish prefer think thinks thinking thought know knows believe feel guess mean means say says said tell told ask asked asking talk talked
  discuss discussed speak spoke spoken see seen saw look looks looking looked find found get gets getting got give gives giving gave given take takes taking took taken put make makes making made create creates creating created
  build building built develop developing developed add adds adding added include includes including included use uses using used work works working worked keep keeps let go goes going went gone come comes coming came start starts
  starting started begin finish finished complete completed ready try trying tried set plan planning planned require requires required requirement requirements requesting want able decide decided forget forgot wait waiting reply respond revert
  website websites web site sites app apps application page pages project projects online version feature features functionality option deadline budget launch launched live done scope brief shop shops store stores business company timeline schedule time times
  cost costs costing charge charges charged fee fees rate rates suggest suggests suggested recommend recommended referred advance
  hi hii hello hey dear sir madam maam mam sirji ji bhai bhaiya bro namaste namaskar good morning afternoon evening night thanks thank thankyou dhanyavad shukriya thx regards cheers kindly sorry welcome great nice cool awesome perfect fine
  hear hearing details detail step steps bad worse experience technology technical tech open opens opened office grow growing busy
  instead place lieu replace replaced anyone hire hired hiring seeking searching subject ps note notes sounds sound final pakka pukka confirm confirmed
  india indian mumbai delhi bangalore bengaluru hyderabad chennai kolkata pune ahmedabad surat jaipur lucknow kanpur nagpur indore thane bhopal vizag patna vadodara ghaziabad ludhiana agra nashik faridabad meerut rajkot varanasi amritsar noida gurgaon gurugram kochi coimbatore mysore mysuru chandigarh goa
  hope wishes sincerely respected team friend friends cousin boss partner owner wife husband brother sister father mother son daughter uncle aunt
  best better beautiful attractive simple clean modern professional premium elegant fancy minimal easy proper basic normal standard quality new old existing current previous another small big large latest stylish decent lovely amazing excellent
  meet met meeting call calls calling fast quick quickly slow serious possible ideally flexible minimum maximum min max non ahead rush hurry lol long short term
  customer customers client clients user users visitor visitors people person guest guests member members student students parent parents patient patients staff buyer buyers manager managers
  important necessary mandatory compulsory essential must necessary definitely absolutely actually basically simply exactly especially mainly mostly probably
  satisfied satisfaction pleased happy timing approved agreed fix fixed
  mera meri mere merko matalab galati tera teri tere tumhari tumhare inka inki inke galti galat ruko suno dekho bolo batao bataiye bilkul bhool bhoolna bhulna bhoolo bhul bol bola boli bolta bolti bolte bole keh kaha kehta kehti kehte raha rahi rahe mt kro krna krdo kardo krni krne
  part highly greatly truly extremely incredibly particularly helpful useful handy super ideal appreciated beneficial valuable optional vital crucial critical key priority fun convenient fantastic wonderful brilliant matter matters worth worthwhile pleasant neat impressive interesting unnecessary pointless useless
  reader readers audience shopper shoppers viewer viewers
  reasonable affordable negotiable urgent urgently asap freelancer developer designer available interested problem design designs designed designing drop dropped remove removed leave skip avoid
  minute minutes hour hours day days week weeks month months year years fortnight weekend monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december
  jan feb mar apr jun jul aug sep sept oct nov dec summer winter monsoon diwali holi eid christmas navratri durga puja pongal onam morning noon midnight din dino hafta hafte haftey haphte mahina mahine mahino saal subah shaam
  hai hain ho hoon hun hu hona hoga hogi honge tha thi thhe ka ke ki ko se mein me mai main men par pe tak aur ya lekin magar bhi hi toh to na nahi nahin nhi mat bas sirf ek do teen char paanch das koi kuch sab sabhi yeh ye woh wo is us iska uska iski apna apni apne apana apani apane mera meri mere
  hamara hamari hamare humara humari humare hamen hamein humein hume hum hame mujhe mujhko aap aapka aapki aapke aapko tum tumhara unka unki unke jo jisme jismein jis jisse jab tab agar kya kaise kab kahan kitna kitne kitni chahiye chaiye usse
  chahta chahte chahti chal chale chalega chalegi chalta chalti jayega jayegi jaega banega banegi lagega lagegi theek thik sahi pasand karun karu karoon karunga karungi karna karni karo kar karke karte karta karti karoge karenge kare karein dena deni do de den dijiye dijiyega lena lene le banana banani banao bana banwana banwani banwaana banaye banado banaiye dedo batao bataiye bataie bolo bol lo si sa dono sake saken sakein sakte sakta sakti sakun dekh dekhna dekhe dekhen grahak log logon phis fis check kitana kitane kitani kharch kharcha paisa paise rupees rupaye tension lagega lagenge loge aega ayega aayega aaega dijie dijiye deejiye kaam
  haan han daal dal daalo dalo daalna dalna rakho rakhna rakhe lagao lagana dukan dukaan hatana hata hatao bina kripya kripaya javab jawab kimat keemat nam naam
  saath sath liye wala wali wale waala waali accha acha achha achchha badhiya sundar jaldi thoda thodi zyada jyada kam bahut bohot ekdum abhi baad pehle aaj zaroori jaroori zaruri zaroor zaroorat zarurat chhota chhoti chota choti bada badi naya nayi purana purani
`);

const STOP = String.raw`(?!(?:with|that|which|where|who|and|to|so|but|having|including|by|under|within|before|after|for|must|should|needs?|wants?|is|are|has|have|can|will)\b)`;
const WORD = String.raw`[\p{L}\p{M}\p{N}'’&-]{1,30}`;
const LINKING = String.raw`(?!(?:With|And|For|That|Which|Where|Who|Having|To|Or|But|So|We|I|It|Is|Need|Needs|Want|Should|Must|Please|Also|By|Before|Budget|Can|Will|The|An?)\b)`;
const NAME = String.raw`${LINKING}[A-Z][\p{L}\p{M}'’&-]{0,30}(?:[ \t]+${LINKING}[A-Z][\p{L}\p{M}'’&-]{0,30}){0,3}`;
const LANGUAGE = String.raw`(?!(?:Hindi|English|Tamil|Telugu|Marathi|Bengali|Gujarati|Kannada|Malayalam|Punjabi|Urdu|Arabic|French|Spanish|German|Excel|Google|PDF|Tally|WhatsApp|Instagram|Facebook)\b)`;
// One word here. "Navi Mumbai" and "Jubilee Hills" are read on, by their capitals, in `placeEnd`.
const TOWN = String.raw`${LANGUAGE}${STOP}(?!\d)(?:(?:new|navi|old|greater|north|south|east|west|central)\s+)?${WORD}`;
const WHERE = String.raw`(?:(?:\s+(?:is|are))?(?:\s+(?:based|located|situated))?\s+(?:in|at|near|from)\s+${TOWN}|(?:\s+hai)?\s+${TOWN}\s+(?:mein|me|main)\b)?`;
const OUR = String.raw`(?:my|our|his|her|their|mera|meri|mere|hamar[aie]|humar[aie]|apn[aie]|apan[aie])`;
const TRADE = String.raw`(?:dentist|doctor|vet|lawyer|photographer|artist|teacher|tutor|chef|baker|tailor|plumber|electrician|consultant|architect|writer|author|musician|dancer|coach|trainer|accountant|carpenter|florist)`;
const PLACE = String.raw`(?:${TRADE}s?|shops?|stores?|business|company|start-?up|firm|brand|office|agency|studio|clinic|klinik|hospital|aspatal|school|skul|college|kolej|university|institute|academy|cent(?:re|er)|classes|coaching|restaurant|restorent|caf[eé]|bakery|bekari|dhaba|hotel|hotal|resort|gym|salon|sailun|spa|boutique|showroom|factory|farm|ngo|sanstha|trust|foundation|temple|mandir|club|society|association|community|family|practice|workshop|garage|pharmacy|hostel|homestay|guest\s+house|venue|shelter|library|museum|church|mosque|gurudwara|theatre|theater|market|mall|supermarket|nursery|parlou?r|lab|outlet|franchise|enterprise|organi[sz]ation|institution|consultancy|vyapar|dukaa?n)`;
const PURPOSE = String.raw`(?:wedding|marriage|birthday|anniversary|engagement|party|event|function|conference|exhibition|fest|festival|reunion|art|artwork|paintings?|photography|photos|music|band|podcast|channel|book|novel|poetry|writing|truck|stall|kiosk|cart|kitchen|canteen|stand|work|services?)`;
const END = String.raw`(?=\s*(?:[.,;!?\n]|$|(?:and|but|so|aur|lekin|isliye)\b))`;
// What says who the client is or how the deal is made, and nothing about the product.
const CONTEXT = [
  // "for my yoga studio in Pune", "our dental clinic", "a small NGO"
  new RegExp(String.raw`\b(?:(?:${OUR}|an?|the|this|ek)\s+)?(?:${STOP}${WORD}\s+){0,3}${PLACE}(?!\p{L})(?:\s+of\s+(?!\d)${WORD})?${WHERE}`, "giu"),
  new RegExp(String.raw`\bfor\s+(?:${OUR}|an?|the)\s+(?:${STOP}${WORD}\s+){0,3}${PURPOSE}${WHERE}(?=\s*(?:[.,;!?\n]|$|(?:with|and|but|so|that|which|where|having)\b))`, "giu"),
  // "We run a bakery and sell cakes" stops at "and".
  new RegExp(String.raw`\b(?:(?:we|i)\s+(?:run|own|manage|operate|opened|started|am|are)|i['’]m|we['’]re)\s+(?:an?|the)(?:\s+${STOP}${WORD}){1,5}(?:\s+(?:with|for|in|on)\s+(?!\d)${WORD}(?:\s+(?!\d)${WORD})?${END})?${WHERE}`, "giu"),
  new RegExp(String.raw`(?:^|[\n.!?,]\s*|\b(?:and|so)\s+)(?:we|i)\s+(?:(?:also|mainly|mostly|hand)\s+)?(?:sell|make|bake|cook|teach|manufacture|stitch|export|import|shoot|paint|repair|rent|cater|perform|deal\s+in|speciali[sz]e\s+in|work\s+(?:with|in|as))(?:\s+(?!\d)${WORD}){1,6}${END}`, "giu"),
  new RegExp(String.raw`${PLACE}\s+(?:works?\s+(?:with|in|for)|sells?|makes?|teaches)(?:\s+${STOP}(?!\d)${WORD}){1,4}`, "giu"),
  new RegExp(String.raw`\b(?:main|mai|hum|ham)(?:\s+(?!\d)${WORD}){1,6}\s+(?:chala|bech|bana|padha)\p{L}*(?:\s+(?:hoon|hun|hu|hain|hai))?`, "giu"),
  new RegExp(String.raw`(?:\b(?:my|our)\s+)?\b(?:old|current|existing|present|previous|last)\s+(?:website|web\s+site|site|app|page|one|developer|designer|freelancer)\s+(?:is|was|looks?|got|became|has\s+become|stopped)(?:\s+(?!\d)${WORD}){1,4}${END}`, "giu"),
  new RegExp(String.raw`(?<![\p{L}])(?:[Mm]y\s+name\s+is|[Mm]era\s+na+m|[Tt]his\s+is|I\s+am|I['’]m|[Mm]yself)\s+(?:${NAME}|[a-z]+(?=\s+hai))(?:\s+(?:from|of|at)\s+${NAME})?`, "gu"),
  new RegExp(String.raw`(?:^|[\n.!?]\s*)(?:hi+|hello|hey|dear|namaste|namaskar)\s+${WORD}(?:\s+(?:ji|sir|bhai|bhaiya))?(?=\s*[,!.\n]|\s*$)`, "giu"),
  new RegExp(String.raw`\b(?:[Rr]egards|[Tt]hanks|[Tt]hank\s+you|[Tt]hx|[Cc]heers|[Ss]incerely|[Dd]hanyavad)\b[\s,!.–-]*${NAME}(?=\s*(?:\n|$))`, "gu"),
  /\b(?:how\s+much|what)\b[^.!?\n]{0,40}\b(?:cost|charge|price|rate|quote|fees?)\b(?:[^.!?\n]{0,30}\?)?/gi,
  /\b(?:share|send|give|tell)\s+(?:me|us)\s+(?:\w+\s+){0,2}(?:quote|quotation|price|cost|estimate|rate|portfolio|timeline|proposal)\b|\b(?:share\s+)?your\s+(?:best\s+|final\s+|lowest\s+)?(?:quote|quotation|price|cost|charges?|estimate|rates?|portfolio|past\s+work|previous\s+work|work|profile|experience|availability|response)\b/gi,
  /\b(?:an?|the|final)\s+(?:\w+\s+)?(?:quote|quotation|estimate)\b(?!\s+(?:form|button|page|request|calculator|tool|generator|section))|\bquote\s+(?:me|for\s+(?:this|it|the\s+same))\b/gi,
  /\b(?:budget|deadline)\s+(?:stays?|remains?)\b|\b(?:i|we)(?:['’](?:d|ll)|\s+(?:can|could|will|would))?\s+(?:only\s+)?(?:pay|spend|afford)(?:\s+(?:half|full|the\s+rest|\d+%|in|advance|extra|more|on\s+time|upfront|later)\b)*/gi,
  /\b(?:can(?:['’]t|not)?|don['’]t\s+want\s+to|won['’]t|not)\s+(?:spend|pay|afford|go)\s+(?:more\s+than|above|over|beyond|up\s+to)\b/gi,
  /\b(?:price|cost|rate|budget)\b\s+(?:should|must|has\s+to|needs\s+to|is|can(?:not|['’]t)?|shouldn['’]?t|mustn['’]?t)\s+(?:not\s+)?(?:(?:be|go)\s+)?(?:(?:too|very|really|a\s+bit|a\s+little)\s+)?(?:reasonable|affordable|low|cheap|high|expensive|fair|tight|limited|flexible|negotiable|fixed|final|good)\b|\bnot\s+cost\s+(?:too\s+)?much\b/gi,
  /\b(?:(?:please|pls|can\s+you|could\s+you)\s+)?(?:help|guide)\s+(?:me|us)\b|\b(?:please|can\s+you|could\s+you)\s+help\b|\b(?:want|need|looking|plan\w*|like)\s+to\s+hire\b|\blooking\s+forward\s+to\s+(?:hearing|working)\b/gi,
  /\b(?:(?:please|pls|can|could|we|you|kindly|just)\s+)*(?:call|contact|reach|whatsapp|message|text|ping|email|mail|meet|phone)\s+(?:me|us|up|tomorrow|today|you)\b(?:\s+(?:on|at|back|by|over|to|anytime|any\s+time))*(?:\s+[+\d][\d\s-]{6,16}|\s+[^\s@]{1,40}@\S{1,40}|\s+(?:whatsapp|phone|call|mail|email|zoom)\b)?/gi,
  new RegExp(String.raw`\b(?:i|we)(?:['’]ll|\s+(?:will|can|shall))\s+(?:share|send|explain|tell|discuss|provide|give|wait)(?:\s+${WORD}){0,8}${END}`, "giu"),
  new RegExp(String.raw`\b(?:found|saw|know|heard\s+(?:of|about))\s+(?:you|about\s+you)(?:\s+(?:on|from|through|via|at)\s+(?:${WORD}\s*){1,2})?`, "giu"),
  /[^.!?\n]*\b(?:kab|kit(?:a?n[aei]))\b[^.!?\n]*\?/gi,
  /\b(?:my|our)\s+(?:contact\s+|phone\s+|mobile\s+|whatsapp\s+)?(?:number|no|email|mail\s+id|email\s+id)\b\s*(?:is|:)?\s*(?:[+\d][\d\s-]{6,16}|[^\s@]{1,40}@\S{1,40})/gi,
  new RegExp(String.raw`\b(?:got|found|took)\s+your\s+(?:number|contact|email|name|profile|reference)\b(?:\s+(?:from|through|on|via)\s+${WORD})?`, "giu"),
  /\b\d+\s*\+?\s*(?:years?|months?|weeks?|days?|hours?|minutes?|am|pm|din|hafte|mahine|saal)\b|\bsince\s+(?:19|20)\d\d\b/gi,
  /[^\s@,;:<>]{1,64}@[^\s@]{1,100}|(?<![\p{L}\d])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)|(?<!\S)\+\d[\d\s()-]{7,16}\d(?!\d)/gu,
  new RegExp(String.raw`\b(?:my|our|mer[ia]|hamar[ia])\s+(?:${WORD}\s+){0,3}(?:(?:is|at|hai)\s+|[:–-]\s*)?(?:https?:\/\/|www\.)\S+`, "giu"),
  // "My shop is open 24/7"
  /\b(?:open|available|khula|khuli)\s+(?:24\s*(?:[x\/]|hours?)\s*7?|round\s+the\s+clock|all\s+(?:day|night|week))/gi,
  // "Appointment booking" is booking, and a photo gallery is a gallery.
  /\b(?:appointment|class|room|table|ticket|seat|slot|visit)\s+(?=(?:booking|reservation)s?\b)|\b(?:photo|image|picture)s?\s+(?=galler(?:y|ies)\b)|\blive\s+(?=chat\b)/gi,
];

// "A website for Kumar Textiles" names the client. "For Online Exams" doesn't: "online" is an everyday word.
const CLIENT_NAME_RE = new RegExp(String.raw`\bfor\s+(${LANGUAGE}${NAME})(?=\s*(?:[.,;!?\n]|$|(?:with|and|that|which|having|in|at)\b))`, "gu");
const isName = (name: string) => name.split(/\s+/).every((w) => !PLAIN.has(w.toLowerCase()) && !/(?:ing|ion|ment|ance|ence)s?$/i.test(w));
const MORE_NAME_RE = new RegExp(String.raw`^(?:[ \t]+${LINKING}[A-Z][\p{L}\p{M}'’-]{0,30}){1,3}`, "u");
const placeEnd = (text: string, start: number, end: number) =>
  /\s(?:in|at|near|from)\s+[A-Z][^\s,.]*$/.test(text.slice(start, end)) ? end + (MORE_NAME_RE.exec(text.slice(end, end + 130))?.[0].length ?? 0) : end;

const PEOPLE = String.raw`(?:customers?|clients?|users?|visitors?|guests?|members?|students?|parents?|patients?|staff|buyers?|managers?|teams?|friends?|people|persons?|anyone|everyone|everybody|teachers?|trainers?|coaches|drivers?|riders?|doctors?|admins?|owners?|agents?|sellers?|vendors?|authors?|editors?|readers?|waiters?|employees?|tenants?|residents?|players?|donors?|volunteers?|kids|children|reception(?:ists?)?|grahak|log)`;
// Requests made only of plain words: "Customers should be able to talk to each other", "a page for each member".
const DOES = [
  new RegExp(String.raw`\b${PEOPLE}\s+(?:also\s+)?(?:must|should|shall|can|could|needs?\s+to|has\s+to|have\s+to|wants?\s+to|(?:is|are|be)\s+able)\b(?!\s+(?:\w+\s+)?(?:like|love|enjoy|trust|feel|think|believe|come|visit|know)\b)|\b(?:we|i)\s+(?:must|should|need\s+to|want\s+to|have\s+to)\s+be\s+able\s+to\b`, "gi"),
  new RegExp(String.raw`\b(?:pages?|sections?|tabs?|areas?)\s+(?:for|of|about)\s+(?:${OUR}\s+|the\s+|each\s+|every\s+|all\s+)*${PEOPLE}\b|\b(?:${PEOPLE}|projects?|help|company|business|request)\s+(?:pages?|sections?|tabs?|areas?|details)\b`, "gi"),
];

// "Payments" and "pay" are one thing.
const stem = (word: string) => {
  const one = word.replace(/ies$/, "y").replace(/(?<=\p{L}{3})s$/u, "");
  const root = one.replace(/(?:ment|ation|ing|er|ed|e)$/, "");
  return root.length > 3 || root === "pay" ? root : one;
};
const wordsIn = (text: string) => hinglish(text).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const PART = String.raw`(?<!\d),|,(?!\d)|[;()\n–—]|:(?!\/\/)|\p{Extended_Pictographic}|\s-\s|(?<![\p{L}\p{M}\p{N}])(?:and|but|plus|or|aur|lekin|ya)(?![\p{L}\p{M}\p{N}])`;
const PART_RE = new RegExp(PART, "iu"), PARTS_RE = new RegExp(PART, "giu");

// The words that name an item. A long quote can hold a second request, so only its own part counts.
function namesOf(item: { value: string; quote: string }): string[] {
  const value = wordsIn(item.value).map(stem);
  const parts = item.quote.split(PART_RE).map((p) => wordsIn(p).map(stem));
  const own = parts.filter((p) => p.some((w) => value.includes(w)));
  return [...value, ...(own.length ? own : parts).flat()];
}

const WISH_RE = new RegExp(String.raw`\b(?:must|should|ought|needs?|needed|wants?|requires?|required|ha(?:s|ve)\s+to|can|could|will|would|lets?|allow|enable|possible|love|expect(?:ing)?|hop(?:e|ing)\s+(?:for|to)|forget|also|too|plus|please|add|includ\w*|main|features?|how\s+about|what\s+about|one\s+more|(?:some|any)thing\s+like|give\s+(?:us|me)|important|mandatory|essential|necessary|compulsory|non[\s-]negotiable|critical|crucial|vital|priority|automatic\w*|offline|integrat\w*|connect\w*|sync\w*|link(?:ed)?|show|display|send|gets?|alert\w*|notif\w*|remind\w*|upload\w*|download\w*|print\w*|scan\w*|track\w*|generat\w*|export\w*|calculat\w*|chahiye|chaiye|bhi|[zj]ar+u?oo?r\w*|[zj]ar+u+ri|honi?|hone|hona|banan[aei]|sak\w+|pay[ei]\w*|jod\w*|dikh\w*|aaye?|jaye?|jana|mile|milna|ban(?:na|e)|hogi?|hoga)\b|['’]d\s+(?:also\s+|really\s+)?(?:like|love|prefer)\b|^\s*(?:please\s+)?(?:make|give|put|move|train|write|take|run|set\s+up)\b|^\s*(?:(?:the|all|each|every|only|new|registered|any|har)\s+)*${PEOPLE}\s+\p{L}|^\s*(?:each|every|all|only|har)\s+\p{L}`, "iu");
// "I saw your work", "My receptionist thinks live chat would help" and "because we are new" ask for nothing.
const STORY_RE = new RegExp(String.raw`^\s*(?:(?:and|but|so|also|actually|ps|since|as|though|although)[\s,]+)*(?:(?:i|we|he|she|you)\b(?:['’](?:m|re|ve|s)\b)?(?!\s+(?:\w+\s+)?(?:need|want|require|must|should|will|would|expect\w*|hop\w+|can|could|(?:have|has)\s+to)\b|['’](?:d|ll)\b)|(?:the|my|our|his|her|your)\s+(?:[\p{L}'’]+\s+){1,3}(?:thinks?|thought|says?|said|suggest\w*|feels?|felt|believes?|told|recommend\w*)\b|(?:my|our|his|her|your)\s+(?:[\p{L}'’]+\s+){1,3}(?:is|are|was|were|had|did|got|left|(?:has|have)(?!\s+to))\b)|\bnot\s+(?:sure|convinced|decided)\b|\b(?:might|maybe|perhaps|shayad|because)\b|^\s*(?:before|by|until|till|after)\b`, "iu");
// "…budget 30k also i want people to compare" starts again after the budget.
const AGAIN_RE = /^\s+(?:also|plus|then|please|i|we|it|they|you|my|our|aur)\s/i;
const LINKS_RE = /(?:https?:\/\/|www\.)[^\s<>]{1,300}/gi;
const IF_RE = /^\s*(?:(?:and|but|so)\s+)?(?:only\s+)?(?:if|when|whenever|once|until|unless|agar|jab)\b/i;
// A part with a verb of its own is quoted whole.
const VERB_RE = /\b(?:i|we|you|he|she|they|it|this|that|is|are|was|were|am|be|been|has|have|had|do|does|did|will|would|shall|can|could|should|may|might|must|hai|hain|tha|thi|hoon|hun|ho|chahiye|chaiye|sak\w*|dikh\w*|aana|aaye?|jana|jaye?|karna|kare\w*|hon[aei]|said|says|thinks?|works?|makes?|comes?|goes|looks?|waiting|looking|signs?|agrees?)\b/i;
const ACTS_RE = new RegExp(String.raw`^\s*(?:(?:that|which|where|who|so\s+that|jism(?:e|ein)|the|all|each|every|only|new|any|har)\s+)*${PEOPLE}\s+\p{L}`, "iu");
const TAIL_PART_RE = /^\s*(?!(?:more|so\s+on|etc|others?|all|everything|stuff|things?|thanks|then|please|also|now|yes|no|ok|by|in|within|before)\b)(?:[^\s]{1,30}\s*){1,3}$/iu;
const LIST_LINE_RE = /^\s*(?:[-–•*+]|\d{1,2}[.)])\s*(?:(?:an?|the)\s+)?$/i;
const LINK_RE = /^\s*(?:[-–•*+]|\d{1,2}[.)])?\s*(?:(?:chahiye|chaiye|banan[ai]|banwan[ai]|hai|then|basically|you\s+know|i\s+mean|there\s+is)\s+)*(?:(?:web\s?site|site|app|page|store|portal)\s+(?=(?:with|that|which|where|having|to)\s))?(?:(?:with|having|includ(?:es?|ing)|that|which|where|who|so\s+that|to|jism(?:e|ein)|has|needs?|wants?|add|use)\s+)?(?:(?:an?|the|some|ek)\s+)?/i;
// "Payment button" is payment, and "a gallery of cakes" is a gallery.
const GENERIC_RE = /^(?:\s*(?:buttons?|forms?|options?|systems?|facility|integrations?|gateway|links?|icons?|modules?|support|service))+$/i;
const HOLDS_RE = /galler|photo|menu|catalog|portfolio/i;

// Lines BriefReady writes: our questions, a client's ticked review and its receipt.
const OURS_RE = /^[ \t]*Q:.*$|^[ \t]*Client's reply[ \t]*:?|My scope review[ \t]*$|^[ \t]*\d+\. (?:Approve|Change|Not sure) · .*$|^[ \t]*(?:Approval receipt|Answered by)[ \t]*·.*$|^[ \t]*Receipt code:[ \t]*br1\..*$/gm;
// "Regards," and the name, job, company and number below it.
const SIGN_OFF_RE = /^[ \t]*(?:(?:many\s+)?thanks|thank\s+you|thx|(?:(?:thanks|thank\s+you)\s*(?:and|&)\s*)?(?:(?:best|kind|warm|warmest)\s+)?regards|best(?:\s+wishes)?|cheers|(?:yours\s+)?(?:sincerely|faithfully|truly)|dhanyavad|dhanyvad|shukriya)[\s,!.]*$/i;
const SIGN_WORD_RE = /^(?:[\p{Lu}\p{N}+(|•·&,–-]\S*|of|and|the|at|for|in|\S+@\S+|www\.\S+|https?:\S+)$/u;

// "You: Should I add a barcode scanner? Priya: yes please" is agreed, in your words.
const OFFER_RE = /\?|\b(?:would|should|shall|can|could|will|suggest|recommend|let\s+me|add|include)\b|['’](?:ll|d)\b/i;
const NO_OFFER_RE = /^\s*(?:(?:and|also|so|ok|okay|great|sure|please|pls|kindly|then)[\s,]+)*(?:(?:can|could|will|would)\s+you|do\s+you\s+(?:already\s+)?have|have\s+you|are\s+you|is\s+(?:it|this|that)|any|what|which|when|where|who|why|how|(?:kya\s+)?aap(?:k[aei]|ko)?\s+(?:paas|pass)|(?:i|we)(?:['’]ll|\s+(?:can|could|will|would|shall))\s+(?:\w+\s+)?(?:deliver|finish|complete|start|begin|share|send|charge|quote|call|meet|check|confirm|let\s+you|get\s+(?:back|it))|(?:shall|can|could|should)\s+(?:i|we)\s+(?:call|meet|talk|speak|start|begin|send|share))\b/i;
const OFFER_LEAD_RE = /^\s*(?:(?:and|also|so|ok|okay|great|sure|then)[\s,]+)*(?:(?:(?:should|shall|can|could|may|will|would)\s+(?:i|we)|(?:i|we)(?:['’](?:ll|d)|\s+(?:can|could|will|would|shall|should))?(?:\s+(?:suggest|recommend))?|let\s+me|(?:do|would)\s+you\s+(?:want|need|like)(?:\s+(?:me\s+)?to)?|want(?:\s+me\s+to)?)\s+)?(?:(?:also|then|even)\s+)*(?:(?:add|adding|build|make|include|put|set\s+up|create|have|do)\s+)?(?:(?:in\s+)?(?:an?|the|some)\s+)?/i;

// Only the client's words, and the offers the client took up. What is taken out becomes line breaks, so every position stays the same.
function ownWords(source: string, clientName?: string | null): { text: string; offers: [number, number][] } {
  const text = withoutNotices(source), thread = parseThread(source), out: [number, number][] = [], offers: [number, number][] = [];
  let at = 0;
  for (const m of thread.messages) {
    const other = clientName && m.name !== clientName;
    out.push([at, other ? m.end : m.start]);
    at = m.end;
    if (!other || !agreesTo(thread, m, clientName)) continue;
    for (const s of source.slice(m.start, m.end).matchAll(/(?:[^.!?\n]|[.](?=\S))+[.!?]*/g)) {
      if (OFFER_RE.test(s[0]) && !NO_OFFER_RE.test(s[0])) offers.push([m.start + s.index, m.start + s.index + s[0].length]);
    }
  }
  if (thread.isThread) out.push([at, text.length]);
  for (const m of text.matchAll(OURS_RE)) out.push([m.index, m.index + m[0].length]);
  // "(1a, 2c) answering our questions:" repeats what the lines below it say.
  for (const m of text.matchAll(/\) answering our questions:/g)) {
    const from = thread.isThread ? thread.messages.findLast((t) => t.start <= m.index)?.start ?? -1 : text.lastIndexOf("Client's reply (", m.index);
    if (from >= 0) out.push([from, m.index + m[0].length]);
  }
  let line = 0, signed = -1;
  for (const l of text.split("\n")) {
    if (SIGN_OFF_RE.test(l)) { signed = 0; out.push([line, line + l.length]); }
    else if (signed >= 0 && l.trim()) {
      const words = l.trim().split(/\s+/);
      signed = signed < 6 && (words.every((w) => SIGN_WORD_RE.test(w)) || (signed === 0 && words.length === 1)) ? signed + 1 : -1;
      if (signed > 0) out.push([line, line + l.length]);
    }
    line += l.length + 1;
  }
  const gone = new Uint8Array(text.length);
  for (const [from, to] of out) gone.fill(1, from, to);
  for (const [from, to] of offers) gone.fill(0, from, to);
  // In "NEED A WEBSITE IN PUNE" capitals mark no names.
  return { offers, text: text.replace(/[^\n]/g, (c, i: number) => (gone[i] ? "\n" : c)).replace(/^[^\p{Ll}\n]+$/gmu, (l) => l.replace(/[A-Z]/g, (c) => c.toLowerCase())) };
}

// The words left over, in the client's own sentence or the part of it that isn't in the brief.
// "Asks" marks what reads like a request, and "offered" what someone else suggested.
export type LeftOver = { quote: string; at: number; asks: boolean; offered: boolean };

export function leftOver(source: string, items: ReviewItem[], clientName?: string | null): LeftOver[] {
  const { text: own, offers } = ownWords(source, clientName), reading = hasHindi(own) ? readHindi(own) : null, text = reading?.text ?? own;
  const here = (at: number) => (reading ? reading.fromSource(at) : at);
  const spans = items.map((i) => ({ start: here(i.sourceStart), end: here(i.sourceEnd), item: i })).sort((a, b) => a.start - b.start);
  const gaps = scopeCoverage(source, items).gaps.map((g) => ({ start: here(g.start), end: here(g.end) }));
  const skip: { start: number; end: number; remark: boolean }[] = [];
  // An instruction to the tool isn't part of the work.
  for (const { re } of INJECTION_PATTERNS) for (const m of text.matchAll(new RegExp(re.source, "gi"))) skip.push({ start: m.index, end: m.index + m[0].length, remark: false });
  // "Unlimited revisions" gets its own warning: agree a limit.
  for (const { quote, kind } of costlyTerms(text)) if (kind === "open-ended") {
    const words = quote.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    for (const m of text.matchAll(new RegExp(words.join("\\s+"), "gi"))) skip.push({ start: m.index, end: m.index + m[0].length, remark: false });
  }
  for (const re of CONTEXT) for (const m of text.matchAll(re)) skip.push({ start: m.index, end: placeEnd(text, m.index, m.index + m[0].length), remark: true });
  for (const m of text.matchAll(CLIENT_NAME_RE)) if (isName(m[1])) skip.push({ start: m.index, end: m.index + m[0].length, remark: true });
  const skipped = (start: number, end: number) => skip.some((s) => start >= s.start && end <= s.end);
  const named = new Set(items.flatMap((i) => [i, ...i.history]).flatMap(namesOf));

  const words: { start: number; end: number; link?: boolean }[] = [];
  // A link is one word. What it leads to can hold more work, so it is named and never asked about.
  const links = [...text.matchAll(LINKS_RE)].map((m) => ({ start: m.index, end: m.index + m[0].replace(/[.,;:!?)\]]+$/, "").length, link: true }));
  words.push(...links.filter((l) => !skipped(l.start, l.end)));
  for (const gap of gaps) for (const m of text.slice(gap.start, gap.end).matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const start = gap.start + m.index, end = start + m[0].length, word = m[0].toLowerCase();
    if (word.length > 1 && !PLAIN.has(word) && !named.has(stem(word)) && !skipped(start, end) && !links.some((l) => l.start <= start && l.end >= end)) words.push({ start, end });
  }
  const covered = (start: number, end: number) => spans.some((s) => s.start < end && s.end > start);
  for (const re of DOES) for (const m of text.matchAll(re)) {
    const start = m.index, end = start + m[0].length;
    if (!covered(start, end) && !skip.some((s) => !s.remark && start >= s.start && end <= s.end) && !words.some((w) => w.start < end && w.end > start)) words.push({ start, end });
  }
  words.sort((a, b) => a.start - b.start);

  const found: { from: number; to: number; asks: boolean; acts: boolean; condition: boolean }[] = [];
  let next = 0;
  for (const s of text.matchAll(/(?:[^.!?\n]|[.](?=\S))+/g)) {
    const start = s.index, end = start + s[0].length, inside: typeof words = [];
    for (; next < words.length && words[next].start < end; next++) inside.push(words[next]);
    if (!inside.length) continue;
    const known = spans.filter((i) => i.start < end && i.end > start);
    const project = known.findLast(({ item }) => item.field === "deliverable" && item.polarity === "include");
    // "Quiz, certificates, leaderboard" names things and says nothing about them.
    const list = !VERB_RE.test(s[0].split(/\b(?:so\s+that|because|when|while|until)\b/i)[0]);
    const line = LIST_LINE_RE.test(text.slice(text.lastIndexOf("\n", inside[0].start - 1) + 1, inside[0].start));
    const first = found.length;
    let from = start, holds = false, joined = false;
    for (const sep of [...s[0].matchAll(PARTS_RE), null]) {
      const to = sep ? start + sep.index : end, clause = text.slice(from, to), mine = inside.filter((w) => w.start < to && w.end > from);
      const part = { start: from, end: to };
      from = sep ? to + sep[0].length : end;
      if (!mine.length) {
        // "You will handle hosting and domain": the short end belongs to the request.
        if (joined && TAIL_PART_RE.test(clause) && !VERB_RE.test(clause) && !covered(part.start, part.end)) found[found.length - 1].to = part.end;
        joined = false;
        continue;
      }
      const afterProject = project && project.start >= part.start && project.end <= mine[0].start ? project.end : null;
      const tail = text.slice(afterProject ?? part.start, part.end), acts = ACTS_RE.test(tail), speaks = acts || VERB_RE.test(tail);
      const groups: { start: number; end: number; link?: boolean }[] = [];
      for (const w of mine) {
        const last = groups.at(-1);
        if (last && !last.link && !w.link && (speaks || !covered(last.end, w.start))) last.end = w.end; else groups.push({ ...w });
      }
      for (const g of groups) {
        const before = known.filter((i) => i.end <= g.start && i.end > part.start).at(-1), after = known.find((i) => i.start >= g.end && i.start < part.end);
        if (g.link) { found.push({ from: g.start, to: g.end, asks: false, acts: false, condition: false }); continue; }
        if (before && !text.slice(before.end, g.start).trim() && GENERIC_RE.test(text.slice(g.start, g.end))) continue;
        const again = before && AGAIN_RE.test(text.slice(before.end, g.end));
        let at = again || !speaks ? before?.end ?? part.start : afterProject ?? part.start;
        const offered = offers.some(([a, b]) => here(a) < g.end && here(b) > g.start);
        const lead = text.slice(at, g.start), modifies = (!speaks || offered) && after && /^['’\s]*$/.test(text.slice(g.end, after.start));
        if (before && HOLDS_RE.test(hinglish(before.item.value)) && /^\s+of\s+(?:(?!(?:with|that|which|where|having|an?)\b)\S+\s+)*$/i.test(lead)) { holds = true; continue; }
        if (holds && !before && !/\b(?:an?|the)\s+$/i.test(lead)) continue;
        // "Only if the board agrees" is why the item before it is Unclear.
        if (before?.item.status === "Unclear" && IF_RE.test(text.slice(before.end, g.start))) continue;
        // "A website for a quiz" says what the website is for.
        const purpose = afterProject !== null && (/^\s+(?:for|like|about|of)\s+(?:(?!(?:with|that|which|where|having|including|to)\b)\S+\s+){0,3}$/i.test(lead) || /\bke\s+liye\s*$/i.test(clause));
        const condition = IF_RE.test(tail);
        const asks = !condition && (offered || !STORY_RE.test(clause) && !STORY_RE.test(text.slice(at, part.end))) && !modifies && !purpose
          && (offered || line || list || afterProject !== null && project?.item.status === "Confirmed" || WISH_RE.test(speaks ? clause : s[0]));
        // "For my bakery with a cake designer": the remark ends where the request starts.
        for (const r of skip) if (r.remark && r.start >= at && r.end <= g.start && (/^\s*(?:[,;:–-]|(?:with|that|which|where|having|including)\b)/i.test(text.slice(r.end, g.start))
          || (!text.slice(r.end, g.start).trim() && /\s(?:in|at|near|from)\s+[^.,;]{1,40}$/i.test(text.slice(r.start, r.end))))) at = r.end;
        if (modifies) at += /^[\s\S]*\b(?:an?|the|for|with|of|to|need|want|my|our)\s+/i.exec(text.slice(at, g.start))?.[0].length ?? 0;
        else at += LINK_RE.exec(text.slice(at, g.start))?.[0].length ?? 0;
        // "Stock must match Tally budget 30k by 5 March" ends before the budget.
        const next = speaks ? known.find((i) => i.start >= g.end && i.start < part.end && ["budget", "deadline", "pages"].includes(i.item.field)) : after;
        const stop = modifies ? after!.end : next ? at + text.slice(at, next.start).replace(/(?:\s+(?:with|and|or|an?|the|having|that|which|on|for|of|to|in|my|our|is|by|before|within|under|around|about|max|budget|deadline|price|rs\.?))+\s*$/i, "").length : part.end;
        // "Guests pick dates, pay advance and get an email" and "If stock is low, alert the manager" are one request.
        const last = found.length > first ? found.at(-1) : undefined;
        if (last && !covered(last.to, g.start) && (last.condition || last.acts && !speaks)) { last.to = Math.max(g.end, stop); last.asks ||= asks; last.condition &&= condition; }
        else found.push({ from: at, to: Math.max(g.end, stop), asks, acts, condition });
      }
      joined = found.length > first && found[found.length - 1].to === part.end && /^(?:and|or|aur|ya|plus)$/i.test(sep?.[0] ?? "");
    }
  }
  const out: LeftOver[] = [];
  for (const { from, to, asks } of found) {
    const offered = offers.some(([a, b]) => here(a) < to && here(b) > from), said = text.slice(from, to);
    const start = from + (offered ? OFFER_LEAD_RE.exec(said)![0].length : said.length - said.trimStart().length), end = from + said.trimEnd().length;
    if (start >= end) continue;
    const at = reading ? reading.toSource(start, end) : { start, end };
    const quote = source.slice(at.start, at.end), same = out.find((o) => o.quote === quote);
    if (same) same.asks ||= asks; else out.push({ quote, at: at.start, asks, offered });
  }
  return out;
}

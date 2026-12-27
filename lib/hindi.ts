// Reads Hindi script the way a client would type it in Hinglish: "लॉगिन नहीं चाहिए"
// becomes "login nahi chahiye". The rules then need to know one spelling of Hindi.
// A span map leads every position back to the client's own words, and those are
// what the screens show.

export type Reading = {
  text: string;
  toSource: (start: number, end: number) => { start: number; end: number };
  fromSource: (offset: number) => number;
};

const HINDI_RE = /[\u0900-\u097f]/;
export const hasHindi = (text: string) => HINDI_RE.test(text);

// One word, a run of digits, or the full stop.
const PIECE_RE = /[\u0900-\u0963\u0970-\u097f\u200c\u200d]+|[\u0966-\u096f]+|[\u0964\u0965]/g;

// Speech-to-text and phone keyboards disagree about the dots under and over letters.
const plain = (word: string) => word.normalize("NFD").replace(/[\u093c\u200c\u200d]/g, "").replace(/\u0901/g, "\u0902");

// "लॉगिन", "लोगिन" and "लॉगीन" are one word, and so are "पेमेंट" and "पेमेन्ट".
const loose = (word: string) => plain(word)
  .replace(/[\u0949\u094b\u094c]/g, "\u093e").replace(/[\u0945\u0948]/g, "\u0947").replace(/\u093f/g, "\u0940").replace(/\u0942/g, "\u0941")
  .replace(/[\u0910\u090d]/g, "\u090f").replace(/\u0907/g, "\u0908").replace(/[\u0911\u0913\u0914]/g, "\u0906")
  .replace(/\u0902/g, "\u0928").replace(/\u094d/g, "");

// Words people say in English and phones write in Hindi script. Matched loosely.
const ENGLISH: Record<string, string> = {
  website: "वेबसाइट वेब_साइट वेबसाईट वैबसाइट", site: "साइट", web: "वेब", app: "ऐप एप्प ऐप्प एप्लीकेशन", mobile: "मोबाइल मोबाईल", android: "एंड्रॉइड एंड्रॉयड",
  online: "ऑनलाइन ऑनलाईन", store: "स्टोर", shop: "शॉप", "e-commerce": "ईकॉमर्स ई_कॉमर्स", "landing page": "लैंडिंग_पेज", dashboard: "डैशबोर्ड",
  portfolio: "पोर्टफोलियो", brochure: "ब्रोशर ब्रोशर", banner: "बैनर", poster: "पोस्टर", logo: "लोगो", chatbot: "चैटबॉट चैट_बॉट", catalogue: "कैटलॉग", "visiting card": "विजिटिंग_कार्ड", "business card": "बिजनेस_कार्ड", comments: "कमेंट्स कमेंट",
  login: "लॉगिन लॉग_इन लॉगइन लाजिन लॉजिन", "sign up": "साइनअप साइन_अप", registration: "रजिस्ट्रेशन", gallery: "गैलरी गैलेरी", photos: "फोटो फोटोज फ़ोटोस", blog: "ब्लॉग बलोग",
  booking: "बुकिंग", appointment: "अपॉइंटमेंट", "contact form": "कॉन्टैक्ट_फॉर्म कांटेक्ट_फॉर्म संपर्क_फॉर्म सम्पर्क_फॉर्म", form: "फॉर्म", payment: "पेमेंट", gateway: "गेटवे",
  razorpay: "रेजरपे रेजर_पे", paytm: "पेटीएम", upi: "यूपीआई यू_पी_आई", cod: "सीओडी सी_ओ_डी", "cash on delivery": "कैश_ऑन_डिलीवरी", cart: "कार्ट", checkout: "चेकआउट चेक_आउट",
  search: "सर्च", chat: "चैट", whatsapp: "व्हाट्सएप व्हाट्सऐप वॉट्सऐप वाट्सएप", button: "बटन", menu: "मेन्यू मेनू", reviews: "रिव्यू रिव्यूज", newsletter: "न्यूजलेटर",
  "dark mode": "डार्क_मोड", "admin panel": "एडमिन_पैनल", order: "ऑर्डर", tracking: "ट्रैकिंग", notification: "नोटिफिकेशन", support: "सपोर्ट", map: "मैप",
  wordpress: "वर्डप्रेस वर्ड_प्रेस", shopify: "शॉपिफाई", design: "डिजाइन", redesign: "रीडिजाइन", content: "कंटेंट", client: "क्लाइंट", project: "प्रोजेक्ट",
  page: "पेज", pages: "पेजेस पेजेज पेजों", budget: "बजट बजिट बजेट", deadline: "डेडलाइन", rupees: "रुपए रुपये रूपये रुपया रुपयों", simple: "सिंपल", modern: "मॉडर्न", professional: "प्रोफेशनल",
  partner: "पार्टनर", manager: "मैनेजर", boss: "बॉस", team: "टीम", trainer: "ट्रेनर", friend: "फ्रेंड", designer: "डिजाइनर", cancel: "कैंसल कैंसिल", skip: "स्किप", need: "नीड", want: "वांट",
  without: "विदाउट", maybe: "मेबी", only: "ओनली", later: "लेटर", under: "अंडर", around: "अराउंड", please: "प्लीज", urgent: "अर्जेंट", include: "इंक्लूड", remove: "रिमूव", final: "फाइनल",
  January: "जनवरी", February: "फरवरी", March: "मार्च", April: "अप्रैल", June: "जून", July: "जुलाई", August: "अगस्त", September: "सितंबर", October: "अक्टूबर अक्तूबर",
  November: "नवंबर", December: "दिसंबर", Diwali: "दिवाली दीपावली", Holi: "होली", Monday: "सोमवार", Tuesday: "मंगलवार", Wednesday: "बुधवार", Thursday: "गुरुवार", Friday: "शुक्रवार",
  Saturday: "शनिवार", Sunday: "रविवार",
};

// Everyday words in the spelling the rules already know. Matched exactly, because
// "लोग" (people) and "लॉग" differ by one vowel.
const HINDI: Record<string, string> = {
  nahi: "नहीं नही नहिं", na: "ना न", mat: "मत", chahiye: "चाहिए चाहिये चाहीए", chahte: "चाहते", chahta: "चाहता", chahti: "चाहती", hai: "है", hain: "हैं", hoga: "होगा", hogi: "होगी",
  hona: "होना", honi: "होनी", ho: "हो", tha: "था", thi: "थी", the: "थे", aur: "और", or: "ऑर", ya: "या", lekin: "लेकिन", par: "पर", magar: "मगर", bhi: "भी", to: "तो", hi: "ही", abhi: "अभी",
  ab: "अब", baad: "बाद", mein: "में", main: "मैं", shayad: "शायद", sirf: "सिर्फ", bas: "बस", bina: "बिना", ke: "के", ka: "का", ki: "की कि", ko: "को", se: "से", tak: "तक", kam: "कम",
  zyada: "ज्यादा ज़्यादा", upar: "ऊपर", neeche: "नीचे", andar: "अंदर", lagbhag: "लगभग", kareeb: "करीब", ek: "एक", do: "दो", teen: "तीन", char: "चार", paanch: "पांच पाँच", chhe: "छह छः छे",
  saat: "सात", aath: "आठ", nau: "नौ", das: "दस", "15": "पंद्रह", "20": "बीस", "25": "पच्चीस", "30": "तीस", "40": "चालीस", "50": "पचास", "60": "साठ", "70": "सत्तर", "80": "अस्सी", "90": "नब्बे",
  "1.5": "डेढ़", "2.5": "ढाई", hazaar: "हजार हज्जार", lakh: "लाख", crore: "करोड़", din: "दिन दिनों", hafte: "हफ्ते हफ्ता हफ्तों", months: "महीने महीना महीनों", kal: "कल", parso: "परसों", aaj: "आज",
  pehle: "पहले", jaldi: "जल्दी", mera: "मेरा", meri: "मेरी", mere: "मेरे", hamara: "हमारा", hamari: "हमारी", hamare: "हमारे", mujhe: "मुझे मुझको", hamein: "हमें हमको", hum: "हम", aap: "आप", tum: "तुम",
  usne: "उसने", unhone: "उन्होंने", maine: "मैंने", humne: "हमने", ne: "ने", bola: "बोला", boli: "बोली", bole: "बोले", bol: "बोल", bolta: "बोलता", bolti: "बोलती", bolte: "बोलते", kaha: "कहा", kehta: "कहता",
  kehti: "कहती", kehte: "कहते", keh: "कह", kehna: "कहना", lagta: "लगता", raha: "रहा", rahi: "रही", rahe: "रहे", bhai: "भाई", dost: "दोस्त", papa: "पापा", mummy: "मम्मी", wife: "पत्नी वाइफ", husband: "पति",
  behen: "बहन", beta: "बेटा", beti: "बेटी", log: "लोग लोगों", kya: "क्या", kaisa: "कैसा", rahega: "रहेगा", sakta: "सकता", sakte: "सकते", sakti: "सकती", chalega: "चलेगा", theek: "ठीक", haan: "हां हा",
  ji: "जी", kar: "कर", karo: "करो", karna: "करना", dalo: "डालो", dalna: "डालना", rakho: "रखो", rakhna: "रखना", hata: "हटा", hatao: "हटाओ", nikal: "निकाल", nikalo: "निकालो", chhod: "छोड़", chhodo: "छोड़ो",
  bhoolna: "भूलना", bhool: "भूल", zarurat: "जरूरत जरुरत", zaroori: "जरूरी जरुरी", zaroor: "जरूर जरुर", jaisa: "जैसा", jaisi: "जैसी", purana: "पुराना", purani: "पुरानी", banana: "बनाना", banani: "बनानी", banwana: "बनवाना",
  banwani: "बनवानी", bana: "बना", banwa: "बनवा", bhej: "भेज", bhejenge: "भेजेंगे", denge: "देंगे", dunga: "दूंगा", dungi: "दूंगी", liye: "लिए लिये", agar: "अगर", koi: "कोई", kuch: "कुछ", sochenge: "सोचेंगे", dekhenge: "देखेंगे",
  iss: "इस", uss: "उस", no: "नो", not: "नॉट", and: "एंड", but: "बट", with: "विद", if: "इफ", add: "ऐड एड", yes: "यस", ok: "ओके", for: "फॉर",
};

const table = (words: Record<string, string>, key: (w: string) => string) =>
  new Map(Object.entries(words).flatMap(([out, forms]) => forms.split(" ").map((f) => [key(f.replace(/_/g, " ")), out] as const)));
const HINDI_WORDS = table(HINDI, plain);
const ENGLISH_WORDS = table(ENGLISH, loose);

const LETTERS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ऍ: "e", ओ: "o", औ: "au", ऑ: "o", ऋ: "ri", "ं": "n", "ः": "h",
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ॅ": "e", "ो": "o", "ौ": "au", "ॉ": "o", "ृ": "ri", "्": "",
};

// Names and words outside the lists, letter by letter: "राहुल" is "rahul".
function spell(word: string): string {
  const letters = [...plain(word)];
  return letters.map((c, i) => {
    const consonant = LETTERS[c];
    if (consonant === undefined) return VOWELS[c] ?? "";
    const next = letters[i + 1];
    const bare = next !== undefined && (LETTERS[next] !== undefined || next === "ं" || next === "ः");
    return consonant + (bare ? "a" : "");
  }).join("");
}

function known(words: string): string | undefined {
  return HINDI_WORDS.get(plain(words)) ?? ENGLISH_WORDS.get(loose(words));
}

export function readHindi(source: string): Reading {
  const pieces: { from: number; to: number; at: number; end: number }[] = [];
  let text = "", cursor = 0;
  const put = (from: number, to: number, words: string) => {
    text += source.slice(cursor, from);
    pieces.push({ from, to, at: text.length, end: text.length + words.length });
    text += words;
    cursor = to;
  };
  for (const m of source.matchAll(PIECE_RE)) {
    const from = m.index;
    if (from < cursor) continue;
    if (/[\u0964\u0965]/.test(m[0])) { put(from, from + 1, "."); continue; }
    if (/[\u0966-\u096f]/.test(m[0])) {
      put(from, from + m[0].length, [...m[0]].map((c) => c.charCodeAt(0) - 0x966).join(""));
      continue;
    }
    // "वेब साइट" is one thing in two words, so the longest known phrase wins.
    const phrase = /^[\u0900-\u0963\u0970-\u097f\u200c\u200d]+(?:[ \t-][\u0900-\u0963\u0970-\u097f\u200c\u200d]+){1,3}/.exec(source.slice(from, from + 80))?.[0].split(/([ \t-])/) ?? [];
    let taken = m[0], found: string | undefined;
    for (let n = phrase.length; n >= 3 && !found; n -= 2) {
      const joined = phrase.slice(0, n).join("");
      found = known(joined.replace(/[\t-]/g, " "));
      if (found) taken = joined;
    }
    put(from, from + taken.length, found ?? known(taken) ?? spell(taken));
  }
  text += source.slice(cursor);

  // Outside the replaced pieces the two texts differ only by a shift.
  const shiftAt = (offset: number, side: "at" | "from") => {
    let last: (typeof pieces)[number] | undefined;
    for (const p of pieces) { if (p[side] > offset) break; last = p; }
    return last;
  };
  return {
    text,
    toSource(start, end) {
      const a = shiftAt(start, "at"), b = shiftAt(Math.max(start, end - 1), "at");
      const from = !a ? start : start < a.end ? a.from : a.to + start - a.end;
      const to = !b ? end : end <= b.end ? b.to : b.to + end - b.end;
      return { start: from, end: Math.max(from, to) };
    },
    fromSource(offset) {
      const p = shiftAt(offset, "from");
      return !p ? offset : offset < p.to ? p.at : p.end + offset - p.to;
    },
  };
}

// "comments" and "kaments" (कमेंट्स) are the same word heard twice. Only the consonants count.
const sound = (word: string) => word.toLowerCase().replace(/ph/g, "f").replace(/c(?=[eiy])/g, "s").replace(/ch/g, "C").replace(/[ckq]+/g, "k")
  .replace(/x/g, "ks").replace(/[jz]/g, "s").replace(/w/g, "v").replace(/[aeiouyh]/g, "").replace(/(.)\1+/g, "$1").replace(/(?<=...)s$/, "");
export function soundsAlike(value: string, quote: string): boolean {
  const heard = new Set((quote.match(/[a-z]+/gi) ?? []).map(sound));
  return (value.match(/[a-z]{4,}/gi) ?? []).map(sound).some((s) => s.length >= 4 && heard.has(s));
}

export const hinglish = (text: string) => (hasHindi(text) ? readHindi(text).text : text);

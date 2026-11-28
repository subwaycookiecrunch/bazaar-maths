const hindi = [
  "शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उनासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
];
const roman = [
  "shunya", "ek", "do", "teen", "chaar", "paanch", "chhe", "saat", "aath", "nau",
  "das", "gyarah", "barah", "terah", "chaudah", "pandrah", "solah", "satrah", "atharah", "unnees",
  "bees", "ikkees", "baees", "teis", "chaubees", "pachees", "chhabbees", "sattais", "atthais", "untees",
  "tees", "iktees", "battees", "taintees", "chauntees", "paintees", "chhattees", "saintees", "adtees", "untaalis",
  "chaalis", "iktaalis", "bayalis", "taintalis", "chavalis", "paintalis", "chhiyalis", "saintalis", "adtalis", "unchaas",
  "pachaas", "ikyavan", "bavan", "tirpan", "chauvan", "pachpan", "chhappan", "sattavan", "atthavan", "unsath",
  "saath", "iksath", "baasath", "tirsath", "chaunsath", "painsath", "chhiyasath", "sadsath", "adsath", "unhattar",
  "sattar", "ikhattar", "bahattar", "tihattar", "chauhattar", "pachhattar", "chhihattar", "satahattar", "athahattar", "unasi",
  "assi", "ikyasi", "bayasi", "tirasi", "chaurasi", "pachasi", "chhiyasi", "sattasi", "atthasi", "navasi",
  "nabbe", "ikyanve", "banve", "tiranve", "chauranve", "pachanve", "chhiyanve", "sattanve", "atthaanve", "ninyanve",
];
const english = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = new Map("twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((word, i) => [word, (i + 2) * 10]));

const numberWords = new Map();
for (const list of [hindi, roman, english]) {
  list.forEach((word, n) => numberWords.set(word.normalize("NFKC").replaceAll("़", ""), n));
}
for (const [value, aliases] of [
  [3, "tin"], [4, "char"], [5, "पांच पाच पाचं पांचों पाचों panch paanch paach"], [6, "छः छ: छे छ chhah che chh cheh chhah"],
  [8, "ath"], [11, "ग्यारा gyara"], [12, "बारा baara bara"], [13, "तेरा tera"], [14, "चौदा chauda"],
  [15, "पन्द्रह पंद्रा पन्द्रा पद्रह pandra"], [16, "सोला sola"], [17, "सतरा satra"], [18, "अठारा athara"],
  [20, "बिस bees"], [30, "tees"], [33, "तैतीस तेतीस taintees"], [34, "चौतिस चोतीस chautis"],
  [35, "पैतीस पेतीस paintees paitis"], [37, "सैतीस सेतीस saintees"], [40, "chalis"],
  [43, "तैतालीस तेतालीस taintalis"], [45, "पैतालीस पेतालीस paintalis"], [47, "सैतालीस सेतालीस saintalis"],
  [49, "उनन्चास unchas"], [50, "pachas"],
  [60, "sath"], [64, "चौसठ chausath"], [65, "पैसठ पेसठ paisath"], [70, "sattar"], [80, "assi"],
  [90, "नब्बै नबे"], [92, "बानबे banbe"], [93, "तिरानबे tiranbe"],
  [94, "चौरानबे चॉरान्वे चौरान्वे चारानवे chauraanve chauranwe"], [95, "पचानबे पचनबे pachanbe"],
  [96, "छियानबे छियान्वे chiyanve chhiyaanve chhiyanwe"],
  [97, "सत्तानबे satanve sattaanve"], [98, "अठानवे अठ्ठानवे अट्ठानबे अट्टान्वे अट्ठान्वे atthanve athanve atthanwe"],
  [99, "निनानवे निनानबे ninyanbe ninanve"],
  [100, "सौ सो sau hundred"], [1000, "हजार hazaar hajar thousand"],
]) {
  aliases.split(" ").forEach(word => numberWords.set(word.normalize("NFKC").replaceAll("़", ""), value));
}

const vocabulary = new Map();
for (const [meaning, words] of Object.entries({
  item: "कॉपी कॉपि कॉपियां कॉपियाँ कॉपियों कॉपीयों कोपी कौपी कपी कोपियों कापी कोपियां कोपियाँ कौपियाँ कौपियां कौपियों कोपिया कॉपीज कॉपीज़ kopiyan kopiyaan copiyan copiyaan copies कॉपियोंके कोपियोंके कापियोंके कापियां कापियों copy copies kopi notebook notebooks पेंसिल पेंसिलों पैंसिल पेन्सिल pencil pencils चीज चीजों item items",
  every: "हर हरेक प्रत्येक प्रति प्रती pratyek prati har harek harr each every per apiece",
  all: "कुल मिलाकर मिलाके टोटल सब सबका कुलमिलाकर kul milaakar milakar milake total altogether overall combined",
  round: "मान मानी माना मानो माने मानली मानलिया मानकर समझा समझकर समझें सोचा सोचें सोचकर सोचो राउंड maan mani maana maano mane maankar samjha socha sochein assume assumed round rounded pretend figure figured imagine imagined suppose supposed consider considered estimate estimated treat treated",
  put: "रख रखा रखी रखे रखो रखें rakh rakha rakhi rakho rakhein put set",
  subtract: "घटा घटाया घटाए घटाये घटाएं घटायें घटाई घटाईं घटाने घटाना घटा‌ए कम माइनस काट हटाया discount डिस्काउंट ghata ghataye ghataaye ghataya ghatayaa ghatae ghatana ghatao kam subtract subtracted reduce reduced minus take took off removed remove deduct deducted less lose drop −",
  add: "बढ़ा बढ़ाया बढ़ाए बढ़ाये बढ़ाएं बढ़ायें बढ़ाई बढ़ाईं बढ़ाना बढ़ाकर बढ़ा‌ए बढ़ा‌या जोड़िए बढ़ाओ डाले डालिए एड ऐड badha badhaya badhaye badhaaye badhaaya badhae barhaye badhao badhayi badhaayi add added increase increased",
  reference: "इसमें इसमे उसमें उसमे इसमेंसे उसमेंसे isme ismein usme usmein में mein",
  split: "अलग तोडा तोड़े तोडे बांट बाँट बाँटा alag toda tode baant split break broke separate separated decompose",
  then: "फिर अब phir fir ab then afterthat next now",
  plus: "और aur and",
  sum: "प्लस जोड जोडा जोड़े जोडे जमा plus जोड़ जोड़ा जोड़े joda jode jodo",
  more: "more another अतिरिक्त",
  multiply: "गुना गुणा इंटू मल्टीप्लाई guna gunaah multiply multiplied times into × x *",
  divide: "भाग विभाजित डिवाइड divide divided ÷ /",
  percent: "% percent प्रतिशत परसेंट फ़ीसदी फीसदी pct",
  currency: "रुपये रुपया रुपए रुपया रुपये रूपये रूपए रुपयों रुपे रुपिय रुपय रुपिये रुपिय rupay rupaiye rupe rupeye rupai रुपै रुपई रुप्ये रुप्य rupaye rupay rupees rupee rs आरएस ₹",
  said: "कहा बोला बोली kha kaha bola boli meant",
  correction: "दरअसल सॉरी रुको रुकिए actually sorry oops wait",
  instead: "instead बजाय बदले जगह",
  group: "समूह ग्रुप group grouped combine combined count counted",
  repeat: "बार दफ़ा दफा baar bar dafa",
  answer: "जवाब उत्तर उत्तरः answer",
  no: "नही नहीं ना nahi nahin no not didn't wasn't don't",
  result: "तो यानी यानि therefore equals equal that's makes gives",
  undo: "undo अंडू अनडू",
})) {
  words.split(" ").forEach(word => vocabulary.set(word.normalize("NFKC").replaceAll("़", ""), meaning));
}

function numberValue(word) {
  if (/^\d+(?:\.\d+)?$/.test(word)) return Number(word);
  const stem = word?.replace(/(?:वाले|वाली|वाला|रुपये|रुपए|रुपया|रुपय|के|की|का)$/u, "");
  return numberWords.get(word) ?? tens.get(word) ?? numberWords.get(stem);
}

const fusedHindiSuffix = /^([\u0900-\u097F]+?)(की|का|के|वाला|वाली|वाले|दिए|दिये|धिये|दिया|धिया|लिए|लिया|रुपये|रुपए|रुपया|रुपय|में|से)$/u;
const fusedExclusions = new Set(["नौका", "चारदीवारी", "दोस्ती", "एकता"]);

export function tokenize(transcript) {
  const matches = transcript.matchAll(/(?<![\p{L}\p{M}])(?:r\s*\.?\s*s|आर\s*\.?\s*एस)(?![\p{L}\p{M}])\.?|[\d०-९٠-٩۰-۹]+(?:,[\d०-९٠-٩۰-۹]{3})*(?:\.[\d०-९٠-٩۰-۹]+)?|[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)?|\/(?!\s*-)|[%₹+×−÷*=.,;।!?-]/giu);
  const tokens = [];
  for (const match of matches) {
    const raw = match[0];
    const word = raw.normalize("NFKC").toLowerCase().replaceAll("़", "").replaceAll("’", "'")
      .replace(/[०-९٠-٩۰-۹]/g, c => String(c.charCodeAt(0) - (/[०-९]/.test(c) ? 0x966 : /[٠-٩]/.test(c) ? 0x660 : 0x6f0)));
    const abbreviation = word.replace(/[.\s]/gu, "");
    const key = ["rs", "आरएस"].includes(abbreviation) ? abbreviation :
      /^\d[\d,]*(?:\.\d+)?$/.test(word) ? word.replaceAll(",", "") : word;
    const fused = !vocabulary.has(key) && !numberWords.has(key) && !fusedExclusions.has(key)
      ? key.match(fusedHindiSuffix)
      : null;
    if (fused && numberWords.has(fused[1])) {
      const splitAt = match.index + fused[1].length;
      tokens.push({ word: fused[1], kind: vocabulary.get(fused[1]) ?? fused[1], raw: raw.slice(0, fused[1].length), start: match.index, end: splitAt });
      tokens.push({ word: fused[2], kind: vocabulary.get(fused[2]) ?? fused[2], raw: raw.slice(fused[1].length), start: splitAt, end: match.index + raw.length });
    } else {
      tokens.push({ word: key, kind: vocabulary.get(key) ?? key, raw, start: match.index, end: match.index + raw.length });
    }
  }
  for (let index = 1; index < tokens.length - 1; index++) {
    if (tokens[index - 1].kind === "currency" && tokens[index].word === "जोर" &&
        ["दिए", "दिये", "दो", "दें"].includes(tokens[index + 1].word)) tokens[index].kind = "sum";
    if (tokens[index - 1].kind === "," && tokens[index].word === "तु" &&
        tokens.slice(index + 1, index + 7).some(token => ["हुए", "हुआ", "होंगे"].includes(token.word))) {
      tokens[index].kind = "result";
    }
  }
  return tokens;
}

const colqHundreds = new Map([["डेढ", 150], ["ढाई", 250], ["ढाइ", 250], ["सवा", 125], ["dedh", 150], ["dhai", 250], ["sava", 125]]);

function readNumber(tokens, index) {
  const word = tokens[index]?.word;
  const next = tokens[index + 1];
  // "साथ" is commonly transcribed for "सात" next to a currency unit.
  if (word === "साथ" && next?.kind === "currency") return { amount: 7, length: 1 };
  if (colqHundreds.has(word) && ["सौ", "सो", "sau", "hundred"].includes(next?.word)) {
    return { amount: colqHundreds.get(word), length: 2, composite: true };
  }
  const amount = numberValue(word);
  return amount === undefined ? null : { amount, length: 1 };
}

function smallNumber(tokens, index) {
  const first = readNumber(tokens, index);
  if (!first) return null;
  let end = index + first.length;
  let amount = first.amount;
  if (!first.composite && tens.has(tokens[index].word)) {
    const next = tokens[end]?.word === "-" ? end + 1 : end;
    const unit = numberValue(tokens[next]?.word);
    if (unit > 0 && unit < 10) {
      amount += unit;
      end = next + 1;
    }
  }
  return { amount, end, composite: first.composite };
}

function scaleAt(tokens, index) {
  const value = numberWords.get(tokens[index]?.word);
  return value === 100 || value === 1000 ? value : 0;
}

function compoundNumber(tokens, start) {
  const first = smallNumber(tokens, start);
  if (!first) return null;
  let { amount, end } = first;
  if (first.composite) return { amount, start, end };
  let scale = scaleAt(tokens, end);
  if (scale && Number.isInteger(amount) && amount > 0 && amount < 100) {
    amount *= scale;
    end++;
  } else {
    scale = scaleAt(tokens, start);
  }
  if (scale) {
    let next = end + (tokens[end]?.word === "and" ? 1 : 0);
    const remainder = smallNumber(tokens, next);
    if (remainder && remainder.amount < scale && remainder.amount < 100) {
      if (scale === 1000 && scaleAt(tokens, remainder.end) === 100) {
        amount += remainder.amount * 100;
        end = remainder.end + 1;
        next = end + (tokens[end]?.word === "and" ? 1 : 0);
        const units = smallNumber(tokens, next);
        if (units && units.amount < 100) {
          amount += units.amount;
          end = units.end;
        }
      } else {
        amount += remainder.amount;
        end = remainder.end;
      }
    }
  }
  return { amount, start, end };
}

export function quantities(tokens) {
  const result = [];
  for (let i = 0; i < tokens.length;) {
    const number = compoundNumber(tokens, i);
    if (number) result.push(number);
    i = number?.end ?? i + 1;
  }
  return result;
}

export function quoteOf(transcript, tokens) {
  if (!tokens.length) return "";
  const phrase = transcript.slice(tokens[0].start, tokens.at(-1).end).trim();
  const words = phrase.split(/\s+/u);
  return words.length > 14 ? `${words.slice(0, 14).join(" ")}…` : phrase.slice(0, 140);
}

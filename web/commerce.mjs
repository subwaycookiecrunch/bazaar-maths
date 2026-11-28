import { applyActions, formatConversationalReply, initialState } from "./lesson.mjs";
import { quantities, tokenize } from "./numbers.mjs";

const LESSON_WORDS = new Set(["copy", "copies", "kopi", "notebook", "notebooks", "pencil", "pencils", "कॉपी", "कॉपियां", "कॉपियाँ", "कॉपियों", "कापी", "पेंसिल", "पेंसिलें", "पेंसिलों"]);

const STOP_WORDS = new Set([
  "हां", "हाँ", "हा", "यार", "भाई", "भैया", "भइया", "अंकल", "दोस्त", "सर", "मैडम", "दीदी",
  "अरे", "सुन", "सुनो", "देख", "देखो", "मतलब", "अच्छा", "एकदम", "चलो", "ठीक", "सही", "पक्का",
  "मैं", "मैंने", "हम", "हमने", "तुम", "आप", "उसमें", "उसमे", "इसमें", "इसमे", "यह", "ये", "वो", "वह",
  "इस", "उस", "इन", "उन", "इन्हीं", "उन्हीं", "दोनों",
  "उसका", "उसकी", "उसके", "उसको", "उससे", "उसने", "उसे", "उसी", "उनका", "उनकी", "उनके", "उनको", "उनसे", "उन्होंने", "उन्हें",
  "इसका", "इसकी", "इसके", "इसको", "इससे", "इसने", "इसे", "इसी", "इनका", "इनकी", "इनके", "इनको", "इनसे", "इन्होंने", "इन्हें",
  "मेरा", "मेरी", "मेरे", "मुझे", "मुझको", "मुझसे", "हमारा", "हमारी", "हमारे", "हमें", "हमको",
  "तुम्हारा", "तुम्हारी", "तुम्हारे", "तुम्हें", "तुमको", "आपका", "आपकी", "आपके", "आपको", "अपना", "अपनी", "अपने", "खुद",
  "आज", "अभी", "फिर", "अब", "पहले", "तो", "भी", "ही", "बस", "और", "तथा", "ऐसी", "ऐसे", "ऐसा", "वाला", "वाली", "वाले",
  "लेकिन", "मगर", "परन्तु", "क्योंकि", "क्यूंकि", "यानी", "यानि", "वही", "यही", "कोई", "कुछ", "किसी", "कहाँ", "कहा", "कैसे",
  "कितना", "कितने", "कितनी", "कौन", "क्या", "यहाँ", "वहाँ", "बदले", "जगह", "अलावा", "साथ",
  "ली", "लीं", "लिया", "लिए", "लिये", "ले", "लो", "लेना", "लेनी", "लेली", "लेलो", "लेके", "लेकर", "खरीदा", "खरीदी", "खरीदे", "खरीद",
  "दिया", "दिए", "दिये", "धिया", "धिये", "दी", "दे", "दो", "दें", "देना", "पकड़ा", "पकड़ाए", "पकड़ाये", "कर", "करो", "करें", "किया", "किए", "किये", "करके",
  "था", "थी", "थे", "है", "हैं", "हुआ", "हुए", "हुई", "रहा", "रही", "रहे", "गया", "गयी", "गई", "गये", "गए", "बना", "बने",
  "होगा", "होगी", "होंगे", "पड़ेगा", "पड़े", "लगा", "लगे", "लगी", "लगेंगे", "बताओ", "लगाओ", "निकालो", "गा", "गी", "गे",
  "का", "की", "के", "को", "में", "मे", "से", "पर", "पे", "तक", "ने", "हर", "हरेक", "प्रत्येक", "प्रति", "कुल", "मिलाकर", "मिलाके",
  "सब", "सबका", "सबके", "सबको", "सभी", "सारी", "सारा", "पूरे", "पूरा", "सारे", "दुकानदार", "बारे", "बात", "कह", "बोल", "कहना", "समझ",
  "रुपया", "रुपये", "रुपए", "रुपय", "रूपये", "रूपए", "रुपियो", "रुपयो", "नोट", "पैसे", "पैसा", "पेमेंट", "कैश", "बकाया", "खुल्ला", "छुट्टा",
  "बिल", "हिसाब", "कीमत", "दाम", "भाव", "टोटल",
  "काम", "चीज", "चीज़", "चीजें", "चीज़ें", "सामान", "लोग", "लोगों", "दोस्तों", "तरीके", "नहीं", "नही", "ना",
  "पर्सेंट", "परसेंट", "प्रतिशत", "डिस्काउंट", "छूट", "बचे", "बचेंगे", "बाकी", "वापस", "मिलेंगे", "कम", "घटा", "जोड़", "ऐड", "एड", "हटा", "निकाल", "बाँट", "बांट", "आधा", "आधे", "आधी",
  "hey", "hi", "hello", "bro", "dude", "yaar", "bhai", "bhaiya", "uncle", "dost", "shopkeeper", "dukaandar", "cashier", "sir", "madam", "didi",
  "haan", "han", "ok", "okay", "please", "pls",
  "i", "we", "you", "me", "my", "mine", "our", "he", "she", "they", "it", "this", "that", "these", "those", "him", "her", "his", "their", "them",
  "bought", "buy", "got", "get", "getting", "took", "take", "taking", "purchased", "purchase", "ordered", "order",
  "have", "had", "has", "was", "were", "is", "are", "am", "make", "made", "give", "gave", "given", "paid", "pay", "paying", "payment",
  "and", "or", "then", "also", "more", "extra", "another", "other", "with", "of", "for", "at", "in", "on", "to", "from", "by", "as",
  "a", "an", "the", "some", "each", "every", "per", "apiece", "total", "altogether", "overall", "combined",
  "rupee", "rupees", "rs", "inr", "bucks", "dollars", "note", "cash", "bill", "amount", "price", "rate", "cost", "paisa", "paise", "balance", "remaining", "rest", "return", "returned",
  "people", "persons", "friends", "ways", "members", "item", "items", "thing", "things", "percent", "pct",
  "discount", "off", "gst", "tax", "tip", "change", "left", "back", "remove", "delete", "drop", "add", "added",
  "split", "share", "divide", "divided", "half", "halve", "double", "twice", "not", "no", "instead", "actually", "sorry", "same", "here", "there",
  "maine", "humne", "usme", "usmein", "isme", "ismein", "uske", "uska", "uski", "usko", "usse", "usne", "iske", "iska", "iski", "isko", "isse", "isne",
  "unke", "unka", "unki", "mera", "meri", "mere", "mujhe", "humara", "humari", "humare", "apna", "apni", "apne", "sabke", "sabko", "sabhi", "sabka", "wahi",
  "phir", "fir", "ab", "abhi", "kar", "karo", "karke", "lekin", "magar", "kyunki", "yani", "chalo", "theek", "thik", "sahi", "kitna", "kitne", "kitni", "kaise",
  "le", "li", "liya", "liye", "leke", "lekar", "kharida", "kharidi", "kharide", "di", "diya", "diye", "pakda", "pakdaye",
  "wale", "wali", "wala", "ka", "ki", "ke", "ko", "me", "mein", "se", "pe", "par", "har", "kul", "milakar", "milake",
  "nahi", "nahin", "ek", "kaam", "hata", "jod", "baant", "aadha", "adha", "dugna", "log", "logo", "logon", "ban", "bana", "hue", "hua",
]);

const CONTAINERS = new Set([
  "plate", "plates", "cup", "cups", "glass", "glasses", "bowl", "bowls", "packet", "packets", "pack", "packs",
  "bottle", "bottles", "box", "boxes", "piece", "pieces", "pc", "pcs", "kg", "kilo", "kilos", "gram", "grams",
  "gm", "liter", "litre", "liters", "litres", "dozen", "dozens", "pair", "pairs", "set", "sets", "bag", "bags",
  "प्लेट", "प्लेटें", "कप", "गिलास", "कटोरी", "कटोरियां", "पैकेट", "पैकेट्स", "बोतल", "बोतलें", "डिब्बा", "डिब्बे", "डब्बा", "डब्बे", "पीस", "पीसेस", "नग", "किलो", "ग्राम", "लीटर", "दर्जन", "जोड़ी", "थैली", "थैले",
]);

const ITEM_CANON = new Map([
  ["समोसा", "samosa"], ["समोसे", "samosa"], ["समोसो", "samosa"], ["samosas", "samosa"],
  ["चाय", "chai"], ["चाई", "chai"], ["चायें", "chai"], ["चाये", "chai"], ["chay", "chai"], ["chais", "chai"], ["tea", "tea"], ["teas", "tea"],
  ["कॉफी", "coffee"], ["काफी", "coffee"], ["coffees", "coffee"],
  ["बर्गर", "burger"], ["बर्गर्स", "burger"], ["burgers", "burger"],
  ["पिज़्ज़ा", "pizza"], ["पिज्जा", "pizza"], ["pizzas", "pizza"],
  ["मोमो", "momos"], ["मोमोस", "momos"], ["मोमोज", "momos"], ["momo", "momos"],
  ["कोक", "coke"], ["cokes", "coke"],
  ["पेप्सी", "pepsi"],
  ["लस्सी", "lassi"],
  ["पानी", "water"], ["वाटर", "water"],
  ["दूध", "milk"], ["doodh", "doodh"],
  ["सब्जी", "sabzi"], ["सब्ज़ी", "sabzi"], ["सब्जियां", "sabzi"],
  ["दही", "dahi"],
  ["पनीर", "paneer"],
  ["रोटी", "roti"], ["रोटियां", "roti"], ["रोटियाँ", "roti"], ["rotis", "roti"],
  ["पराठा", "paratha"], ["परांठा", "paratha"], ["पराठे", "paratha"],
  ["ब्रेड", "bread"],
  ["बिस्कुट", "biscuit"], ["biscuits", "biscuit"],
  ["चॉकलेट", "chocolate"], ["chocolates", "chocolate"],
  ["टॉफी", "toffee"], ["toffees", "toffee"],
  ["आइसक्रीम", "icecream"],
  ["केक", "cake"], ["cakes", "cake"],
  ["जलेबी", "jalebi"],
  ["कचौड़ी", "kachori"], ["कचोरी", "kachori"],
  ["सेब", "apple"], ["apples", "apple"],
  ["आम", "mango"], ["aam", "mango"], ["mangoes", "mango"],
  ["केला", "banana"], ["केले", "banana"], ["bananas", "banana"],
  ["संतरा", "orange"], ["संतरे", "orange"], ["oranges", "orange"],
  ["अंडा", "egg"], ["अंडे", "egg"], ["eggs", "egg"],
  ["किताब", "book"], ["किताबें", "book"], ["books", "book"],
  ["पेन", "pen"], ["कलम", "pen"], ["pens", "pen"],
  ["टिकट", "ticket"], ["tickets", "ticket"],
  ["शर्ट", "shirt"], ["shirts", "shirt"],
  ["चावल", "rice"], ["दाल", "dal"], ["आटा", "atta"],
]);

const PAY_WORD = /^(?:paid|gave|given|pay|paying|cash|bucks|note|pakda|pakdae|pakdaye|diya|diye|dia|chukaya|chukaye|chukaaye|दिए|दिये|दिया|धिये|धिया|पकडा(?:ए|ये)?|नोट|चुकता|चुकाया|चुकाए|चुकाये|चुकाई|चुकाईं)$/iu;
const PCT_ADD_RE = /(?:\b(?:tax|gst|tip|extra|add|added|increase|plus|badha)\b|टैक्स|जीएसटी|जो[ड़ड]|ब[ढ़ढ]ा)/iu;
const SHARE_RE = /(?:\b(?:share|split|divide|divided|among|people|persons|friends|ways|members|baant|bant|sabko)\b|बाँट|बांट|लोग|लोगों|दोस्तों|सबको|हिस्से)/iu;
const SUB_RE = /(?:\b(?:subtract|minus|less|deduct|reduce|remove|discount|off|kam|ghata|ghatae|ghataya)\b|घटा|घटाया|घटाए|कम|माइनस|काट|डिस्काउंट|छूट)/iu;
const ADD_RE = /(?:\b(?:add|added|plus|extra|increase|jod|badha)\b|जो[ड़ड](?:ा|ो|िए)?|ब[ढ़ढ]ा(?:या|ए|ओ)?|एड|ऐड|डाल)/iu;
const TOTAL_SCOPE_RE = /(?:\b(?:total|altogether|combined|all\s+together|kul|milakar|milake|sabka)\b|कुल|मिलाकर|मिलाके|सबका)/iu;
const EACH_SCOPE_RE = /(?:\b(?:each|every|per|apiece|har|harek|prati|pratyek)\b|हर|हरेक|प्रत्येक|प्रति|वाले|वाली|वाला)/iu;
const PRINTED_PRICE_RE = /\b(?:same\s+price|same\s+rate|wahi\s+daam|printed)\b|वही\s*दाम|उसी\s*भाव|छप/iu;

function normItem(rawWord) {
  if (!rawWord) return "";
  const w = rawWord.normalize("NFKC").toLowerCase().replaceAll("़", "");
  if (ITEM_CANON.has(w)) return ITEM_CANON.get(w);
  if (/^[a-z]+ies$/i.test(w) && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/^[a-z]+s$/i.test(w) && w.length > 3 && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

function matchExistingCartItem(items, tokens) {
  if (!items?.length) return null;
  for (const tok of tokens) {
    const candidate = normItem(tok.word);
    if (!candidate || STOP_WORDS.has(tok.word)) continue;
    const hit = items.find(it => {
      const n = normItem(it.name);
      return n === candidate || it.name.toLowerCase() === tok.word;
    });
    if (hit) return hit;
  }
  return items.length === 1 ? items[0] : null;
}

function isTokenInsideNumber(index, nums) {
  return nums.some(n => index >= n.start && index < n.end);
}

const VERB_BEFORE_DO = new Set([
  "कर", "जोड़", "जोड", "घटा", "हटा", "निकाल", "डाल", "बाँट", "बांट", "दे", "मान", "रख",
  "बता", "समझा", "खोल", "बदल", "बढ़ा", "बढा", "कम", "छोड़", "छोड", "लगा", "काट", "बेच", "खरीद",
  "kar", "jod", "ghata", "hata", "nikal", "daal", "baant", "bant", "de", "maan", "rakh", "bata",
]);
const IDIOM_AFTER_EK = new Set(["काम", "बात", "मिनट", "सेकंड", "पल", "दफा", "बार", "kaam", "baat", "minute", "second"]);

function commerceQuantities(tokens) {
  return quantities(tokens).filter(num => {
    const first = tokens[num.start];
    const prev = tokens[num.start - 1];
    const next = tokens[num.end];
    // "कर दो", "हटा दो", "बाँट दो": final/pre-punctuation "दो" after an action verb is auxiliary, not 2.
    if (["दो", "do"].includes(first?.word) && VERB_BEFORE_DO.has(prev?.word) &&
        (!next || [".", ",", ";", "।", "!", "?", "aur", "और", "then", "फिर"].includes(next.kind))) {
      return false;
    }
    // "एक काम कर", "एक बात": idiomatic filler "one thing", not item quantity 1.
    if (["एक", "ek"].includes(first?.word) && IDIOM_AFTER_EK.has(next?.word)) {
      return false;
    }
    return true;
  });
}

function hasCompleteClauseBeforeComma(tokens) {
  const txt = tokens.map(t => t.word).join(" ");
  const nums = commerceQuantities(tokens);
  if (tokens.some(t => t.kind === "percent") && nums.length >= 1) return true;
  if ((tokens.some(token => PAY_WORD.test(token.word)) || SHARE_RE.test(txt)) && nums.length >= 1) return true;
  const name = findItemName(tokens, nums);
  if (name && nums.length >= 2) return true;
  if (name && nums.length === 1 && hasPriceMarker(tokens, nums[0])) return true;
  return false;
}

const TRAILING_CLAUSE_WORDS = new Set([
  "ली", "लीं", "ले", "लो", "लिया", "लिए", "लिये", "लेली", "लेलो", "खरीदा", "खरीदी", "खरीदे",
  "दिया", "दिए", "दिये", "धिया", "धिये", "दी", "दे", "पकड़ा", "पकड़ाए", "पकड़ाये",
  "डाला", "डाली", "डाले", "घटाया", "बढ़ाया", "बढाया", "बाँटा", "बांटा", "हुआ", "हुई", "हुए",
  "के", "का", "की", "को", "में", "मे", "से", "पर", "पे", "तक", "वाले", "वाली", "वाला",
  "रुपया", "रुपये", "रुपए", "रुपय", "रूपये", "रूपए", "रुपियो", "रुपयो", "नोट", "पैसे", "पैसा",
  "पर्सेंट", "परसेंट", "प्रतिशत", "लोग", "लोगों", "दोस्तों",
  "bought", "buy", "got", "took", "take", "ordered", "purchased", "paid", "gave", "given",
  "rupee", "rupees", "rs", "inr", "bucks", "dollars", "note", "cash",
  "each", "every", "per", "apiece", "total", "altogether", "combined", "percent", "pct",
  "discount", "off", "gst", "tax", "people", "persons", "friends", "ways",
  "ka", "ki", "ke", "ko", "me", "mein", "se", "pe", "par", "wala", "wali", "wale",
  "li", "liya", "liye", "le", "kharida", "kharidi", "kharide", "di", "diya", "diye",
]);

function splitContinuousSubclauses(tokens, clauseText) {
  const nums = commerceQuantities(tokens);
  if (nums.length <= 1) return [tokens];

  for (let i = 1; i < tokens.length; i++) {
    if (nums.some(n => i > n.start && i < n.end)) continue;
    const tok = tokens[i];
    const prev = tokens[i - 1];
    // Never cut right between a prefix currency symbol ("₹", "Rs") and its digits.
    if (["₹", "rs", "आरएस", "$"].includes(prev?.word) && nums.some(n => n.start === i)) continue;
    // Keep trailing postpositions, unit currency words, and completed-clause verbs with the left clause.
    if (TRAILING_CLAUSE_WORDS.has(tok.word) || PAY_WORD.test(tok.word) || tok.kind === "percent") continue;
    // Keep auxiliary "दो"/"do" after an action verb ("कर दो", "बाँट दो") attached to the left clause.
    if (["दो", "do"].includes(tok.word) && VERB_BEFORE_DO.has(prev?.word)) continue;
    // Keep unit currency nouns ("रुपये", "rupees") attached to the preceding number.
    if (tok.kind === "currency" && !["₹", "rs", "आरएस", "$"].includes(tok.word) && nums.some(n => n.end === i)) continue;

    const left = tokens.slice(0, i);
    const right = tokens.slice(i);
    const lNums = commerceQuantities(left);
    const rNums = commerceQuantities(right);
    if (!lNums.length) continue;
    const rText = right.map(t => t.word).join(" ");
    const rHasHalve = /\b(?:half|aadha|adha|double|twice|dugna|doguna)\b|आधा|आधे|आधी|दुगना|दोगुना/iu.test(rText);
    if (!rNums.length && !rHasHalve) continue;

    const lOps = parseClauseOps(left, [], clauseText);
    if (lOps.length !== 1) continue;
    const lOp = lOps[0];

    if (lOp.op === "item") {
      const rItemName = findItemName(right, rNums);
      const rIsNonItem = right.some(token => PAY_WORD.test(token.word)) || SHARE_RE.test(rText) || SUB_RE.test(rText) ||
        ADD_RE.test(rText) || right.some(t => t.kind === "percent") || rHasHalve;
      if (lNums.length === 1) {
        const rightDiffItem = Boolean(rItemName && rItemName !== lOp.name &&
          (rNums.length >= 2 || hasPriceMarker(right, rNums[0]) || right.some(t => t.kind === "currency")));
        if (!rightDiffItem && !rIsNonItem) continue;
        // Avoid splitting "हर <item> 15 वाला" before "4 <verb>" when no new item/payment starts.
        if (rItemName === lOp.name && !rIsNonItem) continue;
      } else if (!rItemName && !rIsNonItem) {
        continue;
      }
    }

    const rSeed = lOp.op === "item" ? [{ name: lOp.name, count: lOp.a, price: lOp.b }] : [];
    const subParts = splitContinuousSubclauses(right, clauseText);
    const firstRightOps = parseClauseOps(subParts[0], rSeed, clauseText);
    if (firstRightOps.length > 0) {
      return [left, ...subParts];
    }
  }
  return [tokens];
}

function splitCommerceClauses(tokens) {
  const firstBreak = [];
  let cur = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if ([".", ";", "।", "!", "?", "then"].includes(t.kind)) {
      if (cur.length) firstBreak.push(cur);
      cur = [];
    } else if (t.kind === ",") {
      const next = tokens[i + 1];
      const rightSlice = tokens.slice(i + 1);
      const rightTxt = rightSlice.map(x => x.word).join(" ");
      const splitComma = next?.kind === "plus" ||
        (hasCompleteClauseBeforeComma(cur) && (commerceQuantities(rightSlice).length > 0 &&
          (rightSlice.some(token => PAY_WORD.test(token.word)) || SHARE_RE.test(rightTxt) || rightSlice.some(x => x.kind === "percent") || Boolean(findItemName(rightSlice, commerceQuantities(rightSlice))))));
      if (splitComma) {
        if (cur.length) firstBreak.push(cur);
        cur = [];
      }
    } else {
      cur.push(t);
    }
  }
  if (cur.length) firstBreak.push(cur);

  const explicitSplit = [];
  for (const clause of firstBreak) {
    const nums = commerceQuantities(clause);
    let start = 0;
    for (let i = 0; i < clause.length; i++) {
      if (isTokenInsideNumber(i, nums)) continue;
      const w = clause[i].word;
      const twoWordSplit = w === "में" && clause[i + 1]?.word === "से"
        ? 2
        : (["mein", "me"].includes(w) && clause[i + 1]?.word === "se")
          ? 2
          : (["plus", "leke", "lekar", "karke", "deke", "dekar", "लेके", "लेकर", "करके", "देके", "देकर"].includes(w) ||
              clause[i].kind === "plus" || w === "with")
            ? 1
            : 0;
      if (!twoWordSplit) continue;
      const left = clause.slice(start, i);
      const right = clause.slice(i + twoWordSplit);
      const lNums = commerceQuantities(left);
      const rNums = commerceQuantities(right);
      const rText = right.map(t => t.word).join(" ");
      const rHasAction = rNums.length > 0 && (
        right.some(token => PAY_WORD.test(token.word)) || SHARE_RE.test(rText) || ADD_RE.test(rText) ||
        SUB_RE.test(rText) || right.some(t => t.kind === "percent") || rNums.length >= 1
      ) || /\b(?:half|aadha|adha|double|twice)\b|आधा|आधे|दुगना/iu.test(rText);
      const aurVerbJoin = ["और", "aur"].includes(w) && ADD_RE.test(right[0]?.word || "") && lNums.length === 1 && !hasPriceMarker(left, lNums[0]);
      if (lNums.length > 0 && rHasAction && !aurVerbJoin) {
        explicitSplit.push(left);
        start = i + twoWordSplit;
        i += twoWordSplit - 1;
      }
    }
    const tail = clause.slice(start);
    if (tail.length) explicitSplit.push(tail);
  }
  const allText = tokens.map(t => t.word).join(" ");
  return explicitSplit.flatMap(chunk => splitContinuousSubclauses(chunk, allText)).filter(c => c.length > 0);
}

function findItemName(tokens, nums) {
  const candidates = [];
  for (let i = 0; i < tokens.length; i++) {
    if (isTokenInsideNumber(i, nums)) continue;
    const t = tokens[i];
    if (!/[\p{L}]/u.test(t.word)) continue;
    if (STOP_WORDS.has(t.word) || CONTAINERS.has(t.word) || LESSON_WORDS.has(t.word) || PAY_WORD.test(t.word)) continue;
    if (["percent", "currency", "every", "all", "subtract", "add", "sum", "multiply", "divide", "no", "result", "correction", "undo", "then", "plus"].includes(t.kind)) continue;
    candidates.push(normItem(t.word));
  }
  return candidates[0] || "";
}

function hasPriceMarker(tokens, num) {
  const prev = tokens[num.start - 1];
  const next = tokens[num.end];
  const afterNext = tokens[num.end + 1];
  if (next?.kind === "currency" || prev?.kind === "currency") return true;
  if (next && ["वाले", "वाली", "वाला", "की", "का", "के", "में", "मे", "mein", "me", "at", "for", "per", "each", "apiece", "@"].includes(next.word)) return true;
  if (prev && ["at", "for", "@", "Rs", "rs"].includes(prev.word)) return true;
  if (next?.word === "rupees" || afterNext?.word === "के" || afterNext?.word === "की") return true;
  return false;
}

function hasCountMarker(tokens, num) {
  const next = tokens[num.end];
  if (!next) return false;
  if (CONTAINERS.has(next.word)) return true;
  return /[\p{L}]/u.test(next.word) && !STOP_WORDS.has(next.word) && !["percent", "currency"].includes(next.kind);
}

function isPayment(tokens, number, itemName, clauseText) {
  if (!tokens.some(token => PAY_WORD.test(token.word)) ||
      SUB_RE.test(clauseText) || ADD_RE.test(clauseText) || SHARE_RE.test(clauseText) ||
      tokens.some(token => token.kind === "percent")) return false;
  if (!itemName) return true;

  // An item named inside a payment reference still belongs to the existing bill.
  // A unit price ("100 रुपये की छतरी") has a different word order.
  const beforeAmount = tokens.slice(0, number.start);
  const afterAmount = tokens.slice(number.end);
  const hasCurrency = beforeAmount.at(-1)?.kind === "currency" || afterAmount[0]?.kind === "currency";
  const hindiReference = beforeAmount.some((token, index) =>
    ["के", "ke"].includes(token.word) && ["लिए", "लिये", "liye"].includes(beforeAmount[index + 1]?.word));
  const englishReference = beforeAmount.some(token => token.word === "paid") &&
    afterAmount.some(token => token.word === "for");
  return hasCurrency && (hindiReference || englishReference);
}

function parseClauseOps(tokens, activeCart, textAll) {
  const nums = commerceQuantities(tokens);
  const clauseText = tokens.map(t => t.word).join(" ");
  const words = new Set(tokens.map(t => t.kind));

  // Halve / double
  if (/\b(?:half|aadha|adha)\b|आधा|आधे|आधी/iu.test(clauseText) && nums.length === 0) {
    return [{ op: "halve" }];
  }
  if (/\b(?:double|twice|dugna|doguna)\b|दुगना|दोगुना/iu.test(clauseText) && nums.length === 0) {
    return [{ op: "double" }];
  }

  // Percentage off / tax
  if ((words.has("percent") || /प्रतिशत|परसेंट|percent/iu.test(clauseText)) && nums.length === 1 && nums[0].amount > 0 && nums[0].amount <= 100) {
    const isAdd = !SUB_RE.test(clauseText) && PCT_ADD_RE.test(clauseText);
    return [{ op: isAdd ? "pct_add" : "pct_off", a: nums[0].amount }];
  }

  // Share / split among people
  if (SHARE_RE.test(clauseText) && nums.length === 1 && nums[0].amount >= 1) {
    return [{ op: "share", a: nums[0].amount }];
  }

  const itemName = findItemName(tokens, nums);

  // Per-clause cart item remove / increment edits (supports chained edits like "2 samosa aur jod de aur 10% off...")
  if (activeCart.length && nums.length === 0 && !/\b(?:nahi|not|no)\b|नहीं/iu.test(clauseText)) {
    const cartHit = matchExistingCartItem(activeCart, tokens);
    if (cartHit && /\b(?:remove|delete|drop|cancel|hata|nikal)\b|हटा|निकाल|कैंसिल/iu.test(clauseText)) {
      return [{ op: "remove_item", name: cartHit.name }];
    }
  }
  if (activeCart.length && nums.length === 1 && !hasPriceMarker(tokens, nums[0]) && !tokens.some(t => t.kind === "currency") &&
      ADD_RE.test(clauseText) && !/\b(?:nahi|instead|not)\b|नहीं/iu.test(clauseText)) {
    const cartHit = matchExistingCartItem(activeCart, tokens);
    if (cartHit && (tokens.some(t => normItem(t.word) === normItem(cartHit.name)) || activeCart.length === 1)) {
      return [{ op: "add_count", name: cartHit.name, a: nums[0].amount }];
    }
  }

  // Payment / cash handed over (never swallow explicit discount/subtraction or addition clauses)
  if (nums.length === 1 && isPayment(tokens, nums[0], itemName, clauseText)) {
    return tokens.some(token => token.kind === "no") ? [] : [{ op: "pay", a: nums[0].amount }];
  }

  // Standalone add/sub adjustment without item noun
  if (!itemName && nums.length === 1 && nums[0].amount > 0) {
    if (SUB_RE.test(clauseText)) {
      const scope = EACH_SCOPE_RE.test(clauseText) && !TOTAL_SCOPE_RE.test(clauseText) ? "each" : "total";
      return [{ op: "sub", a: nums[0].amount, scope }];
    }
    if (ADD_RE.test(clauseText)) {
      const scope = EACH_SCOPE_RE.test(clauseText) && !TOTAL_SCOPE_RE.test(clauseText) ? "each" : "total";
      return [{ op: "add", a: nums[0].amount, scope }];
    }
  }

  // Follow-up count on active cart item ("हर समोसा 15 का और ऐसे 4 समोसे लिए" -> recount 4)
  if (itemName && nums.length === 1 && !hasPriceMarker(tokens, nums[0]) && !tokens.some(t => t.kind === "currency") &&
      activeCart.some(it => normItem(it.name) === itemName) &&
      /\b(?:aisi|aise)\b|ऐस[ाेी]|लिए|लिया|खरीद|bought|took/iu.test(clauseText) && !ADD_RE.test(clauseText)) {
    return [{ op: "recount", name: itemName, a: nums[0].amount }];
  }

  // Shopping item extraction (needs a real non-lesson item noun or existing cart context)
  if (itemName && nums.length >= 1 && !SUB_RE.test(clauseText)) {
    let count = 1;
    let price = null;
    if (nums.length === 1) {
      if (!hasPriceMarker(tokens, nums[0]) && !tokens.some(t => t.kind === "currency")) return [];
      price = nums[0].amount;
      if (price <= 0 && PRINTED_PRICE_RE.test(textAll)) return [];
    } else {
      const [first, second] = nums;
      const firstPrice = hasPriceMarker(tokens, first);
      const secondPrice = hasPriceMarker(tokens, second);
      const firstCount = hasCountMarker(tokens, first);
      const secondCount = hasCountMarker(tokens, second);
      if (secondPrice && !firstPrice) {
        count = first.amount;
        price = second.amount;
      } else if (firstPrice && !secondPrice) {
        price = first.amount;
        count = second.amount;
      } else if (firstCount && !secondCount) {
        count = first.amount;
        price = second.amount;
      } else if (secondCount && !firstCount) {
        count = second.amount;
        price = first.amount;
      } else {
        count = first.amount;
        price = second.amount;
      }
    }
    if (count > 0 && price > 0) {
      const scope = TOTAL_SCOPE_RE.test(clauseText) && !EACH_SCOPE_RE.test(clauseText) ? "total" : "each";
      return [{ op: "item", name: itemName, a: count, b: price, scope }];
    }
  }

  // Fallback for "har <item> <price> aur aisi <count>" without repeating item name
  if (!itemName && nums.length === 1 && activeCart.length && /\b(?:each|total|aisi|aise)\b|ऐस[ाेी]|लिए|लिया|खरीद/iu.test(clauseText)) {
    return [{ op: "recount", name: activeCart.at(-1).name, a: nums[0].amount }];
  }
  return [];
}

export function extractCommerceActions(before, problem, transcript) {
  if (problem.challenge || typeof transcript !== "string" || !transcript.trim()) return null;
  const text = transcript.trim();
  const tokens = tokenize(text);
  if (!tokens.length) return null;

  const cartItems = before.strategy?.type === "cart" ? before.strategy.items : [];

  if (cartItems.length) {
    const nums = commerceQuantities(tokens);
    const targetItem = matchExistingCartItem(cartItems, tokens);
    if (targetItem && /\b(?:remove|delete|drop|cancel|hata|nikal)\b|हटा|निकाल|कैंसिल/iu.test(text) && !nums.length) {
      return [{ op: "remove_item", name: targetItem.name }];
    }
    const payment = nums.length === 1 && isPayment(tokens, nums[0], findItemName(tokens, nums), text);
    if (targetItem && nums.length === 1 && !payment && /\b(?:more|aur|extra|add|jod|daal)\b|और|जोड़|डाल|एड|ऐड/iu.test(text) &&
        !/\b(?:nahi|instead|not)\b|नहीं/iu.test(text)) {
      return [{ op: "add_count", name: targetItem.name, a: nums[0].amount }];
    }
    if (targetItem && nums.length === 2 && /\b(?:nahi|instead|not)\b|नहीं|बदले|जगह/iu.test(text)) {
      const isPrice = tokens.some(t => t.kind === "currency") || /\b(?:price|rate|ka|ki|ke)\b|दाम|रुपय|वाले/iu.test(text);
      return [{ op: isPrice ? "reprice" : "recount", name: targetItem.name, a: nums[1].amount }];
    }
  }

  const clauses = splitCommerceClauses(tokens);
  const ops = [];
  let runningItems = [...cartItems];
  for (const clauseTokens of clauses) {
    const clauseOps = parseClauseOps(clauseTokens, runningItems, text);
    for (const op of clauseOps) {
      if (op.op === "item") runningItems.push({ name: op.name, count: op.a, price: op.b });
      ops.push(op);
    }
  }

  if (!ops.length) return null;
  const hasRealItem = ops.some(op => op.op === "item");
  if (!problem.free && !before.strategy && !hasRealItem) return null;
  if (!problem.free && before.strategy?.type !== "cart" && !hasRealItem && !ops.some(op => op.op === "pay" || op.op === "share")) {
    return null;
  }
  return hasRealItem ? [...ops.filter(op => op.op !== "pay"), ...ops.filter(op => op.op === "pay")] : ops;
}

export function parseConversationalMath(before, problem, transcript, uiLang = "hi") {
  if (problem.challenge || typeof transcript !== "string" || !transcript.trim()) return null;
  const text = transcript.trim();
  const lowText = text.toLowerCase();
  if (/^\s*(?:undo|अंडू|पिछला\s*हटाओ)\s*$/iu.test(lowText)) {
    return { ...before, _undo: true, coach: null };
  }
  if (/^\s*(?:reset|restart|clear\s*all|start\s*over|शुरू\s*से|फिर\s*से)\s*$/iu.test(lowText)) {
    return { ...initialState(), _reset: true };
  }

  const actions = extractCommerceActions(before, problem, text);
  if (!actions?.length) return null;

  const next = applyActions(before, problem, actions, text, "", "steps");
  if (!next) return null;
  const finalReply = formatConversationalReply(next, problem, "", uiLang);
  const enriched = finalReply && !next.prompt ? { ...next, coach: { text: finalReply } } : next;
  if (!problem.free && enriched.strategy?.type === "cart" && before.strategy?.type !== "cart") {
    return { ...enriched, _switchToStudio: true };
  }
  return enriched;
}

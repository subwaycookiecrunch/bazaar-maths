import { applyActions, applyMeaning, applyTurn, currentTotal, formatConversationalReply, initialState, turnParts, working } from "./lesson.mjs";
import { extractCommerceActions, parseConversationalMath } from "./commerce.mjs";
import { quantities, tokenize } from "./numbers.mjs";

const explicitMath = new Set(["round", "put", "add", "sum", "subtract", "split", "multiply", "divide", "said", "correction", "+", "-", "×"]);
const richCues = /\?|hint|help|explain|understand|undo|reset|new question|percent|%|change|paid|share|split among|average|madad|samjhao|batao|sahi hai|yaar|bhai|sun|suno|dekho|pakad|pakda|maan le|maan lo|ek kaam|hata|remove|jod de|daal de|aadha|half|double|dugna|bachega|bachenge|milenge|wapas|kitna|kitne|kaise|hello|hey|namaste|thanks|thank you|abhi tak|मदद|हिंट|समझा|कैसे|बताओ|अंडू|नया सवाल|प्रतिशत|परसेंट|वापस|बच[ेा]|बचेगा|बचेंगे|मिलेंगे|बाँट|बांट|सही है|यार|भाई|सुनो|देखो|पकड़|हटा|आधा|दुगना|कितना|कितने|हेलो|नमस्ते|थैंक्स|गलत हो गया|(?:\d|सौ|सो|पचास|बीस|दस|हजार|हज़ार|नोट)\s*(?:रुपये|रुपय|रुपए|rs)?\s*(?:दिए|दिये|दिया|धिये|धिया)|सौधिये|पकड़ा|खर्च/iu;
const questionHint = /\?|hint|help|explain|understand|madad|samjhao|batao|sahi hai|hello|hey|namaste|thanks|thank you|kitna|kitne|abhi tak|मदद|हिंट|समझा|कैसे|बताओ|सही है|कितना|कितने|हेलो|नमस्ते|थैंक्स/iu;
const lessonItemsRe = /\b(?:copy|copies|kopi|notebook|notebooks|pencil|pencils)\b|कॉपी|कॉपियां|कॉपियाँ|कॉपियों|कापी|पेंसिल/iu;
const foreignItems = /\b(?:samosa|chai|tea|coffee|mango|aam|apple|seb|banana|kela|pen|lassi|milk|doodh|roti|bread|pizza|burger|momo|momos|sandwich|coke|pepsi|chips|cake|pastry|sabzi|sabji|paneer|dal|rice|chawal|atta|biscuit|chocolate|toffee|ticket|shirt|toy|kitab|book|water|bottle|paani|biryani|jalebi|kachori|plate|packet|kilo|dozen|bucks)\b|समोस|चाई|चाय|कॉफी|काफी|आम|सेब|केल[ाे]|लस्सी|दूध|किताब|कलम|टिकट|रोटी|बिस्कुट|चॉकलेट|बर्गर|पिज़्ज़ा|पिज्जा|मोमो|सब्ज[ीि]|सब्ज़ी|पनीर|दही|चावल|दाल|आटा|केक|पेस्ट्री|चिप्स|कोक|पेप्सी|बिरयानी|जलेबी|कचौड़|पानी|बोतल|प्लेट|पैकेट|किलो|दर्जन|नोट|शर्ट|पेन/iu;

const eachCue = /\b(?:each|every|per|apiece|har|harek|prati|pratyek)\b|हर|हरेक|प्रत्येक|प्रति/iu;
const totalCue = /\b(?:total|altogether|combined|all\s+together|kul|milakar|milake|sabka|saari|sari|sab)\b|कुल|मिलाकर|मिलाके|सबका|सारी|सभी/iu;
const pronounItemRe = /^(?:उसके|उसका|उसकी|उसको|उससे|उसने|उसे|उनके|उनका|उनकी|उनको|इसके|इसका|इसकी|इसको|इससे|इसने|इसे|इनके|इनका|इनकी|uske|uska|uski|usko|iske|iska|iski|isko|it|that|this|them|bill|total|paisa|paise)$/iu;

function isCompleteFastParse(before, fast) {
  if (fast === before || fast.prompt) return false;
  if (fast.strategy?.type === "basket") {
    return Boolean(fast.strategy.count > 0 && fast.strategy.amount > 0 && fast.strategy.scope);
  }
  return Boolean(fast.strategy || fast.adjustments !== before.adjustments);
}

function needsMeaning(before, fast, tokens, values, text, problem) {
  if (richCues.test(text) || foreignItems.test(text)) return true;
  if (!problem.free && before.strategy?.type !== "cart" && !lessonItemsRe.test(text) && values.length >= 2) {
    // Unknown non-lesson item turns on Lesson 1/2 (e.g. "3 burger 60 ka") should route cleanly rather than hit notebook rules.
    const nonNumericWords = tokens.filter(t => /[\p{L}]/u.test(t.word) && !["हर", "एक", "की", "का", "के", "रुपये", "रुपय"].includes(t.word));
    if (nonNumericWords.length) return true;
  }
  if (problem.free) {
    if (["cart", "group"].includes(before.strategy?.type)) return true;
    return !isCompleteFastParse(before, fast);
  }
  if (fast.prompt?.code === "negated") return false;
  if (before.prompt?.code === "basketScope" && fast.strategy?.scope &&
      fast.strategy.count === before.strategy.count && fast.strategy.amount === before.strategy.amount) return false;
  if (!tokens.length || (!values.length && !["scope", "roundEach", "basketScope"].includes(before.prompt?.code))) return false;
  if (fast.prompt?.code === "basketScope" && fast.strategy?.count > 1 &&
      (before.prompt?.code !== "basketScope" || fast.strategy !== before.strategy)) return false;
  if (fast.prompt?.code === "method" && values.length === 1) {
    const n = quantities(tokens)[0];
    const extra = [...tokens.slice(0, n.start), ...tokens.slice(n.end)];
    if (extra.every(t => ["currency", "answer", "है", "hai", "is", "my", "मेरा", "mera"].includes(t.kind))) return false;
  }
  if (fast.prompt?.code === "scope" && fast.adjustments !== before.adjustments) return false;
  const lastAmount = quantities(tokens).at(-1);
  const unitDescriptor = lastAmount && tokens.some(t => t.kind === "every") &&
    tokens.slice(lastAmount.end).every(t => ["currency", "की", "का", "के", "है", "हैं", "कीं",
      "ki", "ka", "ke", "hai", "hain", "each", "apiece", "item"].includes(t.kind));
  const descriptive = !unitDescriptor && values.length && tokens.length > 3 &&
    !tokens.some(t => explicitMath.has(t.kind)) &&
    !tokens.some(t => ["at", "apiece", "per", "प्रति", "प्रती"].includes(t.word));
  if (!before.strategy && isCompleteFastParse(before, fast) && fast.strategy?.type === "basket") {
    return false;
  }
  if (descriptive && fast.strategy !== before.strategy &&
      ["basket", "round"].includes(fast.strategy?.type) && fast.strategy?.amount !== null) return true;
  if (!fast.prompt && fast !== before) return false;
  if (["continue", "groupNext", "compare", "splitNext"].includes(fast.prompt?.code) && fast !== before) return false;
  return true;
}

function clarify(before) {
  if (["scope", "basketCount", "basketScope", "basketPrice", "roundEach", "splitNext"].includes(before.prompt?.code)) return before;
  return { ...before, coach: null, prompt: { code: "unclear", text: "खरीदारी का कौन-सा हिसाब करें?", audio: "repeat" } };
}

function contextNumbers(before, problem) {
  const nums = new Set();
  if (problem.count > 0) nums.add(problem.count);
  if (problem.price > 0) nums.add(problem.price);
  const total = currentTotal(before, problem);
  if (total !== null) nums.add(total);
  if (before.strategy?.type === "cart") {
    for (const item of before.strategy.items) {
      nums.add(item.count);
      nums.add(item.price);
    }
  } else if (before.strategy?.type === "basket") {
    if (before.strategy.count) nums.add(before.strategy.count);
    if (before.strategy.amount) nums.add(before.strategy.amount);
  }
  const last = before.adjustments.at(-1);
  if (last?.amount) nums.add(last.amount);
  return nums;
}

function allowedExtras(text) {
  const extras = new Set();
  if (/\b(?:half|aadha|adha)\b|आधा|आधे|आधी/iu.test(text)) {
    extras.add(2);
    extras.add(50);
  }
  if (/\b(?:double|twice|dugna|doguna)\b|दुगना|दोगुना/iu.test(text)) extras.add(2);
  if (/\b(?:quarter|chauthai)\b|चौथाई/iu.test(text)) {
    extras.add(4);
    extras.add(25);
  }
  return extras;
}

function groundedActions(actions, values, before, problem, text) {
  if (!Array.isArray(actions) || !actions.length) return null;
  const spoken = new Set(values);
  const extras = allowedExtras(text);
  const ctx = contextNumbers(before, problem);
  const valid = [];
  for (const act of actions) {
    if (!act || typeof act !== "object") continue;
    const { op, a, b } = act;
    if (op === "scope") {
      if (act.scope === "each" || act.scope === "total") valid.push(act);
      continue;
    }
    if (op === "halve" || op === "double") {
      valid.push(act);
      continue;
    }
    if (op === "remove_item") {
      if (typeof act.name === "string" && act.name.trim()) valid.push(act);
      continue;
    }
    if (op === "add_count") {
      const count = typeof a === "number" ? a : 1;
      if (spoken.has(count) || count === 1) valid.push({ ...act, a: count });
      continue;
    }
    if (op === "item") {
      if (typeof act.name === "string" && pronounItemRe.test(act.name.trim())) continue;
      const cartPrices = new Set(before.strategy?.type === "cart" ? before.strategy.items.map(it => it.price) : []);
      const samePriceCue = /\b(?:same\s+price|same\s+rate|wahi\s+daam|printed)\b|वही\s*दाम|उसी\s*भाव|छप[ाे]/iu.test(text);
      const okPrice = typeof b === "number" && (spoken.has(b) || cartPrices.has(b) || (samePriceCue && ctx.has(b)));
      const okCount = typeof a === "number" && (spoken.has(a) || ctx.has(a) || a === 1);
      if (okPrice && okCount) valid.push(act);
      continue;
    }
    if (["round", "add", "sub", "pct_off", "pct_add", "pay", "share", "set_total", "answer", "recount", "reprice"].includes(op)) {
      if (typeof a === "number" && (spoken.has(a) || extras.has(a))) valid.push(act);
      continue;
    }
    if (["mul", "div", "split", "group"].includes(op)) {
      const okA = typeof a === "number" && (spoken.has(a) || extras.has(a) || ctx.has(a));
      const okB = typeof b === "number" && (spoken.has(b) || extras.has(b) || ctx.has(b));
      if (okA && okB && (spoken.has(a) || spoken.has(b) || extras.has(a) || extras.has(b))) valid.push(act);
      continue;
    }
    if (op === "correct") {
      const okA = typeof a === "number" && spoken.has(a);
      const okB = b === undefined || (typeof b === "number" && (spoken.has(b) || ctx.has(b)));
      if (okA && okB) valid.push(act);
    }
  }
  const itemPrices = new Set(valid.filter(a => a.op === "item").map(a => a.b));
  const deduped = itemPrices.size
    ? valid.filter(a => !(a.op === "round" && itemPrices.has(a.a)))
    : valid;
  if (eachCue.test(text) && !totalCue.test(text)) {
    const items = deduped.filter(a => a.op === "item");
    if (items.length === 1 && items[0].scope !== "each") items[0] = { ...items[0], scope: "each" };
    const idx = deduped.findIndex(a => a.op === "item");
    if (idx >= 0 && items.length === 1) deduped[idx] = items[0];
  }
  return deduped.length ? deduped : null;
}

function buildContext(before, problem, options = {}) {
  const uiLang = options.uiLang || "hi";
  const strategy = before.strategy;
  const activeCount = before.customProblem?.count ?? strategy?.count ?? problem.count;
  const activePrice = before.customProblem?.price ?? strategy?.amount ?? strategy?.unit ?? problem.price;
  const board = working(before, problem);
  const total = currentTotal(before, problem);
  const ctx = {
    base: strategy?.type ?? null,
    pending: before.prompt?.code ?? null,
    items: activeCount,
    price: activePrice,
    mode: problem.free ? "free" : "lesson",
    ui_lang: uiLang,
  };
  if (total !== null) ctx.total = total;
  if (before.customProblem?.title || problem.title) ctx.title = before.customProblem?.title || problem.title;
  if (strategy?.type === "cart") {
    ctx.cart = strategy.items.map(it => ({ name: it.name, count: it.count, price: it.price, scope: it.scope }));
  }
  if (board.rows.length) {
    ctx.history = board.rows.slice(-6).map(r => r.equation);
  }
  if (Array.isArray(options.dialogue) && options.dialogue.length) {
    ctx.dialogue = options.dialogue.slice(-4);
  }
  return ctx;
}

function sanitizeModelReply(reply, resolved, problem, spokenValues) {
  if (!reply) return "";
  const nums = reply.match(/\d+(?:\.\d{1,2})?/g);
  if (!nums) return reply;
  const allowed = new Set(spokenValues);
  const total = currentTotal(resolved, problem);
  if (total !== null) allowed.add(total);
  if (resolved.strategy?.type === "basket") {
    if (resolved.strategy.count) allowed.add(resolved.strategy.count);
    if (resolved.strategy.amount) allowed.add(resolved.strategy.amount);
  } else if (resolved.strategy?.type === "cart") {
    for (const it of resolved.strategy.items) {
      allowed.add(it.count);
      allowed.add(it.price);
    }
  }
  for (const raw of nums) {
    if (!allowed.has(Number(raw))) return "";
  }
  return reply;
}

async function interpretPart(before, problem, text, signal, options = {}) {
  const fast = applyTurn(before, problem, text);
  const tokens = tokenize(text);
  const mentions = quantities(tokens);
  const values = mentions.map(n => n.amount);
  const roles = mentions.map(n => {
    const following = tokens[n.end];
    if (following?.kind === "item") return "count";
    if (following?.kind === "currency" || tokens[n.start - 1]?.kind === "currency") return "money";
    if (["बजे", "बजी", "baje", "o'clock", "years", "साल"].includes(following?.word)) return "other";
    return "unknown";
  });
  if (!problem.free && roles.length && roles.every(role => role === "other") && !questionHint.test(text)) {
    return clarify(before);
  }
  if (!needsMeaning(before, fast, tokens, values, text, problem) || text.length > 1400 || values.length > 32) {
    return fast;
  }
  const fastComplete = isCompleteFastParse(before, fast);
  const offlineCommerce = () => (
    !before.prompt?.code && (problem.free || !lessonItemsRe.test(text) || before.strategy?.type === "cart")
      ? parseConversationalMath(before, problem, text, options.uiLang || "hi")
      : null
  );
  const fallback = fastComplete ||
    fast.strategy === before.strategy && fast.adjustments === before.adjustments ||
    ["basketScope", "basketPrice", "basketCount"].includes(fast.prompt?.code) ? fast : clarify(before);
  if (options.hosted) return offlineCommerce() ?? fallback;
  const context = buildContext(before, problem, options);
  try {
    const response = await fetch("/api/interpret", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ utterance: text, values, roles, context }),
    });
    if (!response.ok) return offlineCommerce() ?? fallback;
    const data = await response.json();
    const { steps, actions, kind, reply } = data;

    if (kind === "undo") return { ...before, _undo: true, coach: reply ? { text: reply } : null };
    if (kind === "reset") return { ...initialState(), _reset: true };
    if (kind === "coach" && reply) return { ...before, prompt: null, coach: { text: reply } };

    const rawSafeActions = groundedActions(actions, values, before, problem, text);
    const commerceOps = !before.prompt?.code && (problem.free || !lessonItemsRe.test(text) || before.strategy?.type === "cart")
      ? extractCommerceActions(before, problem, text)
      : null;
    const groundedCommerce = commerceOps ? groundedActions(commerceOps, values, before, problem, text) : null;
    const ekIdiomMisread = Boolean(rawSafeActions && groundedCommerce &&
      /\b(?:ek\s+kaam|one\s+thing)\b|एक\s+काम/iu.test(text) &&
      rawSafeActions.some(a => a.op === "add_count" && a.a === 1) &&
      groundedCommerce.some(a => a.op === "add_count" && a.a > 1));
    const useCommerce = Boolean(groundedCommerce && rawSafeActions &&
      (groundedCommerce.length > rawSafeActions.length || ekIdiomMisread));
    const safeActions = useCommerce ? groundedCommerce : rawSafeActions;
    const effectiveReply = useCommerce ? "" : (reply || "");
    if (safeActions) {
      const next = applyActions(before, problem, safeActions, text, effectiveReply, kind || "steps");
      if (next) {
        // Never allow an LLM response to silently collapse, split, or drop an explicit fast-parsed count > 1.
        const fastTotal = currentTotal(fast, problem);
        const nextTotal = currentTotal(next, problem);
        const droppedCount = fastComplete && fast.strategy?.type === "basket" && fast.strategy.count > 1 &&
          ((next.strategy?.type === "basket" && !(next.strategy.count > 1)) ||
            (next.strategy?.type === "cart" && next.strategy.items.length === 1 && next.strategy.items[0].count === 1) ||
            (/\baisi\b|ऐसी/iu.test(text) && fastTotal !== null && nextTotal !== fastTotal));
        const fastAdjDelta = fastComplete ? fast.adjustments.length - before.adjustments.length : 0;
        const nextAdjDelta = next.adjustments.length - before.adjustments.length;
        const droppedAdj = fastAdjDelta > 1 && nextAdjDelta < fastAdjDelta;
        const resolved = (droppedCount || droppedAdj) ? fast : next;
        const safeBaseReply = sanitizeModelReply(effectiveReply, resolved, problem, values);
        const finalReply = formatConversationalReply(resolved, problem, safeBaseReply, options.uiLang || "hi");
        const enriched = finalReply && !resolved.prompt ? { ...resolved, coach: { text: finalReply } } : resolved;
        const introducedForeignCart = !problem.free && resolved.strategy?.type === "cart" && before.strategy?.type !== "cart";
        if ((kind === "problem" && !problem.free) || introducedForeignCart) {
          return { ...enriched, _switchToStudio: true };
        }
        return enriched;
      }
    }

    if (kind === "unclear") {
      if (fastComplete && !questionHint.test(text)) {
        const finalReply = formatConversationalReply(fast, problem, "", options.uiLang || "hi");
        return finalReply ? { ...fast, coach: { text: finalReply } } : fast;
      }
      if (!reply && !questionHint.test(text)) {
        const rescued = offlineCommerce();
        if (rescued) return rescued;
      }
      return reply
        ? { ...before, prompt: null, coach: { text: reply } }
        : clarify(before);
    }

    if (!Array.isArray(steps) || steps.length !== 1 || !Array.isArray(steps[0])) return fallback;
    const [operation, ...args] = steps[0];
    const available = [...values];
    for (const value of args) {
      const index = available.indexOf(value);
      if (index === -1) return fallback;
      available.splice(index, 1);
    }
    return applyMeaning(before, problem, operation, args, text) ?? fallback;
  } catch (error) {
    if (signal?.aborted) throw error;
    return offlineCommerce() ?? fallback;
  }
}

export async function interpretTurn(before, problem, transcript, signal, options = {}) {
  if (problem.challenge || typeof transcript !== "string" || !transcript.trim()) {
    return applyTurn(before, problem, transcript);
  }
  const tokens = tokenize(transcript);
  const nonLessonMultiNum = !problem.free && before.strategy?.type !== "cart" &&
    !lessonItemsRe.test(transcript) && quantities(tokens).length >= 2 &&
    tokens.some(t => /[\p{L}]/u.test(t.word));
  if (problem.free || richCues.test(transcript) || foreignItems.test(transcript) || nonLessonMultiNum) {
    return interpretPart(before, problem, transcript.trim(), signal, options);
  }
  const parts = turnParts(transcript);
  if (!parts.length) return applyTurn(before, problem, transcript);
  let state = before;
  for (const text of parts) {
    signal?.throwIfAborted();
    state = await interpretPart(state, problem, text, signal, options);
  }
  return state;
}

import { quantities, quoteOf, tokenize } from "./numbers.mjs";

export const PROBLEMS = [
  {
    id: "notebooks", name: "कॉपी", plural: "कॉपियों", count: 3, price: 98,
    kind: "notebook", title: "तीन कॉपियों का हिसाब",
    prompt: "एक कॉपी ₹98 की है। ऐसी तीन कॉपियों का दाम कैसे निकालोगे?",
  },
  {
    id: "pencils", name: "पेंसिल", plural: "पेंसिलों", count: 4, price: 49,
    kind: "pencil", title: "चार पेंसिलों का हिसाब",
    prompt: "एक पेंसिल ₹49 की है। ऐसी चार पेंसिलों का दाम कैसे निकालोगे?",
  },
  {
    id: "challenge", name: "कॉपी", plural: "कॉपियों", count: 4, price: 97,
    kind: "notebook", title: "अब अपने कागज़ पर",
    prompt: "एक कॉपी ₹97 की है। ऐसी चार कॉपियों का दाम कागज़ पर निकालो।",
    challenge: true,
  },
  {
    id: "studio", name: "सामान", plural: "सामान", count: 0, price: 0,
    kind: "studio", title: "अपना सवाल बनाओ",
    prompt: "कोई भी हिसाब बोलो या लिखो — खरीदारी, छूट, बचे पैसे, या गुणा-भाग।",
    free: true,
  },
];

export const round2 = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const money = amount => {
  const val = round2(amount);
  const formatted = Math.abs(val).toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${val < 0 ? "−" : ""}₹${formatted}`;
};

export const initialState = () => ({ strategy: null, adjustments: [], prompt: null });
const kinds = tokens => new Set(tokens.map(token => token.kind));
const hasAmount = amount => typeof amount === "number" && Number.isFinite(amount) && amount > 0 && amount <= 999999;
const notes = {
  repeat: "एक बार फिर बोलोगे?",
  unclear: "कौन-से दाम जोड़े या घटाए? थोड़ा और बताओ।",
  roundAmount: "हर एक का दाम कितना मान लिया?",
  roundEach: "यह दाम हर एक का है या सबका?",
  deductionAmount: "कितने रुपये घटाए?",
  additionAmount: "कितने रुपये जोड़े?",
  scope: "कुल मिलाकर, या हर चीज़ के लिए?",
  compare: "अपना हिसाब छपे हुए दामों से मिलाकर देखो।",
  method: "कैसे निकाला?",
  splitNext: "दाम का दूसरा हिस्सा कितना है?",
  groupNext: "बाकी चीज़ों का हिसाब कैसे लगाओगे?",
  groupCount: "इस समूह में कितनी चीज़ें हैं?",
  continue: "फिर क्या किया?",
};
const actionKinds = new Set(["round", "put", "subtract", "add", "sum", "split", "multiply", "divide", "+", "-"]);
const punctuation = new Set([".", ",", ";", "।", "!", "?"]);
const one = new Set(["एक", "ek", "one"]);
const collectiveItems = new Set(["copies", "notebooks", "pencils", "items", "कॉपियां", "कॉपियाँ",
  "कॉपियों", "कॉपीयों", "कापियों", "पेंसिलों", "तीनों", "चारों", "दोनों", "teeno", "teenon", "chaaro", "dono", "both"]);

function effectiveProblem(state, problem) {
  if (!state?.customProblem) return problem;
  return { ...problem, ...state.customProblem, free: Boolean(problem.free) };
}

function looksLikeResult(tokens) {
  return tokens[0]?.kind === "result" || ["=", "so", "matlab"].includes(tokens[0]?.word);
}

function distributedRepeat(tokens, previous, number) {
  return previous && number.amount === previous.amount &&
    /[\u0900-\u097F]/u.test(tokens[number.start].word) &&
    tokens.slice(previous.end, number.start).every(token => token.word === "-");
}

function spokenAmounts(tokens, numbers, preserveTotal = false) {
  const moneyTokens = numbers.filter(number => {
    const previous = tokens[number.start - 1];
    const next = tokens[number.end];
    const word = tokens[number.start].word;
    if (next?.kind === "currency" || previous?.kind === "currency") return true;
    if (one.has(word) && previous?.kind === "every") return false;
    if (next?.kind === "item") return false;
    if (!preserveTotal && previous?.kind === "all" && number.amount > 1 && numbers.length > 1) return false;
    // In "दो रुपये निकाल दो" the final "दो" is the verb "give".
    if (["दो", "do"].includes(word) && !next && numbers.length > 1 &&
        (actionKinds.has(previous?.kind) || ["निकाल", "nikaal", "डाल", "daal"].includes(previous?.word))) return false;
    return true;
  });
  return moneyTokens.filter((number, index) => !distributedRepeat(tokens, moneyTokens[index - 1], number));
}

function ask(state, code, text = notes[code], audio = code) {
  return { ...state, prompt: { code, text, audio }, coach: null };
}

function setStrategy(state, strategy, keepCustom = true) {
  const next = { ...state, strategy, adjustments: [], prompt: null, coach: null };
  if (!keepCustom) delete next.customProblem;
  return next;
}

function scopeOf(words) {
  if (words.has("all") === words.has("every")) return null;
  return words.has("every") ? "each" : "total";
}

const hasCount = count => typeof count === "number" && Number.isFinite(count) && count >= 1 && count <= 99999;

function basketTotal(basket, scope = basket.scope) {
  if (!hasCount(basket.count) || !hasAmount(basket.amount) || !scope) return null;
  return scope === "each" ? round2(basket.count * basket.amount) : round2(basket.amount);
}

function basketEquation(basket, problem, scope = basket.scope) {
  const total = basketTotal(basket, scope);
  if (total === null) return null;
  if (scope === "each") return `${basket.count} × ${money(basket.amount)} = ${money(total)}`;
  return `${basket.count} ${problem.plural} का कुल = ${money(total)}`;
}

function pendingBasket(state, problem) {
  const basket = state.strategy;
  const countLabel = problem.plural === "सामान" ? "चीज़ों" : problem.plural;
  if (!hasCount(basket.count)) {
    return ask(state, "basketCount", `कितनी ${countLabel} का हिसाब है?`, "amount");
  }
  if (!hasAmount(basket.amount)) {
    return ask(state, "basketPrice", `${basket.count} ${countLabel} का दाम कितना माना?`, "amount");
  }
  if (!basket.scope) {
    return ask(state, "basketScope",
      `${money(basket.amount)} सभी ${basket.count} ${countLabel} का कुल है, या हर ${problem.name === "सामान" ? "चीज़" : problem.name} का?`, "scope-general");
  }
  return null;
}

function changeBasket(state, problem, changes, quote) {
  const active = effectiveProblem(state, problem);
  const previous = state.strategy?.type === "basket" ? state.strategy : null;
  const updated = {
    type: "basket", count: null, amount: null, scope: null,
    ...(previous ?? {}), ...changes, quote: previous?.quote ?? quote,
    followup: previous ? quote : "",
  };
  const next = previous ? { ...state, strategy: updated, prompt: null, coach: null } : setStrategy(state, updated);
  const pending = pendingBasket(next, active);
  if (pending) return pending;
  const last = next.adjustments.at(-1);
  return last ? withAdjustment(next, active, last, next.adjustments.length - 1) : next;
}

export function chooseBasketScope(state, problem, scope) {
  const active = effectiveProblem(state, problem);
  if (active.challenge || state.strategy?.type !== "basket" || state.prompt?.code !== "basketScope" ||
      !["each", "total"].includes(scope)) return state;
  return changeBasket(state, active, { scope }, scope === "each" ? `हर ${active.name} का` : "कुल मिलाकर");
}

function cartItemTotal(item) {
  return item.scope === "each" ? round2(item.count * item.price) : round2(item.price);
}

function itemCount(strategy, problem) {
  if (strategy?.type === "basket") return strategy.count ?? 0;
  if (strategy?.type === "cart") return strategy.items.reduce((sum, item) => sum + item.count, 0);
  return strategy?.type === "group" ? strategy.groups.reduce((sum, group) => sum + group.count, 0) : problem.count;
}

function baseTotal(strategy, problem) {
  switch (strategy?.type) {
    case "round": return round2(strategy.unit * problem.count);
    case "basket": return basketTotal(strategy);
    case "cart": return strategy.items.length ? round2(strategy.items.reduce((sum, item) => sum + cartItemTotal(item), 0)) : null;
    case "group": return round2(itemCount(strategy, problem) * problem.price);
    case "split": return strategy.parts.length === 2 ? round2((strategy.parts[0] + strategy.parts[1]) * problem.count) : null;
    case "direct": return round2(problem.price * problem.count);
    case "stated": return round2(strategy.amount);
    case "calculation": return round2(strategy.result);
    default: return null;
  }
}

function changeValue(adjustment, strategy, problem) {
  return round2(adjustment.amount * (adjustment.scope === "each" ? itemCount(strategy, problem) : 1));
}

function stepResult(total, entry, strategy, problem) {
  switch (entry.kind) {
    case "pct_off": return round2(total - round2(total * entry.amount / 100));
    case "pct_add": return round2(total + round2(total * entry.amount / 100));
    case "mul": return round2(total * entry.amount);
    case "div": return entry.amount ? round2(total / entry.amount) : total;
    case "share": return total;
    case "pay": return total;
    default: {
      const value = changeValue(entry, strategy, problem);
      return round2(total + entry.sign * value);
    }
  }
}

export function currentTotal(state, problem) {
  const active = effectiveProblem(state, problem);
  const base = baseTotal(state.strategy, active);
  if (base === null) return null;
  return state.adjustments.reduce(
    (total, entry) => stepResult(total, entry, state.strategy, active),
    base,
  );
}

function withAdjustment(state, problem, adjustment, index = state.adjustments.length) {
  const active = effectiveProblem(state, problem);
  const adjustments = [...state.adjustments];
  adjustments[index] = adjustment;
  const next = { ...state, adjustments, prompt: null, coach: null };
  if (next.strategy?.type === "basket") {
    const awaiting = pendingBasket(next, active);
    if (awaiting) return awaiting;
  }
  const pending = adjustments.findLast(step => !step.kind && !step.scope);
  if (pending) {
    const special = active.id === "notebooks" && pending.amount === 2;
    return ask(next, "scope", special ? "दो रुपये कुल मिलाकर, या हर कॉपी के?" :
      `${money(pending.amount)} कुल मिलाकर, या हर ${active.name} के लिए?`,
    special ? "scope" : "scope-general");
  }
  if (state.strategy?.type === "round" && !adjustment.kind && adjustments.length === 1 && adjustment.sign < 0 &&
      active.price > 0 && currentTotal(next, active) !== active.price * active.count) {
    return ask(next, "compare");
  }
  return next;
}

export function applyMeaning(state, problem, operation, args, quote) {
  const active = effectiveProblem(state, problem);
  if (active.challenge || typeof quote !== "string" || !quote.trim() || !Array.isArray(args) ||
      !args.every(hasAmount)) return null;
  const [first, second] = args;
  const basket = state.strategy?.type === "basket" ? state.strategy : null;
  if (args.length === 2) {
    if (["basket_each", "basket_total", "basket_unsure"].includes(operation)) {
      const scope = operation === "basket_each" ? "each" : operation === "basket_total" ? "total" : null;
      return changeBasket(state, active, { count: first, amount: second, scope }, quote);
    }
    if (operation === "times" || operation === "over") {
      const divides = operation === "over";
      if (divides && second === 0) return null;
      if (divides && !active.free && !Number.isInteger(round2(first * 100 / second))) return null;
      return setStrategy(state, {
        type: "calculation", first, second, operator: divides ? "÷" : "×",
        result: divides ? round2(first / second) : round2(first * second), quote,
      });
    }
    if (operation === "split" && !basket) {
      const next = setStrategy(state, { type: "split", parts: [first, second], quote });
      return !active.price || first + second === active.price ? next : ask(next, "compare");
    }
    return null;
  }
  if (args.length === 1) {
    if (operation === "unit") {
      if (basket) return changeBasket(state, active, { amount: first, scope: "each" }, quote);
      if (state.strategy?.type === "cart" && state.strategy.items.length === 1) {
        const item = state.strategy.items[0];
        const withCustom = {
          ...state,
          customProblem: {
            name: item.name, plural: item.name, count: item.count,
            price: item.price, kind: "custom", title: `${item.count} ${item.name} × ${money(item.price)}`,
          },
        };
        return ask(setStrategy(withCustom, { type: "round", unit: first, quote }), "continue");
      }
      return ask(setStrategy(state, { type: "round", unit: first, quote }), "continue");
    }
    if (operation === "collective") {
      return changeBasket(state, active, { count: basket?.count ?? (active.count || 1), amount: first, scope: "total" }, quote);
    }
    if (operation === "count" || operation === "recount" && basket) {
      return changeBasket(state, active, { count: first }, quote);
    }
    if (operation === "reprice" && basket) {
      return changeBasket(state, active, { amount: first }, quote);
    }
    if (["add_each", "add_total", "take_each", "take_total", "take_unsure"].includes(operation) &&
        baseTotal(state.strategy, active) !== null) {
      const scope = operation.endsWith("_each") ? "each" : operation.endsWith("_total") ? "total" : null;
      return withAdjustment(state, active, { amount: first, scope, sign: operation.startsWith("add") ? 1 : -1, quote });
    }
    return null;
  }
  if (args.length !== 0 || !["scope_each", "scope_total"].includes(operation)) return null;
  const scope = operation === "scope_each" ? "each" : "total";
  if (basket && state.prompt?.code === "basketScope") {
    return changeBasket(state, active, { scope }, quote);
  }
  if (state.prompt?.code === "scope") {
    const index = state.adjustments.findLastIndex(step => !step.kind && !step.scope);
    if (index >= 0) {
      return withAdjustment(state, active, { ...state.adjustments[index], scope, revision: quote }, index);
    }
  }
  const waiting = state.prompt?.code === "roundEach" ? state.prompt.candidate : null;
  if (waiting && hasAmount(waiting.unit)) {
    if (scope === "each") {
      return ask(setStrategy(state, { type: "round", unit: waiting.unit, quote: waiting.quote, followup: quote }), "continue");
    }
    return changeBasket(state, active, { count: active.count || 1, amount: waiting.unit, scope }, quote);
  }
  return null;
}

function matchCartItem(items, name) {
  if (!items.length) return -1;
  if (!name) return items.length === 1 ? 0 : -1;
  const target = name.toLowerCase();
  const exact = items.findIndex(item => item.name.toLowerCase() === target);
  if (exact >= 0) return exact;
  return items.findIndex(item => {
    const n = item.name.toLowerCase();
    return n.includes(target) || target.includes(n);
  });
}

function isFreshFullOrder(existingItems, existingAdj, actions, quote, kind) {
  if (kind === "problem" || !existingItems.length || !Array.isArray(actions)) return false;
  const incomingItems = actions.filter(act => act?.op === "item");
  if (!incomingItems.length) return false;
  const text = quote || "";
  const additive = /(?:^\s*(?:और|aur|and)\b|\b(?:also|more|extra|another|add|added|along|plus|bhi|jod|daal)\b|भी|साथ\s*में|अलावा|और\s+(?:भी|डाल|जोड़|दे|लो|ले)|एक\s+काम\s+कर|उसमें|इसमें|usme|isme)/iu.test(text);
  if (additive) return false;
  if (incomingItems.length >= 2) return true;
  const hasSettlement = actions.some(act => ["pay", "share", "pct_off", "pct_add"].includes(act?.op));
  const narrative = /^\s*(?:आज\s+)?(?:मैंने|हमने|भाई|यार|अरे|सुनो?|देखो?|maine|humne|i\s+(?:bought|got|took|ordered|purchased)|we\s+(?:bought|got|took|ordered))/iu.test(text);
  return narrative && (hasSettlement || existingAdj.length > 0);
}

export function applyActions(state, problem, actions, quote, reply = "", kind = "steps") {
  const active = effectiveProblem(state, problem);
  if (active.challenge) return state;
  if (kind === "coach") {
    return reply ? { ...state, prompt: null, coach: { text: reply } } : state;
  }
  if (kind === "unclear") {
    return {
      ...state,
      coach: reply ? { text: reply } : null,
      prompt: reply ? null : { code: "unclear", text: notes.unclear, audio: "repeat" },
    };
  }
  if (!Array.isArray(actions) || !actions.length) return null;

  const existingCart = state.strategy?.type === "cart" ? state.strategy.items : [];
  const freshOrder = isFreshFullOrder(existingCart, state.adjustments, actions, quote, kind);
  let current = (kind === "problem" || freshOrder)
    ? { ...initialState(), customProblem: kind === "problem" ? state.customProblem : null }
    : { ...state, coach: null, prompt: null };
  let appliedAny = false;

  for (const action of actions) {
    if (!action || typeof action !== "object") continue;
    const op = action.op;
    const a = action.a;
    const b = action.b;
    const scope = action.scope;
    const name = typeof action.name === "string" ? action.name.trim() : "";
    const curProblem = effectiveProblem(current, active);
    const total = currentTotal(current, curProblem);

    if (op === "add_count" && hasCount(a)) {
      if (current.strategy?.type === "cart") {
        const idx = matchCartItem(current.strategy.items, name);
        if (idx >= 0) {
          const nextItems = current.strategy.items.map((it, i) =>
            i === idx ? { ...it, count: it.count + a, revision: quote, changed: true } : it);
          current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
          appliedAny = true;
          continue;
        }
      } else if (current.strategy?.type === "basket") {
        current = changeBasket(current, curProblem, { count: (current.strategy.count || 0) + a }, quote);
        appliedAny = true;
        continue;
      } else if (curProblem.count > 0 && curProblem.price > 0) {
        current = setStrategy(current, {
          type: "cart",
          items: [{ name: name || curProblem.name, count: curProblem.count + a, price: curProblem.price, scope: "each", quote, changed: true }],
          quote,
        }, true);
        appliedAny = true;
        continue;
      }
    }

    if (op === "remove_item" && name && current.strategy?.type === "cart") {
      const idx = matchCartItem(current.strategy.items, name);
      if (idx >= 0) {
        const remaining = current.strategy.items.filter((_, i) => i !== idx);
        current = remaining.length
          ? { ...current, strategy: { ...current.strategy, items: remaining }, prompt: null }
          : initialState();
        appliedAny = true;
        continue;
      }
    }

    if (op === "halve" || op === "double") {
      if (total === null) {
        current = ask(current, "unclear", op === "halve" ? "किस रकम का आधा करें?" : "किस रकम को दोगुना करें?", "amount");
        appliedAny = true;
        continue;
      }
      current = withAdjustment(current, curProblem, { kind: op === "halve" ? "div" : "mul", amount: 2, quote });
      appliedAny = true;
      continue;
    }

    if (op === "item" && hasCount(a) && hasAmount(b)) {
      const itemScope = scope === "total" ? "total" : scope === "unsure" ? "unsure" : "each";
      if (actions.length === 1 && !curProblem.free && itemScope === "unsure" && current.strategy?.type !== "cart") {
        current = changeBasket(current, curProblem, { count: a, amount: b, scope: null }, quote);
        appliedAny = true;
        continue;
      }
      if (actions.length === 1 && current.strategy?.type !== "cart" &&
          (name === "" || ["copy", "copies", "notebook", "notebooks", "कॉपी", "पेंसिल", "pencil", "pencils"].includes(name.toLowerCase())) &&
          !curProblem.free) {
        current = changeBasket(current, curProblem, { count: a, amount: b, scope: itemScope === "unsure" ? null : itemScope }, quote);
        appliedAny = true;
        continue;
      }
      const existingItems = current.strategy?.type === "cart" ? current.strategy.items : [];
      const idx = kind === "problem" ? -1 : matchCartItem(existingItems, name);
      const entry = { name: name || "item", count: a, price: b, scope: itemScope === "unsure" ? "each" : itemScope, quote };
      let nextItems;
      if (existingItems.length && idx >= 0 && kind !== "problem") {
        const prevQuote = existingItems[idx].quote;
        const revised = Boolean(prevQuote && quote && prevQuote !== quote);
        nextItems = existingItems.map((it, i) => i === idx
          ? { ...entry, quote: revised ? prevQuote : quote, ...(revised ? { revision: quote } : {}), changed: true }
          : it);
      } else {
        nextItems = [...existingItems, entry];
      }
      if (kind === "problem" || curProblem.free) {
        const first = nextItems[0];
        const title = nextItems.length === 1
          ? `${first.count} ${first.name} (${money(first.price)} ${first.scope === "each" ? "प्रति" : "कुल"})`
          : nextItems.map(it => `${it.count} ${it.name}`).join(" + ");
        current = {
          ...current,
          customProblem: {
            name: first.name, plural: first.name,
            count: nextItems.length === 1 ? first.count : 0,
            price: nextItems.length === 1 && first.scope === "each" ? first.price : 0,
            kind: "studio", title,
          },
        };
      }
      if (current.strategy?.type === "cart" && current.adjustments.length && kind !== "problem") {
        current = { ...current, strategy: { type: "cart", items: nextItems, quote }, prompt: null, coach: null };
      } else {
        current = setStrategy(current, { type: "cart", items: nextItems, quote }, true);
      }
      appliedAny = true;
      continue;
    }

    if (op === "round" && hasAmount(a)) {
      if (curProblem.free && !curProblem.count && current.strategy?.type !== "cart" && current.strategy?.type !== "basket") {
        current = changeBasket(current, curProblem, { amount: a, scope: "each" }, quote);
      } else {
        current = applyMeaning(current, curProblem, "unit", [a], quote) ?? current;
      }
      appliedAny = true;
      continue;
    }

    if (op === "scope" && (scope === "each" || scope === "total")) {
      const next = applyMeaning(current, curProblem, scope === "each" ? "scope_each" : "scope_total", [], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if (op === "add" && hasAmount(a)) {
      if (total === null && current.strategy?.type !== "basket") {
        current = ask(current, "adjustmentBase", `किस रकम में ${money(a)} जोड़ें?`, "amount");
        current.prompt.adjustment = { amount: a, sign: 1, scope: "total", quote };
        appliedAny = true;
        continue;
      }
      const next = applyMeaning(current, curProblem, scope === "each" ? "add_each" : "add_total", [a], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if (op === "sub" && hasAmount(a)) {
      if (total === null && current.strategy?.type !== "basket") {
        current = ask(current, "adjustmentBase", `किस रकम में से ${money(a)} घटाएँ?`, "amount");
        current.prompt.adjustment = { amount: a, sign: -1, scope: "total", quote };
        appliedAny = true;
        continue;
      }
      const opName = scope === "each" ? "take_each" : scope === "total" ? "take_total" : "take_unsure";
      const next = applyMeaning(current, curProblem, opName, [a], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if ((op === "pct_off" || op === "pct_add") && hasAmount(a) && a <= 100) {
      if (total === null) {
        current = ask(current, "unclear", `किस रकम पर ${a}% का हिसाब लगाएँ?`, "amount");
        appliedAny = true;
        continue;
      }
      current = withAdjustment(current, curProblem, { kind: op, amount: a, quote });
      appliedAny = true;
      continue;
    }

    if ((op === "mul" || op === "div") && hasAmount(a) && hasAmount(b)) {
      if (total !== null && round2(a) === round2(total) && current.strategy) {
        current = withAdjustment(current, curProblem, { kind: op, amount: b, quote });
      } else {
        const divides = op === "div";
        if (divides && b === 0) continue;
        current = setStrategy(current, {
          type: "calculation", first: a, second: b, operator: divides ? "÷" : "×",
          result: divides ? round2(a / b) : round2(a * b), quote,
        });
      }
      appliedAny = true;
      continue;
    }

    if (op === "split" && hasAmount(a) && hasAmount(b)) {
      const next = applyMeaning(current, curProblem, "split", [a, b], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if (op === "pay" && hasAmount(a)) {
      if (total === null) {
        current = ask(current, "unclear", `${money(a)} दिए — पहले सामान या कुल बिल बताओ।`, "amount");
        appliedAny = true;
        continue;
      }
      const prevPayIdx = current.adjustments.findIndex(e => e.kind === "pay");
      const targetIdx = prevPayIdx >= 0 ? prevPayIdx : current.adjustments.length;
      current = withAdjustment(current, curProblem, { kind: "pay", amount: a, quote }, targetIdx);
      appliedAny = true;
      continue;
    }

    if (op === "share" && hasCount(a)) {
      if (total === null) {
        current = ask(current, "unclear", `${a} लोगों में बाँटने के लिए पहले कुल रकम बताओ।`, "amount");
        appliedAny = true;
        continue;
      }
      const prevShareIdx = current.adjustments.findIndex(e => e.kind === "share");
      const targetIdx = prevShareIdx >= 0 ? prevShareIdx : current.adjustments.length;
      current = withAdjustment(current, curProblem, { kind: "share", amount: a, quote }, targetIdx);
      appliedAny = true;
      continue;
    }

    if (op === "set_total" && hasAmount(a)) {
      current = setStrategy(current, { type: "stated", amount: a, quote });
      appliedAny = true;
      continue;
    }

    if (op === "answer" && hasAmount(a)) {
      current = ask(current, "method");
      appliedAny = true;
      continue;
    }

    if (op === "group" && hasCount(a) && hasAmount(b) && curProblem.price > 0) {
      const prev = current.strategy?.type === "group" ? current.strategy.groups : [];
      const left = curProblem.count - prev.reduce((s, g) => s + g.count, 0);
      if (a <= left && b === round2(a * curProblem.price)) {
        const groups = [...prev, { count: a, quote }];
        const next = setStrategy(current, { type: "group", groups });
        const full = groups.reduce((s, g) => s + g.count, 0) === curProblem.count;
        current = full ? next : ask(next, "groupNext", undefined, "continue");
        appliedAny = true;
      }
      continue;
    }

    if (op === "recount" && hasCount(a)) {
      if (current.strategy?.type === "cart") {
        const idx = matchCartItem(current.strategy.items, name);
        if (idx >= 0) {
          const nextItems = current.strategy.items.map((it, i) =>
            i === idx ? { ...it, count: a, revision: quote, changed: true } : it);
          current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
          appliedAny = true;
          continue;
        }
      }
      const next = applyMeaning(current, curProblem, "recount", [a], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if (op === "reprice" && hasAmount(a)) {
      if (current.strategy?.type === "cart") {
        const idx = matchCartItem(current.strategy.items, name);
        if (idx >= 0) {
          const nextItems = current.strategy.items.map((it, i) =>
            i === idx ? { ...it, price: a, revision: quote, changed: true } : it);
          current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
          appliedAny = true;
          continue;
        }
      }
      const next = applyMeaning(current, curProblem, "reprice", [a], quote);
      if (next) {
        current = next;
        appliedAny = true;
      }
      continue;
    }

    if (op === "correct" && hasAmount(a)) {
      const last = current.adjustments.at(-1);
      if (current.strategy?.type === "cart" && b !== undefined) {
        const namedIdx = current.strategy.items.findIndex(it => quote.toLowerCase().includes(it.name.toLowerCase()));
        if (namedIdx >= 0) {
          const item = current.strategy.items[namedIdx];
          if (item.count === b || item.price === b) {
            const field = item.count === b ? "count" : "price";
            const nextItems = current.strategy.items.map((it, i) =>
              i === namedIdx ? { ...it, [field]: a, revision: quote, changed: true } : it);
            current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
            appliedAny = true;
            continue;
          }
        }
        if (b !== last?.amount) {
          const countMatches = current.strategy.items.filter(it => it.count === b);
          const priceMatches = current.strategy.items.filter(it => it.price === b);
          if (countMatches.length === 1 && priceMatches.length === 0) {
            const nextItems = current.strategy.items.map(it =>
              it.count === b ? { ...it, count: a, revision: quote, changed: true } : it);
            current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
            appliedAny = true;
            continue;
          }
          if (priceMatches.length === 1 && countMatches.length === 0) {
            const nextItems = current.strategy.items.map(it =>
              it.price === b ? { ...it, price: a, revision: quote, changed: true } : it);
            current = { ...current, strategy: { ...current.strategy, items: nextItems }, prompt: null };
            appliedAny = true;
            continue;
          }
        }
      }
      const revised = reviseNumber(current, curProblem, { amount: a, rejected: b }, new Set(), quote, 0, null);
      if (revised) {
        current = revised;
        appliedAny = true;
      }
    }
  }

  if (!appliedAny) return null;
  if (reply && !current.prompt) current = { ...current, coach: { text: reply } };
  return current;
}

export function formatConversationalReply(state, problem, baseReply, uiLang = "hi") {
  const board = working(state, problem);
  const total = currentTotal(state, problem);
  const sum = board.summary;
  const reply = (baseReply || "").trim();
  const useHindi = /[\u0900-\u097F]/.test(reply) || uiLang === "hi";

  let resultNote = "";
  if (sum?.change) {
    resultNote = useHindi
      ? `कुल ${money(sum.total)} बने, ${money(sum.change.change)} वापस मिलेंगे।`
      : `Total is ${money(sum.total)}, change due ${money(sum.change.change)}.`;
  } else if (sum?.short) {
    resultNote = useHindi
      ? `कुल ${money(sum.total)} बने, ${money(sum.short.short)} और चाहिए।`
      : `Total is ${money(sum.total)}, short by ${money(sum.short.short)}.`;
  } else if (sum?.perPerson) {
    resultNote = useHindi
      ? `कुल ${money(sum.total)} — प्रति व्यक्ति ${money(sum.perPerson.each)}।`
      : `Total is ${money(sum.total)} (${money(sum.perPerson.each)} each).`;
  } else if (total !== null) {
    resultNote = useHindi ? `कुल ${money(total)} हुआ।` : `Running total is ${money(total)}.`;
  }

  if (!reply) return resultNote;
  if (!resultNote) return reply;
  const targetVal = total !== null ? money(total) : "";
  if (targetVal && reply.includes(targetVal)) return reply;
  return `${reply} ${resultNote}`;
}

function clauseParts(tokens) {
  const clauses = [];
  let part = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const hasAction = part.some(word => actionKinds.has(word.kind));
    const result = hasAction && looksLikeResult([token]) && quantities(part).length > 0;
    const correction = hasAction && token.kind === "correction" && quantities(part).length > 0;
    if ((result || correction) && part.length) {
      clauses.push(part);
      part = [];
    }
    if ([".", ";", "।", "!", "?", "then"].includes(token.kind)) {
      if (part.length) clauses.push(part);
      part = [];
    } else {
      part.push(token);
    }
  }
  if (part.length) clauses.push(part);
  return clauses.flatMap(clause => {
    const parts = [];
    const numbers = quantities(clause);
    let start = 0;
    for (let index = 0; index < clause.length; index++) {
      const tok = clause[index];
      const chainWord = ["लेके", "लेकर", "करके", "देके", "देकर", "leke", "lekar", "karke", "deke", "dekar"].includes(tok.word);
      if ((!["plus", ","].includes(tok.kind) && !chainWord) ||
          numbers.some(number => number.start < index && number.end > index)) continue;
      const left = clause.slice(start, index);
      const right = clause.slice(index + 1);
      if (left.some(token => actionKinds.has(token.kind)) && right.some(token => actionKinds.has(token.kind)) &&
          spokenAmounts(left, quantities(left)).length > 0 && spokenAmounts(right, quantities(right)).length > 0) {
        parts.push(left);
        start = index + 1;
      }
    }
    return [...parts, clause.slice(start)];
  });
}

function groupSteps(tokens, numbers, problem) {
  const steps = [];
  for (const number of numbers) {
    const next = tokens[number.end];
    const after = tokens[number.end + 1];
    const more = number.amount === 1 && (next?.kind === "more" ||
      (next?.kind === "plus" && ["के", "का", "की", "aur", "ke", "ka", "ki"].includes(after?.word)));
    if (next?.kind === "item" || more) steps.push(number);
  }
  return steps.map((step, i) => {
    const end = steps[i + 1]?.start ?? tokens.length;
    const phrase = tokens.slice(step.start, end);
    while (phrase.at(-1)?.kind === "plus") phrase.pop();
    const statedNumber = numbers.find(number => number.start > step.start && number.start < end);
    const stated = statedNumber?.amount;
    const singlePrice = stated === problem.price &&
      phrase.some(token => token.kind === "every" || token.word === "at");
    return { count: step.amount, expected: step.amount * problem.price,
      stated: singlePrice ? undefined : stated, singlePrice, phrase };
  });
}

function correctionAmounts(tokens, numbers) {
  if (numbers.length === 0 || numbers.length > 2) return null;
  const instead = tokens.findIndex(token => token.kind === "instead");
  const no = tokens.findLastIndex(token => token.kind === "no");
  const says = tokens.some(token => token.kind === "said");
  const repairs = tokens.slice(0, 3).some(token => token.kind === "correction" || token.kind === "no");
  const marker = instead >= 0 ? instead : no;
  if (marker < 0) {
    return numbers.length === 1 && (says || repairs) ? { amount: numbers[0].amount } : null;
  }
  if (numbers.length === 1) {
    return repairs && instead < 0 && no < numbers[0].start &&
      ["no", "नही", "नहीं", "nahi", "nahin"].includes(tokens[no].word) ? { amount: numbers[0].amount } : null;
  }
  const [first, second] = numbers;
  if (instead < 0 && no < first.start &&
      !tokens.slice(first.end, second.start).some(token => punctuation.has(token.kind))) return null;
  const englishMarker = ["not", "instead", "didn't", "wasn't", "don't"].includes(tokens[marker].word);
  const chooseSecond = marker < first.start || (marker < second.start && !englishMarker);
  return chooseSecond ? { amount: second.amount, rejected: first.amount } :
    { amount: first.amount, rejected: second.amount };
}

function reviseNumber(state, problem, correction, words, quote, sign, scope) {
  const { amount, rejected } = correction;
  if (!hasAmount(amount)) return null;
  const strategy = state.strategy;
  const last = state.adjustments.at(-1);
  let updated;
  const changeUnit = strategy?.type === "round" &&
    (words.has("round") || !sign && ((!last && rejected === undefined) ||
      rejected === strategy.unit && rejected !== last?.amount));
  if (changeUnit) {
    updated = { ...strategy, unit: amount, followup: quote };
  } else if (!sign && rejected !== undefined && rejected !== last?.amount) {
    if (strategy?.type === "split") {
      const at = strategy.parts.indexOf(rejected);
      if (at >= 0 && at === strategy.parts.lastIndexOf(rejected)) {
        updated = { ...strategy, parts: strategy.parts.map((part, index) => index === at ? amount : part),
          followup: quote };
      }
    } else if (strategy?.type === "calculation") {
      const { first, second, operator } = strategy;
      if ((first === rejected) !== (second === rejected)) {
        const left = first === rejected ? amount : first;
        const right = second === rejected ? amount : second;
        if (operator === "÷" && (!right || !problem.free && !Number.isInteger(round2(left * 100 / right)))) {
          return ask(state, "unclear");
        }
        updated = { ...strategy, first: left, second: right,
          result: operator === "÷" ? round2(left / right) : round2(left * right), followup: quote };
      }
    }
  }
  if (updated) {
    const next = { ...state, strategy: updated, prompt: null, coach: null };
    if (last) return withAdjustment(next, problem, last, next.adjustments.length - 1);
    if (updated.type === "round") return ask(next, "continue");
    if (updated.type === "split" && updated.parts.length === 1) {
      return ask(next, "splitNext", undefined, "amount");
    }
    if (updated.type === "split" && updated.parts.reduce((sum, part) => sum + part, 0) !== problem.price) {
      return ask(next, "compare");
    }
    return next;
  }
  if (rejected !== undefined && rejected !== last?.amount) {
    return ask(state, "unclear", "कौन-सा कदम बदलना है?", "repeat");
  }
  if (last) {
    return withAdjustment(state, problem, {
      ...last, amount, sign: sign || last.sign, scope: scope ?? last.scope, revision: quote,
    }, state.adjustments.length - 1);
  }
  return null;
}

const basketPurchasing = /\b(?:buy|bought|take|took|getting|got|pick|picked|purchased|choose|chose|kharid\w*|liye|leen)\b|(?:खरीद|लीं|लिये|लिए|लेती|लेता|लेने)/u;
const countName = /\b(?:quantity|qty|count|kitni|kitne|ginti)\b|(?:संख्या|गिनती|कितनी|कितने)/u;
const priceName = /\b(?:price|rate|daam|kimat|keemat)\b|(?:दाम|कीमत|भाव)/u;
const printedPrice = /\b(?:printed|displayed|tagged|sticker|same price|same rate|wahi daam)\b|(?:छपा|छपे|लिखे हुए दाम|वही दाम|उसी भाव)/u;

function basketOperands(tokens, numbers) {
  const counts = numbers.filter(number => {
    if (tokens[number.start - 1]?.kind === "currency" || tokens[number.end]?.kind === "currency") return false;
    const noun = tokens[number.end];
    return noun?.kind === "item" || noun?.kind === "more" && tokens[number.end + 1]?.kind === "item" ||
      tokens[number.start - 1]?.kind === "item" && tokens[number.end]?.kind === "every";
  });
  // "पाँच सौ की एक" says the price of one item, not a second amount.
  const priceOfOne = numbers.find(number => number.amount === 1 &&
    ["की", "का", "ki", "ka", "for"].includes(tokens[number.start - 1]?.word) &&
    ["item", undefined].includes(tokens[number.end]?.kind) &&
    numbers.some(other => other !== number && !counts.includes(other)));
  const prices = spokenAmounts(tokens, numbers, true)
    .filter(number => !counts.includes(number) && number !== priceOfOne);
  return { counts: counts.filter(number => number !== priceOfOne), prices, priceOfOne };
}

function basketScopeOf(tokens, words, counts, prices, priceOfOne) {
  const marker = tokens.findIndex(token => token.kind === "no");
  const explicit = scopeOf(words);
  if (marker >= 0 && words.has("every") && words.has("all")) {
    const before = scopeOf(kinds(tokens.slice(0, marker)));
    const after = scopeOf(kinds(tokens.slice(marker + 1)));
    if (tokens[marker].word === "not" && before) return before;
    if (after) return after;
    return tokens.findLast(token => token.kind === "every" || token.kind === "all").kind === "every" ? "each" : "total";
  }
  if (marker >= 0 && explicit) {
    const qualified = tokens.findIndex(token => token.kind === (explicit === "each" ? "every" : "all"));
    const opposite = explicit === "each" ? "total" : "each";
    const negation = tokens[marker].word;
    if (negation === "not" && marker < qualified &&
        tokens.slice(marker + 1, qualified).every(token => ["for", "the", "in"].includes(token.word)) ||
        ["नहीं", "नही", "nahi", "nahin"].includes(negation) && marker > qualified) return opposite;
  }
  if (explicit) return explicit;
  if (priceOfOne && prices.length === 1) return "each";
  if (counts.length === 2 && counts.some(number => number.amount === 1) && prices.length === 1) return "each";
  if (counts.length && prices.length === 1) {
    const price = prices[0];
    const count = counts.at(-1);
    if (tokens.slice(count.end, price.start).some(token => ["at", "apiece"].includes(token.word))) return "each";
    if (tokens.slice(Math.min(count.end, price.end), Math.max(count.start, price.start))
        .some(token => token.word === "for")) return "total";
  }
  return null;
}

function applyBasketClause(state, problem, tokens, words, rawNumbers, quote, explicitSign, clauseText) {
  if (words.has("multiply") || words.has("divide") || words.has("split") || words.has("percent")) return null;
  const basket = state.strategy?.type === "basket" ? state.strategy : null;
  const { counts, prices: statedAmounts, priceOfOne } = basketOperands(tokens, rawNumbers);
  const repairAt = tokens.findLastIndex(token => token.kind === "no");
  const priceScopeStart = counts.length === 1 ? counts[0].start : -1;
  const discardedCount = priceScopeStart > repairAt && repairAt >= 0 &&
    tokens[repairAt].word !== "not" && statedAmounts.length === 2 &&
    statedAmounts[0].end <= repairAt && statedAmounts[1].start >= counts[0].end &&
    tokens.slice(statedAmounts[0].end, repairAt).every(token => punctuation.has(token.kind));
  const prices = discardedCount ? statedAmounts.slice(1) : statedAmounts;
  const basketScope = basketScopeOf(tokens, words, counts, prices, priceOfOne);
  const pending = state.prompt?.code;
  const buying = basketPurchasing.test(clauseText);
  const namedCount = countName.test(clauseText);
  const mentionsCount = counts.length > 0 || namedCount;
  const mentionsPrice = prices.some(number => tokens[number.end]?.kind === "currency" ||
    tokens[number.start - 1]?.kind === "currency") || priceName.test(clauseText) || words.has("round") || words.has("put");
  const operands = rawNumbers.filter(number => counts.includes(number) || prices.includes(number));
  const corrected = correctionAmounts(tokens, operands);
  const countRepair = counts.length === 2 ? correctionAmounts(tokens, counts) : null;
  const priceRepair = counts.length && prices.length === 2 ? correctionAmounts(tokens, prices) : null;
  const count = countRepair?.amount ?? (counts.length === 1 ? counts[0].amount :
    namedCount && rawNumbers.length === 1 && !mentionsPrice ? rawNumbers[0].amount :
      counts.length === 2 && counts.some(number => number.amount === 1) ?
        counts.find(number => number.amount > 1)?.amount : null);
  const amount = priceRepair?.amount ?? (prices.length === 1 ? prices[0].amount : null);
  const statedPrice = printedPrice.test(clauseText);

  if (basket && corrected) {
    const { amount: replacement, rejected } = corrected;
    const last = state.adjustments.at(-1);
    if (hasCount(replacement) && (mentionsCount ||
        rejected === basket.count && rejected !== basket.amount && rejected !== last?.amount)) {
      return changeBasket(state, problem, { count: replacement, scope: basketScope ?? basket.scope }, quote);
    }
    if (hasAmount(replacement) && (mentionsPrice && (!explicitSign || words.has("round") || priceName.test(clauseText)) ||
        rejected === basket.amount && rejected !== last?.amount)) {
      return changeBasket(state, problem, { amount: replacement, scope: basketScope ?? basket.scope }, quote);
    }
    if (!hasAmount(basket.amount) || pending === "basketScope") {
      return ask(state, pending, "संख्या बदलनी है या दाम?", "amount");
    }
    return null;
  }

  const takingBasket = buying && hasCount(count) && explicitSign < 0 &&
    !/\b(?:off|away|minus|remove|subtract|from|reduce)\b|(?:घट|निकाल|कम|काट)/u.test(clauseText);
  if (explicitSign && !words.has("round") && !words.has("put") && !takingBasket) {
    if (basket && hasCount(count) && !amount) {
      const nextCount = basket.count + explicitSign * count;
      return hasCount(nextCount) ? changeBasket(state, problem, { count: nextCount }, quote) :
        ask(state, "unclear", "कितनी चीज़ें रखें?", "amount");
    }
    return null;
  }

  if (basket) {
    if (pending === "basketScope" && !buying && !namedCount && rawNumbers.length === 1 &&
        rawNumbers[0].amount === 1 && !words.has("currency") && !words.has("no")) {
      const after = tokens.slice(rawNumbers[0].end);
      const noun = after[0];
      const keyed = noun?.kind === "item" || ["नग", "वाले", "वाली", "piece", "book"].includes(noun?.word);
      if (keyed && ["की", "के", "का", "कीमत", "भाव", "ka", "ki", "ke"].includes(after[1]?.word)) {
        return changeBasket(state, problem, { scope: "each" }, quote);
      }
    }
    if (hasCount(count) && words.has("more") && !hasAmount(amount)) {
      const nextCount = basket.count + count;
      return hasCount(nextCount) ? changeBasket(state, problem, { count: nextCount }, quote) :
        ask(state, "unclear", "कितनी चीज़ें रखें?", "amount");
    }
    if (hasCount(count) || pending === "basketCount" && rawNumbers.length === 1 && hasCount(rawNumbers[0].amount)) {
      const nextCount = hasCount(count) ? count : rawNumbers[0].amount;
      const changes = { count: nextCount };
      if (hasAmount(amount)) {
        changes.amount = amount;
        changes.scope = basketScope;
      } else if (statedPrice) {
        changes.amount = problem.price;
        changes.scope = "each";
      }
      return changeBasket(state, problem, changes, quote);
    }
    if (pending === "basketPrice" && statedPrice) {
      return changeBasket(state, problem, { amount: problem.price, scope: "each" }, quote);
    }
    if (pending === "basketScope" && basketScope === "total" && rawNumbers.length === 1 &&
        rawNumbers[0].amount === basket.count && !mentionsPrice &&
        tokens.some(token => ["all", "सभी", "सब", "sab"].includes(token.word))) {
      return changeBasket(state, problem, { scope: basketScope }, quote);
    }
    if (hasAmount(amount) && (pending === "basketPrice" || mentionsPrice && basketScope)) {
      return changeBasket(state, problem, { amount, scope: basketScope ?? basket.scope }, quote);
    }
    if (basketScope && (pending === "basketScope" || !state.adjustments.length && !rawNumbers.length)) {
      return changeBasket(state, problem, { scope: basketScope }, quote);
    }
    if (pending === "basketPrice" || pending === "basketCount" || pending === "basketScope") return state;
    return null;
  }

  if (!hasCount(count)) return null;
  const worksheetGroup = count <= problem.count && !buying && !words.has("round") && !words.has("put") &&
    (words.has("group") || counts.length > 1 || amount === count * problem.price ||
      amount === problem.price && basketScope === "each");
  if (worksheetGroup || count === problem.count && !amount && !buying && !statedPrice) return null;
  if (prices.length > 1 && !priceRepair) {
    return ask(state, "unclear", `${count} ${problem.plural} के लिए कौन-सा दाम माना?`, "amount");
  }
  if (!hasAmount(amount) && !buying && !statedPrice && count <= problem.count && !words.has("round")) return null;
  const priorUnit = state.strategy?.type === "round" ? state.strategy.unit : null;
  const carriedRate = !hasAmount(amount) && !statedPrice && hasAmount(priorUnit);
  return changeBasket(state, problem, {
    count, amount: hasAmount(amount) ? amount : statedPrice ? problem.price : carriedRate ? priorUnit : null,
    scope: basketScope ?? (statedPrice || carriedRate ? "each" : null),
  }, quote);
}

function applyClause(state, rawProblem, tokens, transcript) {
  const problem = effectiveProblem(state, rawProblem);
  const words = kinds(tokens);
  const rawNumbers = quantities(tokens);
  const numbers = spokenAmounts(tokens, rawNumbers);
  const quote = quoteOf(transcript, tokens);
  const strategy = state.strategy;
  const clauseText = tokens.map(token => token.word).join(" ");
  const denied = tokens.some((token, i) => token.kind === "no" &&
    (actionKinds.has(tokens[i + 1]?.kind) ||
      ["नहीं", "नही", "nahin", "nahi"].includes(token.word) && actionKinds.has(tokens[i - 1]?.kind)));
  if (denied && !tokens.some(token => token.kind === "correction" || token.kind === "said")) {
    return ask(state, "negated", "फिर तुमने कौन-सा कदम लिया?", "repeat");
  }
  if (words.has("currency") && /\b(?:nikaal|nikal) do\b|(?:निकाल दो|निकाल लो)/u.test(clauseText)) words.add("subtract");
  if (words.has("currency") && /\b(?:daal|dal) do\b|(?:डाल दो|डाल लो)/u.test(clauseText)) words.add("add");
  if (/(?:अलग से|\balag se\b)/u.test(clauseText) && ["add", "sum", "subtract"].some(kind => words.has(kind))) {
    words.delete("split");
  }
  const linked = words.has("reference") || /\b(?:is|us) (?:me|mein)\b|\bto (?:it|this|that)\b/iu.test(clauseText) ||
    /(?:इस|उस)\s+में/u.test(clauseText);
  const distributed = rawNumbers.some((number, index) => distributedRepeat(tokens, rawNumbers[index - 1], number));
  const wholeBill = /(?:पूरे|सारे) (?:बिल|हिसाब)|\b(?:whole|entire|poore|pure|saare) (?:bill|order|hisab|hisaab)\b/u.test(clauseText);
  const scope = scopeOf(words) ?? (distributed ? "each" : linked || wholeBill ? "total" : null);
  const correction = correctionAmounts(tokens, numbers);
  const amounts = correction ? [correction.amount] : numbers.map(number => number.amount);

  // Offline / fast percentage fallback (e.g. "10% off", "18% add")
  if (words.has("percent") && amounts.length === 1 && hasAmount(amounts[0]) && amounts[0] <= 100 && currentTotal(state, problem) !== null) {
    const isAdd = words.has("add") || words.has("+") || words.has("sum") || /\b(?:tax|gst|tip|extra)\b/iu.test(clauseText);
    return withAdjustment(state, problem, { kind: isAdd ? "pct_add" : "pct_off", amount: amounts[0], quote });
  }

  const moreMoney = words.has("currency") && state.prompt?.code !== "splitNext" &&
    (words.has("more") || words.has("plus") && (linked || amounts.length === 1 && strategy));
  const binaryOperator = numbers.length === 2 && tokens.slice(numbers[0].end, numbers[1].start)
    .find(token => ["+", "-", "sum", "subtract", "multiply", "divide"].includes(token.kind))?.kind;
  const explicitSign = words.has("subtract") || tokens[0].kind === "-" ? -1 :
    binaryOperator === "-" ? -1 : words.has("add") || words.has("+") || words.has("sum") || moreMoney ? 1 : 0;
  const report = looksLikeResult(tokens) && amounts.length === 1 &&
    tokens.every(token => !actionKinds.has(token.kind));
  if (report && strategy) {
    const total = currentTotal(state, problem);
    return total === null || total === amounts[0] ? state : ask(state, "compare");
  }
  const basket = applyBasketClause(state, problem, tokens, words, rawNumbers, quote, explicitSign, clauseText);
  if (basket) return basket;
  if (correction && strategy && !words.has("more")) {
    const revised = reviseNumber(state, problem, correction, words, quote, explicitSign, scope);
    if (revised) return revised;
  }
  if (words.has("no") && !correction) return ask(state, "unclear");
  const pendingAmount = ["additionAmount", "deductionAmount"].includes(state.prompt?.code) ? state.prompt : null;
  const spokenAmount = numbers.length === 1 && tokens[numbers[0].end]?.kind !== "item";
  const adjusting = explicitSign && (spokenAmount || words.has("subtract") || words.has("add") ||
    amounts.length === 0 || linked || binaryOperator);
  const awaitingUnit = state.prompt?.code === "roundAmount";
  const awaitingScope = state.prompt?.code === "roundEach";
  const itemQuantity = rawNumbers.find(number => number.amount > 1 && tokens[number.end]?.kind === "item");
  const collective = Boolean(itemQuantity) ||
    tokens.some(token => collectiveItems.has(token.word));
  const amountPerItem = words.has("every") && !itemQuantity && !explicitSign &&
    !words.has("multiply") && !words.has("divide") &&
    (words.has("currency") && !collective || words.has("put") || words.has("item") && amounts.length === 1 && !collective ||
      words.has("item") &&
      /(?<!\p{L})(?:at|costs?|की|का|ki|ka)(?!\p{L})/u.test(clauseText));
  const introducedPrice = words.has("round") ||
    amountPerItem || words.has("put") && words.has("item") && !explicitSign;
  if (introducedPrice || !adjusting && (awaitingUnit || awaitingScope)) {
    if (itemQuantity && itemQuantity.amount !== problem.count && words.has("every")) {
      return ask(state, "groupCount", `इसमें कितनी ${problem.plural} का हिसाब है?`, "amount");
    }
    const pending = awaitingScope ? state.prompt.candidate : null;
    const unit = amounts.length === 1 ? amounts[0] : amounts.length === 0 ? pending?.unit : undefined;
    if (!hasAmount(unit)) return ask(state, "roundAmount", undefined, "amount");
    const perItem = !words.has("all") && (words.has("every") || distributed ||
      words.has("item") && !collective || awaitingUnit);
    if (!perItem) {
      const next = ask(state, "roundEach", undefined, "scope-general");
      next.prompt.candidate = { unit, quote: pending?.quote || quote };
      return next;
    }
    return ask(setStrategy(state, { type: "round", unit, quote: pending?.quote || quote,
      followup: pending ? quote : "" }), "continue");
  }
  if (state.adjustments.length && !explicitSign && scope && amounts.length === 0) {
    const pending = state.adjustments.findLastIndex(step => !step.kind && !step.scope);
    const index = pending >= 0 ? pending : state.adjustments.length - 1;
    return withAdjustment(state, problem, { ...state.adjustments[index], scope, revision: quote }, index);
  }
  if (words.has("split") || !adjusting && state.prompt?.code === "splitNext") {
    const parts = state.prompt?.code === "splitNext" && !words.has("split")
      ? [...strategy.parts, ...amounts] : amounts;
    const next = { type: "split", parts, quote: parts.length > amounts.length ? strategy.quote : quote,
      followup: parts.length > amounts.length ? quote : "" };
    if (parts.length === 1 && hasAmount(parts[0])) {
      return ask(setStrategy(state, next), "splitNext", undefined, "amount");
    }
    if (parts.length !== 2 || !parts.every(hasAmount)) {
      return ask(state, "unclear", "दाम को किन दो हिस्सों में बाँटा?", "amount");
    }
    const nextState = setStrategy(state, next);
    return !problem.price || parts[0] + parts[1] === problem.price ? nextState : ask(nextState, "compare");
  }
  const repeatingPrices = problem.price > 0 && explicitSign === 1 && amounts.length === problem.count &&
    amounts.every(amount => amount === problem.price);
  const repeats = rawNumbers.find(number => tokens[number.end]?.kind === "repeat");
  const repeatedAddition = explicitSign === 1 && rawNumbers.length === 2 && repeats;
  if (words.has("multiply") || words.has("divide") || repeatingPrices || repeatedAddition) {
    const operands = rawNumbers.map(number => number.amount);
    const multiplied = words.has("multiply");
    if (problem.price > 0 && (repeatingPrices || repeatedAddition && repeats.amount === problem.count &&
        rawNumbers.find(number => number !== repeats)?.amount === problem.price ||
        multiplied && operands.length === 2 &&
        operands.includes(problem.count) && operands.includes(problem.price))) {
      return setStrategy(state, { type: "direct", multiplied, quote });
    }
    if (operands.length === 1 && hasAmount(operands[0]) && currentTotal(state, problem) !== null) {
      return withAdjustment(state, problem, { kind: words.has("divide") ? "div" : "mul", amount: operands[0], quote });
    }
    if (operands.length !== 2 || !operands.every(hasAmount)) {
      return ask(state, "unclear", "किन दो संख्याओं का हिसाब लगाएँ?", "amount");
    }
    const divides = words.has("divide");
    const [first, second] = repeatedAddition ? [rawNumbers.find(number => number !== repeats).amount, repeats.amount] : operands;
    if (divides && (!second || !problem.free && !Number.isInteger(round2(first * 100 / second)))) {
      return ask(state, "unclear", "इस भाग में पूरे पैसे नहीं बनते। पूरा तरीका बताओ।", "amount");
    }
    return setStrategy(state, { type: "calculation", first, second, operator: divides ? "÷" : "×",
      result: divides ? round2(first / second) : round2(first * second), quote });
  }
  const groups = groupSteps(tokens, rawNumbers, problem);
  const grouping = groups.some(group => group.stated !== undefined || group.singlePrice) ||
    words.has("sum") || words.has("add") || words.has("group") ||
    groups.length > 1 && words.has("plus") || strategy?.type === "group" && words.has("more");
  if (groups.length && grouping && !words.has("subtract") && !correction && problem.count > 0) {
    const previous = strategy?.type === "group" ? strategy.groups : [];
    let updated = [...previous];
    for (const group of groups) {
      const left = problem.count - updated.reduce((sum, entry) => sum + entry.count, 0);
      if (!hasAmount(group.count) || group.count > left) {
        return ask(state, "groupCount", `इस समूह में कितनी ${problem.plural} का हिसाब है?`, "amount");
      }
      if (group.stated !== undefined && group.stated !== group.expected) {
        return ask(state, "unclear", `${group.count} चीज़ों के लिए ${money(group.stated)} सुना। इस समूह का हिसाब फिर बताओ।`, "repeat");
      }
      updated.push({ count: group.count, quote: quoteOf(transcript, group.phrase) });
    }
    const next = setStrategy(state, { type: "group", groups: updated });
    const full = updated.reduce((sum, entry) => sum + entry.count, 0) === problem.count;
    return full ? next : ask(next, "groupNext", undefined, "continue");
  }
  if (state.prompt?.adjustment && !explicitSign && amounts.length === 1 && hasAmount(amounts[0])) {
    const next = setStrategy(state, { type: "stated", amount: amounts[0] });
    return withAdjustment(next, problem, { ...state.prompt.adjustment, scope: "total", revision: quote });
  }
  if (adjusting || pendingAmount && amounts.length) {
    const sign = explicitSign || pendingAmount.sign;
    const target = scope ?? pendingAmount?.scope;
    const total = currentTotal(state, problem);
    let next = state;
    let amount = amounts.length === 1 ? amounts[0] : undefined;
    const repeated = linked && amounts.length === 2 && amounts[0] === amounts[1] &&
      tokens.slice(numbers[0].end, numbers[1].start).some(token => token.kind === "reference" || token.kind === "add") &&
      tokens.slice(numbers[1].end).some(token => token.kind === "add");
    if (repeated) {
      amount = amounts[0];
    } else if ((linked || binaryOperator) && amounts.length === 2 &&
        (amounts[0] === total || total === null) && hasAmount(amounts[0])) {
      if (total === null) next = setStrategy(state, { type: "stated", amount: amounts[0] });
      amount = amounts[1];
    }
    if (!hasAmount(amount)) {
      const question = ask(state, sign > 0 ? "additionAmount" : "deductionAmount", undefined, "amount");
      question.prompt = { ...question.prompt, sign, scope: target };
      return question;
    }
    const firstRoundDeduction = sign < 0 && ["round", "basket"].includes(strategy?.type) && state.adjustments.length === 0;
    const adjustment = { amount, sign, scope: target ?? (firstRoundDeduction ? null : "total"), quote };
    const pendingScope = state.adjustments.findLastIndex(step => !step.kind && !step.scope);
    const earlier = state.adjustments[pendingScope];
    if (target && !linked && !words.has("more") && !words.has("plus") &&
        earlier?.amount === amount && earlier.sign === sign) {
      return withAdjustment(state, problem, { ...earlier, scope: target, revision: quote }, pendingScope);
    }
    if (baseTotal(next.strategy, problem) === null && next.strategy?.type !== "basket") {
      const question = ask(state, "adjustmentBase",
        sign > 0 ? `किस रकम में ${money(amount)} जोड़ें?` : `किस रकम में से ${money(amount)} घटाएँ?`, "amount");
      if (target !== "each") question.prompt.adjustment = adjustment;
      return question;
    }
    return withAdjustment(next, problem, adjustment);
  }
  if (amounts.length === 1 && !problem.free && (amounts[0] >= problem.price || words.has("answer") ||
      numbers[0].start === 0 && numbers[0].end === tokens.length) && !words.has("item")) {
    return ask(state, "method");
  }
  if (state.prompt?.code === "scope") return state;
  return ask(state, "unclear", undefined, "repeat");
}

function removeRepeatedSegments(transcript) {
  const normalize = part => part.toLowerCase().replace(/[\s.,!?;।]+/gu, " ").trim();
  const parts = transcript.split(/\n+/u);
  const kept = [];
  for (const part of parts) {
    const words = normalize(part);
    const previous = normalize(kept.at(-1) ?? "");
    // Whisper can echo the end of a segment as its own line.
    if (words.split(" ").length >= 4 && (previous === words || previous.endsWith(` ${words}`)) &&
        !/(?:फिर से|एक बार और|\bagain\b)/u.test(words)) continue;
    kept.push(part);
  }
  return kept.join(" ");
}

export function turnParts(transcript) {
  const text = removeRepeatedSegments(transcript);
  return clauseParts(tokenize(text)).map(part => text.slice(part[0].start, part.at(-1).end));
}

export function applyTurn(state, problem, transcript) {
  if (problem.challenge) return state;
  if (typeof transcript !== "string") return ask(state, "repeat");
  transcript = removeRepeatedSegments(transcript);
  const tokens = tokenize(transcript);
  if (!tokens.length) return ask(state, "repeat");
  const clauses = clauseParts(tokens);
  // A spoken scope may follow its subtraction after a brief pause.
  return clauses.reduce((current, clause) => applyClause(current, problem, clause, transcript), state);
}

export function working(state, rawProblem) {
  const problem = effectiveProblem(state, rawProblem);
  const strategy = state.strategy;
  const spoken = strategy?.type === "basket" ? strategy : null;
  const cart = strategy?.type === "cart" ? strategy : null;
  const singleCart = cart && cart.items.length === 1 ? cart.items[0] : null;
  const visualCount = spoken ? Math.min(spoken.count ?? 0, 24) :
    singleCart ? Math.min(singleCart.count, 24) : problem.count;
  const perItem = Array.from({ length: visualCount }, () => []);
  const rows = [];
  const groups = [];
  let unallocated = null;
  const summary = { total: null, change: null, short: null, perPerson: null };
  if (!strategy) return { perItem, rows, groups, unallocated };
  let basket;
  if (spoken) {
    const { quote, followup, amount, count, scope } = spoken;
    const equation = basketEquation(spoken, problem);
    const choices = hasAmount(amount) && hasCount(count) && !scope ? ["total", "each"].map(choice => ({
      scope: choice,
      label: choice === "each" ? `हर ${problem.name} का दाम` : "सभी का कुल दाम",
      equation: basketEquation(spoken, problem, choice),
      total: basketTotal(spoken, choice),
    })) : [];
    basket = { count, amount, scope, pending: !equation, quote, choices };
    if (equation) {
      if (scope === "each") perItem.forEach(item => item.push({ label: money(amount), type: "working" }));
      rows.push({ equation, quote, revision: followup });
    }
  }
  if (cart) {
    if (singleCart) {
      const itemTotal = cartItemTotal(singleCart);
      const eq = singleCart.scope === "each"
        ? `${singleCart.count} × ${money(singleCart.price)} = ${money(itemTotal)}`
        : `${singleCart.count} ${singleCart.name} का कुल = ${money(itemTotal)}`;
      rows.push({ equation: eq, quote: singleCart.quote, revision: singleCart.revision, changed: Boolean(singleCart.changed) });
    } else if (cart.items.length > 1) {
      let running = 0;
      for (const item of cart.items) {
        const sub = cartItemTotal(item);
        running = round2(running + sub);
        const eq = item.scope === "each"
          ? `${item.count} ${item.name} × ${money(item.price)} = ${money(sub)}`
          : `${item.count} ${item.name} = ${money(sub)}`;
        rows.push({ equation: eq, quote: item.quote, revision: item.revision, changed: Boolean(item.changed) });
      }
      const sumExpr = cart.items.map(item => money(cartItemTotal(item))).join(" + ");
      rows.push({ equation: `${sumExpr} = ${money(running)}` });
    }
  }
  if (strategy.type === "round") {
    const { unit, quote, followup } = strategy;
    const subtotal = round2(unit * problem.count);
    perItem.forEach(item => item.push({ label: money(unit), type: "working" }));
    rows.push({ equation: `${perItem.map(() => money(unit)).join(" + ")} = ${money(subtotal)}`, quote, revision: followup });
  }
  if (strategy.type === "group") {
    let start = 0;
    for (const group of strategy.groups) {
      groups.push({ start, count: group.count, amount: group.count * problem.price, quote: group.quote });
      start += group.count;
    }
    const sum = groups.reduce((total, group) => total + group.amount, 0);
    const amounts = groups.map(group => money(group.amount)).join(" + ");
    rows.push({ equation: groups.length > 1 ? `${amounts} = ${money(sum)}` : `${groups[0].count} × ${money(problem.price)} = ${money(sum)}` });
  }
  if (strategy.type === "split") {
    const { parts, quote, followup } = strategy;
    perItem.forEach(item => parts.forEach(part => item.push({ label: money(part), type: "working" })));
    if (parts.length === 2) {
      const [a, b] = parts;
      rows.push({ equation: `${money(a)} + ${money(b)} = ${money(a + b)}`, quote, revision: followup });
      const first = a * problem.count;
      const second = b * problem.count;
      rows.push({ equation: `${money(first)} + ${money(second)} = ${money(first + second)}` });
    } else {
      rows.push({ equation: `${money(parts[0])} + …`, quote });
    }
  }
  if (strategy.type === "direct") {
    const expression = strategy.multiplied ? `${problem.count} × ${money(problem.price)}` :
      perItem.map(() => money(problem.price)).join(" + ");
    rows.push({ equation: `${expression} = ${money(problem.price * problem.count)}`, quote: strategy.quote });
  }
  if (strategy.type === "calculation") {
    const { first, second, result, operator, quote, followup } = strategy;
    rows.push({ equation: `${money(first)} ${operator} ${second} = ${money(result)}`, quote, revision: followup });
  }
  let total = baseTotal(strategy, problem);
  if (total === null) {
    return {
      perItem, rows, groups, unallocated,
      ...(basket ? { basket } : {}),
      ...(cart ? { cart: { items: cart.items, total: null } } : {}),
      ...(state.customProblem ? { customProblem: state.customProblem } : {}),
    };
  }
  summary.total = total;
  const ordered = [
    ...state.adjustments.filter(e => e.kind !== "pay" && e.kind !== "share"),
    ...state.adjustments.filter(e => e.kind === "pay"),
    ...state.adjustments.filter(e => e.kind === "share"),
  ];
  for (const entry of ordered) {
    if (entry.kind === "pct_off" || entry.kind === "pct_add") {
      const isOff = entry.kind === "pct_off";
      const delta = round2(total * entry.amount / 100);
      const result = round2(total + (isOff ? -delta : delta));
      const symbol = isOff ? "−" : "+";
      rows.push({
        equation: `${money(total)} ${symbol} ${entry.amount}% (${money(delta)}) = ${money(result)}`,
        quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision),
      });
      total = result;
      summary.total = total;
      continue;
    }
    if (entry.kind === "mul" || entry.kind === "div") {
      const isMul = entry.kind === "mul";
      const result = isMul ? round2(total * entry.amount) : round2(total / entry.amount);
      rows.push({
        equation: `${money(total)} ${isMul ? "×" : "÷"} ${entry.amount} = ${money(result)}`,
        quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision),
      });
      total = result;
      summary.total = total;
      continue;
    }
    if (entry.kind === "share") {
      const each = round2(total / entry.amount);
      rows.push({
        equation: `${money(total)} ÷ ${entry.amount} = ${money(each)}`,
        quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision),
        tag: "per_person",
      });
      summary.perPerson = { count: entry.amount, each };
      continue;
    }
    if (entry.kind === "pay") {
      const cash = round2(entry.amount);
      if (cash >= total) {
        const change = round2(cash - total);
        rows.push({
          equation: `${money(cash)} − ${money(total)} = ${money(change)}`,
          quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision),
          tag: "change",
        });
        summary.change = { paid: cash, bill: total, change };
        summary.short = null;
      } else {
        const short = round2(total - cash);
        rows.push({
          equation: `${money(total)} − ${money(cash)} = ${money(short)}`,
          quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision),
          tag: "short",
        });
        summary.short = { paid: cash, bill: total, short };
        summary.change = null;
      }
      continue;
    }
    const symbol = entry.sign < 0 ? "−" : "+";
    const value = changeValue(entry, strategy, problem);
    const result = round2(total + entry.sign * value);
    if (entry.scope === "each") {
      perItem.slice(0, itemCount(strategy, problem)).forEach(item => item.push({
        label: `${symbol}${money(entry.amount)}`, type: entry.sign < 0 ? "deduction" : "working",
      }));
    } else if (entry.sign < 0 && (!unallocated?.pending || !entry.scope)) {
      unallocated = { subtotal: total, amount: entry.amount, pending: !entry.scope };
    }
    rows.push({ equation: `${money(total)} ${symbol} ${money(value)} = ${money(result)}`,
      quote: entry.quote, revision: entry.revision, changed: Boolean(entry.revision) });
    total = result;
    summary.total = total;
  }
  return {
    perItem, rows, groups, unallocated,
    ...(basket ? { basket } : {}),
    ...(cart ? { cart: { items: cart.items, total } } : {}),
    ...(state.customProblem ? { customProblem: state.customProblem } : {}),
    ...(summary.change || summary.short || summary.perPerson || problem.free ? { summary } : {}),
  };
}

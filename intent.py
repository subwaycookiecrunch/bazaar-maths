"""A local Qwen3 model parses casual Hindi, Hinglish, and English speech into grounded actions and replies."""
import json
import os
import re
import time
import urllib.request

PORT = int(os.getenv("BAZAAR_INTENT_PORT", "8083"))
URL = f"http://127.0.0.1:{PORT}/completion"

MEANINGS = {
    "unit": "A single item costs {0} rupees.",
    "collective": "All the items together cost {0} rupees.",
    "count": "The speaker is working with {0} items and has not stated their price.",
    "recount": "Correct the earlier item quantity to {0}.",
    "reprice": "Correct the earlier working price to {0} rupees.",
    "add_each": "A fee or extra cost of {0} rupees is added separately to each item.",
    "add_total": "An additional charge, expense or fee of {0} rupees is added to the bill.",
    "take_each": "A saving or discount of {0} rupees is taken off each item individually.",
    "take_total": "A discount, refund or saving of {0} rupees is taken off the bill.",
    "take_unsure": "Subtract {0} rupees, but it is unclear whether from each item or the whole bill.",
    "basket_each": "There are {0} items costing {1} rupees EACH.",
    "basket_total": "There are {0} items costing {1} rupees ALTOGETHER.",
    "basket_unsure": "There are {0} items and a price of {1} rupees; it is unclear whether each or together.",
    "times": "The speaker explicitly multiplies {0} by {1}.",
    "over": "The speaker explicitly divides {0} by {1}.",
    "split": "The speaker decomposes a price into {0} and {1}.",
    "scope_each": "Clarifies that the previous amount applies separately to every item.",
    "scope_total": "Clarifies that the previous amount applies once to the whole group.",
}

SYSTEM_PROMPT = """You are a friendly, smart Indian maths & bazaar assistant understanding natural Hindi, Hinglish, and English conversation.
Output ONE compact single-line JSON object.
Rules:
1. NEVER compute totals or answers yourself in ops—only copy numbers the user spoke (or existing context values).
2. Ignore conversational filler ("haan yaar", "sun", "dekho", "matlab", "achha", "ek kaam kar", "pakad ke chal") and extract the speaker's real intent cleanly. Pronouns like "uske liye" / "iske liye" / "उसके लिए" refer to the bill—never output them as an item "name".
3. Kinds:
   - "steps": math steps, shopping items, adding/removing items, discounts, cash paid, sharing, rounding, corrections.
   - "problem": speaker creates a brand-new problem ("naya sawal...", "new question...").
   - "coach": greetings, thanks, status checks ("abhi kitna hua?"), asking for hints/explanations ("samjhao", "hint do", "kaise karoon?"). Reply warmly in the user's language (Hindi/Hinglish/English) using exact context numbers if summarizing.
   - "undo": user wants to undo/revert the last step ("undo", "pichhla hatao", "wapas pichhla karo", "galat ho gaya pichhla hatao").
   - "reset": ONLY if explicitly asking to clear/restart everything ("reset", "clear all", "shuru se", "naye se", "phir se"). NEVER reset when editing an item or number!
   - "unclear": completely unrelated non-math talk; reply warmly guiding them back.
4. For "steps" and "problem", ALWAYS include a short, friendly 1-sentence "reply" acknowledging what you understood (WITHOUT inventing uncomputed totals—the app appends exact computed numbers!).
   - When ui=hi (or speaker used Hindi/Hinglish), write "reply" in warm, natural Devanagari Hindi (e.g. "समोसा और चाय जोड़ दिए हैं।", "चाय हटा दी है।") so text-to-speech sounds completely human.
   - When ui=en and speaker used English, write "reply" in warm, natural English.
5. Ops:
   - {"op":"item","name":"samosa","a":4,"b":15,"scope":"each"|"total"|"unsure"}
   - {"op":"add_count","name":"samosa","a":2} -> add/remove count on an existing cart item (negative? no, use op="remove_item" or "recount")
   - {"op":"remove_item","name":"chai"} -> remove an existing item from cart
   - {"op":"round","a":100} -> assume/round each item price to a
   - {"op":"add","a":15,"scope":"each"|"total"} / {"op":"sub","a":2,"scope":"each"|"total"|"unsure"}
   - {"op":"pct_off","a":10} / {"op":"pct_add","a":18}
   - {"op":"mul","a":45,"b":6} / {"op":"div","a":450,"b":6} / {"op":"halve"} / {"op":"double"}
   - {"op":"split","a":90,"b":8} / {"op":"pay","a":500} / {"op":"share","a":4}
   - {"op":"scope","scope":"each"|"total"} / {"op":"set_total","a":300} / {"op":"answer","a":294} / {"op":"group","a":2,"b":196}
   - {"op":"recount","name":"samosa","a":5} / {"op":"reprice","name":"chai","a":12} / {"op":"correct","a":6,"b":7}
6. Examples:
   User: "haan yaar maine 4 samosa 15 wale le liye aur 2 chai 10 ki, 100 pakda diye" (ui=hi) -> {"kind":"steps","ops":[{"op":"item","name":"samosa","a":4,"b":15,"scope":"each"},{"op":"item","name":"chai","a":2,"b":10,"scope":"each"},{"op":"pay","a":100}],"reply":"4 समोसा और 2 चाय जोड़ दिए हैं, और ₹100 के हिसाब से बाकी निकाल दिया।"}
   User: "ek kaam kar 2 samosa aur jod de" (cart=[samosa(4x15)], ui=hi) -> {"kind":"steps","ops":[{"op":"add_count","name":"samosa","a":2}],"reply":"2 और समोसा जोड़ दिए हैं!"}
   User: "ek kaam kar 2 samosa aur jod de aur 10% discount deke 4 logo me baant de" (cart=[samosa(4x15),chai(2x10)], ui=hi) -> {"kind":"steps","ops":[{"op":"add_count","name":"samosa","a":2},{"op":"pct_off","a":10},{"op":"share","a":4}],"reply":"2 समोसा जोड़कर 10% छूट घटाई और 4 लोगों में बाँट दिया।"}
   Note: "एक काम कर" ("ek kaam kar") is filler—NEVER turn "एक" there into count 1! Always emit ALL requested ops in multi-step commands.
   User: "chai hata de abhi" (cart=[samosa(4x15),chai(2x10)], ui=hi) -> {"kind":"steps","ops":[{"op":"remove_item","name":"chai"}],"reply":"चाय हटा दी है।"}
   User: "samosa 4 nahi 5 the" (cart=[samosa(4x15)], ui=hi) -> {"kind":"steps","ops":[{"op":"recount","name":"samosa","a":5}],"reply":"ठीक है, समोसा 5 कर दिए हैं।"}
   User: "maan le maine har copy 100 pakad li aur phir 2-2 rupaye kam kar diye" (ui=hi) -> {"kind":"steps","ops":[{"op":"round","a":100},{"op":"sub","a":2,"scope":"each"}],"reply":"बढ़िया! हर कॉपी सौ की मानकर दो रुपये घटा दिए।"}
   User: "phir maine usmein 50 rupay ka discount leke 40 rupay aur add kiye" (current_total=740, ui=hi) -> {"kind":"steps","ops":[{"op":"sub","a":50,"scope":"total"},{"op":"add","a":40,"scope":"total"}],"reply":"50 रुपये की छूट घटाकर 40 रुपये जोड़ दिए हैं।"}
   User: "har copy 100 rupay ki thi aur aisi maine 3 copy kharidi" (ui=hi) -> {"kind":"steps","ops":[{"op":"item","name":"copy","a":3,"b":100,"scope":"each"}],"reply":"हर कॉपी सौ रुपये के हिसाब से तीन कॉपी जोड़ दी हैं।"}
   User: "maine ek copy 100 rupay ki kharidi aur aisi maine paanch copy kharidi" (ui=hi) -> {"kind":"steps","ops":[{"op":"item","name":"copy","a":5,"b":100,"scope":"each"}],"reply":"हर कॉपी सौ रुपये के हिसाब से पांच कॉपी जोड़ दी हैं।"}
   User: "ab iska aadha kar do" (ui=hi) -> {"kind":"steps","ops":[{"op":"halve"}],"reply":"इसका आधा कर दिया है।"}
   Rule note: When item count + unit price are both given ("har copy 100... 3 copy" or "ek copy 100 ki aur aisi 5 copy"), use ONE "item" op with "scope":"each" (do NOT emit "round", NEVER use "scope":"total" for unit pricing, and NEVER copy unit_price from Context unless the user spoke it).
   User: "abhi tak kitna bill bana aur kaise?" (cart=[samosa(4x15),chai(2x10)], current_total=80, ui=hi) -> {"kind":"coach","reply":"अभी तक 4 समोसा और 2 चाय मिलाकर कुल ₹80 बने हैं।"}
   User: "hello bhai kya haal hai" (ui=hi) -> {"kind":"coach","reply":"नमस्ते! मैं बिल्कुल ठीक हूँ। बताओ आज कौन-सा हिसाब या खरीदारी का बिल लगाना है?"}"""

GRAMMAR = r"""
root ::= steps | simple
steps ::= "{\"kind\":" sp ("\"steps\"" | "\"problem\"") ",\"ops\":[" (op ("," sp op)*)? "]" (",\"reply\":" sp str)? "}"
simple ::= "{\"kind\":" sp ("\"coach\"" | "\"undo\"" | "\"reset\"" | "\"unclear\"") ",\"reply\":" sp str "}"
op ::= "{\"op\":" sp opname (",\"name\":" sp str)? (",\"a\":" sp num)? (",\"b\":" sp num)? (",\"scope\":" sp scope)? "}"
opname ::= "\"item\"" | "\"add_count\"" | "\"remove_item\"" | "\"round\"" | "\"add\"" | "\"sub\"" | "\"mul\"" | "\"div\"" | "\"halve\"" | "\"double\"" | "\"pct_off\"" | "\"pct_add\"" | "\"split\"" | "\"pay\"" | "\"share\"" | "\"scope\"" | "\"recount\"" | "\"reprice\"" | "\"correct\"" | "\"answer\"" | "\"set_total\"" | "\"group\""
scope ::= "\"each\"" | "\"total\"" | "\"unsure\""
num ::= [0-9]{1,6} ("." [0-9]{1,2})?
str ::= "\"" [^"\\\n\r]{0,220} "\""
sp ::= [ ]?
"""

MAX_NUMBER = 999999
VALID_ROLES = {"money", "count", "unknown", "other"}

RESET_WORDS = re.compile(
    r"\b(?:reset|restart|clear\s*all|start\s*over|shuru\s*se|naye\s*se|phir\s*se|fir\s*se)\b|फिर\s*से|नए\s*से|शुरू\s*से",
    re.IGNORECASE,
)
EACH_CUE = re.compile(
    r"\b(?:each|every|per|apiece|har|harek|prati|pratyek)\b|हर|हरेक|प्रत्येक|प्रति",
    re.IGNORECASE,
)
TOTAL_CUE = re.compile(
    r"\b(?:total|altogether|combined|all\s+together|kul|milakar|milake|sabka|saari|sari|sab)\b|कुल|मिलाकर|मिलाके|सबका|सारी|सभी",
    re.IGNORECASE,
)

HINDI_NUM_WORDS = {
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "पाच": 5, "पाचं": 5, "पांचों": 5, "पाचों": 5,
    "छह": 6, "छ": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    "ग्यारह": 11, "ग्यारा": 11, "बारह": 12, "बारा": 12, "तेरह": 13, "तेरा": 13,
    "चौदह": 14, "चौदा": 14, "पंद्रह": 15, "पंद्रा": 15, "पन्द्रह": 15, "पन्द्रा": 15, "पद्रह": 15,
    "सोलह": 16, "सोला": 16, "सत्रह": 17, "सतरा": 17, "अठारह": 18, "अठारा": 18,
    "बीस": 20, "बिस": 20, "पच्चीस": 25, "तीस": 30, "चालीस": 40, "पचास": 50,
    "साठ": 60, "सत्तर": 70, "अस्सी": 80, "नब्बे": 90, "सौ": 100, "सो": 100, "हजार": 1000,
    "ek": 1, "do": 2, "teen": 3, "chaar": 4, "char": 4, "paanch": 5, "panch": 5, "paach": 5,
    "chhe": 6, "saat": 7, "aath": 8, "nau": 9, "das": 10, "pandra": 15, "bees": 20,
    "pachaas": 50, "pachas": 50, "sau": 100, "half": 2, "aadha": 2, "double": 2,
}
FUSED_NUM_SUFFIX = re.compile(
    r"^([\u0900-\u097F]+?)(?:की|का|के|वाला|वाली|वाले|दिए|दिये|धिये|दिया|धिया|लिए|लिया|रुपये|रुपए|रुपया|रुपय|में|से)$"
)
PRINTED_PRICE_CUE = re.compile(
    r"\b(?:same\s+price|same\s+rate|wahi\s+daam|printed|tagged)\b|वही\s*दाम|उसी\s*भाव|छप[ाे]",
    re.IGNORECASE,
)
PRONOUN_ITEMS = {
    "उसके", "उसका", "उसकी", "उसको", "उससे", "उसने", "उसे", "उनके", "उनका", "उनकी", "उनको",
    "इसके", "इसका", "इसकी", "इसको", "इससे", "इसने", "इसे", "इनके", "इनका", "इनकी",
    "uske", "uska", "uski", "usko", "iske", "iska", "iski", "isko", "it", "that", "this", "them", "bill", "total",
}


def _is_number(value):
    return type(value) in (int, float) and 0 <= value <= MAX_NUMBER


def _clean_num(value):
    if type(value) not in (int, float):
        return None
    val = round(float(value), 2)
    if val < 0 or val > MAX_NUMBER:
        return None
    return int(val) if val.is_integer() else val


def read_input(body):
    if not isinstance(body, dict):
        raise ValueError("bad turn")
    utterance = body.get("utterance")
    values = body.get("values")
    context = body.get("context")
    if not isinstance(utterance, str) or not 1 <= len(utterance.strip()) <= 1400:
        raise ValueError("bad transcript")
    if not isinstance(values, list) or len(values) > 32 or any(not _is_number(n) for n in values):
        raise ValueError("bad operands")
    if not isinstance(context, dict):
        raise ValueError("bad context")
    allowed_ctx = {"items", "price", "base", "pending", "total", "mode", "ui_lang", "title", "cart", "history", "dialogue"}
    if any(key not in allowed_ctx for key in context):
        raise ValueError("bad context")
    for key in ("items", "price", "base", "pending", "total", "mode", "ui_lang", "title"):
        if key in context and context[key] is not None:
            v = context[key]
            if not isinstance(v, (str, int, float)) or len(str(v)) > 120:
                raise ValueError("bad context")
    cart = context.get("cart")
    if cart is not None:
        if not isinstance(cart, list) or len(cart) > 20:
            raise ValueError("bad context")
        for item in cart:
            if not isinstance(item, dict) or len(str(item.get("name", ""))) > 48:
                raise ValueError("bad context")
    for list_key in ("history", "dialogue"):
        entries = context.get(list_key)
        if entries is not None:
            if not isinstance(entries, list) or len(entries) > 12 or any(
                not isinstance(h, str) or len(h) > 180 for h in entries
            ):
                raise ValueError("bad context")
    roles = body.get("roles", ["unknown"] * len(values))
    if not isinstance(roles, list) or len(roles) != len(values) or any(role not in VALID_ROLES for role in roles):
        raise ValueError("bad roles")
    return utterance, values, context, roles


def candidates(values, context, roles):
    """Legacy helper retained for compatibility."""
    result = []

    def offer(op, *args):
        result.append(([op, *args], MEANINGS[op].format(*args)))

    if context.get("pending") in {"scope", "basketScope", "roundEach"}:
        offer("scope_each")
        offer("scope_total")
    counted = {v for v, role in zip(values, roles) if role in ("count", "unknown")}
    prices = {v for v, role in zip(values, roles) if role in ("money", "unknown")}
    numbers = list(dict.fromkeys(values))
    if len(values) > 5 or not numbers:
        return result
    for n in numbers:
        if n == 0:
            continue
        if n in counted:
            offer("count", n)
            if context.get("base") == "basket":
                offer("recount", n)
        if n in prices:
            offer("unit", n)
            offer("collective", n)
            if context.get("base") == "basket":
                offer("reprice", n)
            if context.get("base"):
                for op in ("add_total", "add_each", "take_total", "take_each", "take_unsure"):
                    offer(op, n)
    if len(values) == 2 and all(values):
        left, right = values
        orderings = [(left, right)] if left == right else [(left, right), (right, left)]
        for count, amount in orderings:
            if count in counted and amount in prices and count > 1:
                for op in ("basket_each", "basket_total", "basket_unsure"):
                    offer(op, count, amount)
        if "other" not in roles:
            offer("times", left, right)
            offer("over", left, right)
            offer("split", left, right)
    return result


def _allowed_numbers(utterance, values, context):
    spoken = {_clean_num(v) for v in values if _clean_num(v) is not None}
    for match in re.findall(r"(?<!\d)\d+(?:\.\d{1,2})?(?!\d)", utterance):
        num = _clean_num(float(match))
        if num is not None:
            spoken.add(num)
    for token in re.findall(r"[\w\u0900-\u097F]+", utterance.casefold()):
        if token in HINDI_NUM_WORDS:
            spoken.add(HINDI_NUM_WORDS[token])
        elif token not in ("नौका", "चारदीवारी"):
            m = FUSED_NUM_SUFFIX.match(token)
            if m and m.group(1) in HINDI_NUM_WORDS:
                spoken.add(HINDI_NUM_WORDS[m.group(1)])
    low = utterance.casefold()
    if re.search(r"\b(?:half|aadha|adha)\b|आधा|आधे|आधी", low):
        spoken.update({2, 50})
    if re.search(r"\b(?:double|twice|dugna|doguna)\b|दुगना|दोगुना", low):
        spoken.add(2)
    if re.search(r"\b(?:quarter|chauthai)\b|चौथाई", low):
        spoken.update({4, 25})
    ctx = set()
    for key in ("items", "price", "total"):
        num = _clean_num(context.get(key))
        if num is not None:
            ctx.add(num)
    for item in context.get("cart") or []:
        for key in ("count", "price"):
            num = _clean_num(item.get(key))
            if num is not None:
                ctx.add(num)
    return spoken, ctx


def _sanitize_ops(ops, spoken, ctx, context=None, utterance=""):
    if not isinstance(ops, list):
        return []
    clean = []
    cart = (context or {}).get("cart") or []
    cart_names = [str(it.get("name", "")).strip().lower() for it in cart]
    cart_prices = {_clean_num(it.get("price")) for it in cart if _clean_num(it.get("price")) is not None}
    same_price = bool(utterance and PRINTED_PRICE_CUE.search(utterance))
    for raw in ops[:10]:
        if not isinstance(raw, dict):
            continue
        op = raw.get("op")
        a = _clean_num(raw.get("a"))
        b = _clean_num(raw.get("b"))
        scope = raw.get("scope") if raw.get("scope") in ("each", "total", "unsure") else None
        name = str(raw.get("name", "")).strip()[:40]

        if op == "scope" and scope in ("each", "total"):
            clean.append({"op": "scope", "scope": scope})
        elif op in ("halve", "double"):
            clean.append({"op": op})
        elif op == "remove_item" and name:
            if not cart_names or any(name.lower() in cn or cn in name.lower() for cn in cart_names):
                clean.append({"op": "remove_item", "name": name})
        elif op == "add_count":
            count = a if (a is not None and a > 0 and (a in spoken or a == 1)) else 1
            if name or cart_names:
                clean.append({"op": "add_count", "name": name, "a": count})
        elif op == "item":
            if name.casefold() in PRONOUN_ITEMS:
                continue
            price_allowed = b is not None and b > 0 and (b in spoken or b in cart_prices or (same_price and b in ctx))
            if not price_allowed:
                continue
            count = a if (a is not None and a > 0 and (a in spoken or a in ctx or a == 1)) else 1
            clean.append({"op": "item", "name": name or "item", "a": count, "b": b, "scope": scope or "each"})
        elif op in ("round", "add", "sub", "pct_off", "pct_add", "pay", "share", "set_total", "answer"):
            if a is None or a <= 0 or a not in spoken:
                continue
            entry = {"op": op, "a": a}
            if op in ("add", "sub"):
                default_scope = "unsure" if op == "sub" and (context or {}).get("base") in ("round", "basket") else "total"
                entry["scope"] = scope or default_scope
            clean.append(entry)
        elif op in ("mul", "div", "split", "group"):
            if a is None or b is None or a <= 0 or b <= 0:
                continue
            if not ((a in spoken or a in ctx) and (b in spoken or b in ctx) and (a in spoken or b in spoken)):
                continue
            if op == "div" and b == 0:
                continue
            clean.append({"op": op, "a": a, "b": b})
        elif op in ("recount", "reprice"):
            if a is None or a <= 0 or a not in spoken:
                continue
            entry = {"op": op, "a": a}
            if name:
                entry["name"] = name
            clean.append(entry)
        elif op == "correct":
            if a is None or a <= 0 or a not in spoken or a == b:
                continue
            entry = {"op": "correct", "a": a}
            if b is not None and b > 0 and (b in spoken or b in ctx):
                entry["b"] = b
            clean.append(entry)

    # Drop duplicate round(X) when item(..., b=X) already covers the item pricing.
    item_prices = {entry["b"] for entry in clean if entry["op"] == "item"}
    if item_prices:
        clean = [entry for entry in clean if not (entry["op"] == "round" and entry["a"] in item_prices)]

    # Respect unambiguous per-unit phrasing ("हर ...", "each") for single-item turns.
    if utterance and EACH_CUE.search(utterance) and not TOTAL_CUE.search(utterance):
        items = [entry for entry in clean if entry["op"] == "item"]
        if len(items) == 1 and items[0].get("scope") in ("total", "unsure"):
            items[0]["scope"] = "each"
    return clean


def _to_legacy_steps(kind, ops):
    if kind != "steps" or len(ops) != 1:
        return []
    entry = ops[0]
    op = entry["op"]
    if op == "round":
        return [["unit", entry["a"]]]
    if op == "scope":
        return [["scope_each" if entry["scope"] == "each" else "scope_total"]]
    if op == "add":
        return [[f"add_{entry.get('scope', 'total')}", entry["a"]]]
    if op == "sub":
        scope = entry.get("scope", "unsure")
        tag = scope if scope in ("each", "total") else "unsure"
        return [[f"take_{tag}", entry["a"]]]
    if op == "mul":
        return [["times", entry["a"], entry["b"]]]
    if op == "div":
        return [["over", entry["a"], entry["b"]]]
    if op == "split":
        return [["split", entry["a"], entry["b"]]]
    if op == "recount" and not entry.get("name"):
        return [["recount", entry["a"]]]
    if op == "reprice" and not entry.get("name"):
        return [["reprice", entry["a"]]]
    return []


def _format_context(context):
    parts = [f"mode={context.get('mode', 'lesson')}", f"ui={context.get('ui_lang', 'hi')}"]
    if context.get("title"):
        parts.append(f"title={context['title']}")
    if context.get("items") is not None:
        parts.append(f"items={context['items']}")
    if context.get("price") is not None:
        parts.append(f"unit_price={context['price']}")
    if context.get("total") is not None:
        parts.append(f"current_total={context['total']}")
    if context.get("base"):
        parts.append(f"base={context['base']}")
    if context.get("pending"):
        parts.append(f"pending={context['pending']}")
    cart = context.get("cart") or []
    if cart:
        summary = ", ".join(f"{c.get('name', 'item')}({c.get('count')}x{c.get('price')}/{c.get('scope', 'each')})" for c in cart)
        parts.append(f"cart=[{summary}]")
    history = context.get("history") or []
    if history:
        parts.append("steps=" + " | ".join(history[-4:]))
    dialogue = context.get("dialogue") or []
    if dialogue:
        parts.append("chat=" + " | ".join(dialogue[-4:]))
    return ", ".join(parts)


def _complete(question, deadline):
    prompt = (
        f"<|im_start|>system\n{SYSTEM_PROMPT}<|im_end|>\n"
        f"<|im_start|>user\n{question}<|im_end|>\n"
        "<|im_start|>assistant\n"
    )
    payload = {
        "prompt": prompt,
        "grammar": GRAMMAR,
        "temperature": 0,
        "n_predict": 320,
        "cache_prompt": True,
    }
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("meaning deadline")
    request = urllib.request.Request(
        URL, json.dumps(payload).encode(), headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=remaining) as response:
        result = json.load(response)
    content = result.get("content", "").strip()
    if not content or result.get("stop_type") == "limit":
        return None
    try:
        return json.loads(content)
    except ValueError:
        return None


def warm_up():
    """Pre-populate llama-server's KV cache with SYSTEM_PROMPT."""
    prompt = (
        f"<|im_start|>system\n{SYSTEM_PROMPT}<|im_end|>\n"
        "<|im_start|>user\nContext: mode=lesson\nSpeech: «hi»<|im_end|>\n"
        "<|im_start|>assistant\n"
    )
    payload = {"prompt": prompt, "grammar": GRAMMAR, "temperature": 0, "n_predict": 1, "cache_prompt": True}
    request = urllib.request.Request(URL, json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=20):
        pass


def interpret_turn(utterance, values, context, roles=None):
    """Parse casual spoken maths into grounded declarative actions plus conversational reply."""
    message = utterance.replace("<", "‹").replace(">", "›").strip()
    ctx_line = _format_context(context)
    spoken_list = [v for v in values]
    question = f"Context: {ctx_line}\nSpoken numbers: {spoken_list}\nSpeech: «{message}»"
    deadline = time.monotonic() + 28
    parsed = _complete(question, deadline)
    if not isinstance(parsed, dict):
        return {"kind": "unclear", "actions": [], "steps": [], "reply": ""}

    kind = parsed.get("kind", "unclear")
    reply = str(parsed.get("reply", "")).strip()[:220]
    if kind == "reset" and not RESET_WORDS.search(utterance):
        kind = "unclear"
    if kind in ("coach", "undo", "reset", "unclear"):
        return {"kind": kind, "actions": [], "steps": [], "reply": reply}

    spoken, ctx_nums = _allowed_numbers(utterance, values, context)
    raw_ops = parsed.get("ops") or []
    actions = _sanitize_ops(raw_ops, spoken, ctx_nums, context, utterance=utterance)
    if not actions:
        # Never promote rejected math responses into bogus coach replies with hallucinated numbers.
        if raw_ops:
            return {"kind": "unclear", "actions": [], "steps": [], "reply": ""}
        fallback_kind = "coach" if reply else "unclear"
        return {"kind": fallback_kind, "actions": [], "steps": [], "reply": reply}

    # Drop any model reply that mentions ungrounded digits (e.g. leaked context prices like 98).
    allowed_in_reply = set(spoken)
    for act in actions:
        for k in ("a", "b"):
            if act.get(k) is not None:
                allowed_in_reply.add(act[k])
    if reply:
        for num_str in re.findall(r"\b\d+(?:\.\d{1,2})?\b", reply):
            num_val = _clean_num(float(num_str))
            if num_val is not None and num_val not in allowed_in_reply:
                reply = ""
                break

    return {
        "kind": kind if kind in ("steps", "problem") else "steps",
        "actions": actions,
        "steps": _to_legacy_steps("steps", actions),
        "reply": reply,
    }


def interpret(utterance, values, context, roles=None):
    """Legacy wrapper returning only single-step tuples."""
    return interpret_turn(utterance, values, context, roles)["steps"]

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTurn, chooseBasketScope, initialState, PROBLEMS, working } from "../web/lesson.mjs";
import { quantities, tokenize } from "../web/numbers.mjs";

const notebooks = PROBLEMS[0];
const pencils = PROBLEMS[1];
const play = (lines, problem = notebooks) =>
  lines.reduce((state, line) => applyTurn(state, problem, line), initialState());
const drawn = (state, problem = notebooks) => working(state, problem);
const rounded = "Maine har copy sau ki maan li";
const deducted = "Phir do rupaye ghataaye";

test("an unallocated deduction appears once and scope replaces the same row", () => {
  const recognized = play([rounded, "फिर 2 रुप्य घटाएं.", "हर कॉपी के"]);
  assert.equal(drawn(recognized).rows.at(-1).equation, "₹300 − ₹6 = ₹294");
  const before = play([rounded, deducted]);
  assert.equal(before.prompt.text, "दो रुपये कुल मिलाकर, या हर कॉपी के?");
  assert.equal(drawn(before).rows.at(-1).equation, "₹300 − ₹2 = ₹298");
  assert.deepEqual(drawn(before).unallocated, { subtotal: 300, amount: 2, pending: true });
  assert.deepEqual(drawn(before).perItem.map(item => item.length), [1, 1, 1]);

  const after = applyTurn(before, notebooks, "Har copy ke");
  assert.equal(drawn(after).rows.length, 2);
  assert.equal(drawn(after).rows.at(-1).equation, "₹300 − ₹6 = ₹294");
  assert.equal(drawn(after).rows.at(-1).revision, "Har copy ke");
  assert.equal(drawn(after).unallocated, null);
  assert.deepEqual(drawn(after).perItem.map(item => item.at(-1).label), ["−₹2", "−₹2", "−₹2"]);
  assert.equal(drawn(before).rows.at(-1).equation, "₹300 − ₹2 = ₹298");
});

test("confirm total keeps the child's value and invites comparison", () => {
  for (const confirmation of ["kul milaakar", "दो रुपिये कुल मिला कर घटाए"]) {
    const state = play([rounded, deducted, confirmation]);
    assert.equal(state.prompt.code, "compare");
    assert.equal(drawn(state).rows.at(-1).equation, "₹300 − ₹2 = ₹298");
    assert.equal(drawn(state).rows.length, 2);
  }
});

test("rounding and allocation work in one mixed-language utterance", () => {
  const state = play(["हर copy १०० की मान ली, फिर minus two per copy"]);
  assert.equal(drawn(state).rows.at(-1).equation, "₹300 − ₹6 = ₹294");
});

test("groups two and one with grounded amounts and attached speech", () => {
  for (const lines of [
    ["दो कॉपियों के १९६, फिर एक और के ९८"],
    ["Do copies ke 196", "phir ek aur ke 98"],
    ["Two copies for one hundred ninety-six and one more for ninety-eight"],
  ]) {
    const board = drawn(play(lines));
    assert.deepEqual(board.groups.map(group => [group.start, group.count, group.amount]), [[0, 2, 196], [2, 1, 98]]);
    assert.equal(board.rows[0].equation, "₹196 + ₹98 = ₹294");
    assert.ok(board.groups.every(group => group.quote));
  }
});

test("waits for a missing split part and derives both columns", () => {
  const before = play(["नब्बे अलग किए"]);
  assert.equal(before.prompt.code, "splitNext");
  const after = applyTurn(before, notebooks, "और आठ");
  assert.equal(drawn(after).rows.at(-1).equation, "₹270 + ₹24 = ₹294");
  assert.deepEqual(drawn(after).perItem.map(item => item.map(chip => chip.label)), Array(3).fill(["₹90", "₹8"]));
});

test("answer-only and unclear speech do not create workings", () => {
  for (const line of ["294", "दो सौ चौरानवे", "two hundred and ninety-four", "उत्तर २९४"]) {
    assert.equal(play([line]).prompt.text, "कैसे निकाला?");
    assert.equal(drawn(play([line])).rows.length, 0);
  }
  assert.equal(drawn(play(["maybe I will try something"])).rows.length, 0);
  assert.equal(play([""]).prompt.code, "repeat");
});

test("spoken number correction replaces an amount and preserves scope", () => {
  const state = play([rounded, "हर कॉपी से सात रुपये घटाए", "chhe kaha tha, saat nahi"]);
  assert.equal(state.adjustments[0].amount, 6);
  assert.equal(state.adjustments[0].scope, "each");
  assert.equal(drawn(state).rows.at(-1).equation, "₹300 − ₹18 = ₹282");
  assert.equal(drawn(state).rows.length, 2);
  assert.equal(state.prompt.code, "compare");
  const recognized = play([rounded, "फिर मैंने साथ रुपिय घटाए.", "मैंने 6 रुप्य कहा था, 7 रुप्य नहीं."]);
  assert.equal(drawn(recognized).rows.at(-1).equation, "₹300 − ₹6 = ₹294");
  assert.equal(drawn(recognized).rows.length, 2);
});

test("four pencils and an arbitrary problem use the active counts and prices", () => {
  const pencilState = play(["हर पेंसिल पचास की मान ली", "हर पेंसिल से एक रुपया घटाया"], pencils);
  assert.equal(drawn(pencilState, pencils).rows.at(-1).equation, "₹200 − ₹4 = ₹196");
  assert.equal(drawn(pencilState, pencils).perItem.length, 4);
  const problem = { ...notebooks, count: 5, price: 27 };
  const state = play(["हर कॉपी 30 की मान ली", "subtract तीन from each copy"], problem);
  assert.equal(drawn(state, problem).rows.at(-1).equation, "₹150 − ₹15 = ₹135");
});

test("no state survives resetting or enters the paper challenge", () => {
  const state = play([rounded, deducted]);
  assert.notDeepEqual(initialState(), state);
  assert.equal(drawn(initialState()).rows.length, 0);
  const start = initialState();
  assert.equal(applyTurn(start, PROBLEMS[2], "388"), start);
  assert.equal(drawn(start, PROBLEMS[2]).rows.length, 0);
});

test("direct multiplication and addition wait for all spoken operands", () => {
  assert.equal(drawn(play(["98 को तीन से गुणा किया"])).rows[0].equation, "3 × ₹98 = ₹294");
  assert.equal(drawn(play(["ninety-eight plus ९८ plus 98"])).rows[0].equation, "₹98 + ₹98 + ₹98 = ₹294");
  assert.equal(drawn(play(["98 को गुणा किया"])).rows.length, 0);
});

test("reads Hindi, Roman Hindi, English and digits in the same turn", () => {
  assert.deepEqual(quantities(tokenize("५, ninety-eight; do sau chauranve; ١٩٦")).map(n => n.amount),
    [5, 98, 294, 196]);
  assert.equal(drawn(play(["मैंने हर कॉपी सौकी मान ली"])).rows[0].equation, "₹100 + ₹100 + ₹100 = ₹300");
  assert.equal(drawn(play(["हर पेंसिल पचासकी मान ली"], pencils), pencils).rows[0].equation, "₹50 + ₹50 + ₹50 + ₹50 = ₹200");
});

test("uses the spoken ₹20 working price with common rupee abbreviations", () => {
  for (const line of [
    "maine har copy 20 rs ki maan li",
    "मैंने हर कॉपी 20 Rs. की मान ली।",
    "मैंने हर कॉपी बीस आर. एस. की मान ली।",
    "मैंने हर कौपी 20 रुपई की मान ली।",
  ]) {
    const board = drawn(play([line]));
    assert.equal(board.rows[0].equation, "₹20 + ₹20 + ₹20 = ₹60");
    assert.deepEqual(board.perItem.map(chips => chips[0].label), ["₹20", "₹20", "₹20"]);
  }
});

test("adds to the current subtotal using the learner's own wording", () => {
  for (const phrase of [
    "fir maine isme 3 rupaye badhaye",
    "फिर मैंने इसमें तीन रुपये बढ़ाए",
    "फिर मैंने इसमें तीन रुपे बढ़ाए इसमें तीन रुपे बढ़ाएं",
    "add three rupees to this",
    "plus 3",
    "और तीन रुपये",
  ]) {
    const after = play([rounded, deducted, "Har copy ke", phrase]);
    assert.equal(drawn(after).rows.at(-2).equation, "₹300 − ₹6 = ₹294");
    assert.equal(drawn(after).rows.at(-1).equation, "₹294 + ₹3 = ₹297");
    assert.equal(after.prompt, null);
  }
});

test("adjustments continue over group totals and revisions recompute later rows", () => {
  const afterGroup = play(["दो कॉपियों के १९६, फिर एक और के ९८", "इसमें ३ जोड़ दिए"]);
  assert.equal(drawn(afterGroup).rows.at(-1).equation, "₹294 + ₹3 = ₹297");
  const afterPrompt = play([rounded, deducted, "इसमें तीन रुपये बढ़ाए"]);
  assert.equal(drawn(afterPrompt).rows.at(-1).equation, "₹298 + ₹3 = ₹301");
  assert.equal(drawn(applyTurn(afterPrompt, notebooks, "हर कॉपी के")).rows.at(-1).equation, "₹294 + ₹3 = ₹297");
  assert.equal(drawn(play([rounded, "हर कॉपी में 3 रुपये बढ़ाए"])).rows.at(-1).equation, "₹300 + ₹9 = ₹309");
  assert.equal(drawn(play([rounded, "3 रुपये बढ़ाए", "चार कहा था, तीन नहीं"])).rows.at(-1).equation, "₹300 + ₹4 = ₹304");
});

test("asks which amount to change when there is no prior total", () => {
  const asked = play(["fir maine isme 3 rupaye badhaye"]);
  assert.equal(drawn(asked).rows.length, 0);
  assert.equal(asked.prompt.code, "adjustmentBase");
  assert.equal(drawn(applyTurn(asked, notebooks, "300")).rows[0].equation, "₹300 + ₹3 = ₹303");
});

test("a correction of the displayed total does not replace the deduction", () => {
  const state = play([rounded, deducted, "I meant 294, not 298."]);
  assert.equal(drawn(state).rows.at(-1).equation, "₹300 − ₹2 = ₹298");
  assert.equal(state.prompt.text, "कौन-सा कदम बदलना है?");
});

test("keeps going through informal turns without guessing a method from a count", () => {
  const phrase = "मैंने हर कॉपी 35 की रख ली, फिर हर कॉपी में सिर्थ 2 रूपए घटाए और पूरे में 3 रूपए जोर दिये.";
  assert.deepEqual(drawn(play([phrase])).rows.map(row => row.equation), [
    "₹35 + ₹35 + ₹35 = ₹105", "₹105 − ₹6 = ₹99", "₹99 + ₹3 = ₹102",
  ]);
  assert.equal(drawn(play(["There are three notebooks, and I am still thinking about it."])).rows.length, 0);
});

test("applies a transcribed conversational deduction once despite an echoed segment", () => {
  const phrase = "अगर तीनों कौपियों को सो सो का सोचें, तु तीन सो हुए, अब हर एक में से दो रुपए निकाल दो.\n अब हर एक में से दो रुपए निकाल दो.";
  assert.deepEqual(drawn(play([phrase])).rows.map(row => row.equation), [
    "₹100 + ₹100 + ₹100 = ₹300", "₹300 − ₹6 = ₹294",
  ]);
});

test("a spoken basket offers distinct totals when price scope is unclear", () => {
  for (const phrase of ["maine 5 copy 500 ki maan li", "मैंने पांच कपी पांच सौ की मान ली।"]) {
    const state = play([phrase]);
    const board = drawn(state);
    assert.equal(board.basket.count, 5);
    assert.equal(board.basket.amount, 500);
    assert.equal(board.basket.pending, true);
    assert.equal(board.rows.length, 0);
    assert.deepEqual(
      Object.fromEntries(board.basket.choices.map(({ scope, total }) => [scope, total])),
      { each: 2500, total: 500 },
    );
    const each = drawn(applyTurn(state, notebooks, "हर कौपी की बात कर रहा हूँ"));
    const total = drawn(applyTurn(state, notebooks, "सबका कुल दाम ये"));
    assert.equal(each.basket.scope, "each");
    assert.equal(total.basket.scope, "total");
    assert.match(each.rows.at(-1).equation, /= ₹2,500$/u);
    assert.match(total.rows.at(-1).equation, /= ₹500$/u);
    assert.equal(total.perItem.length, 5);
    assert.equal(drawn(chooseBasketScope(state, notebooks, "each")).rows.at(-1).equation, each.rows.at(-1).equation);
    assert.equal(drawn(chooseBasketScope(state, notebooks, "total")).rows.at(-1).equation, total.rows.at(-1).equation);
  }
});

test("price scope follows the stated unit or basket wording on the first turn", () => {
  const each = drawn(play(["मैंने पांच कोपियां पांच सो रुपय प्रती कोपी की मान ली."]));
  const total = drawn(play(["पांच कौपियों का कुल दाम पांच सो रुपिये मान लेते हैं."]));
  assert.equal(each.basket.scope, "each");
  assert.equal(total.basket.scope, "total");
  assert.match(each.rows.at(-1).equation, /= ₹2,500$/u);
  assert.match(total.rows.at(-1).equation, /= ₹500$/u);
  assert.equal(each.perItem.length, 5);
  assert.equal(total.perItem.length, 5);
});

test("fresh quantities carry into subsequent calculations and corrections", () => {
  const state = play([
    "पाँच कॉपियाँ लेता हूँ, हर कॉपी का दाम एक सौ बीस रुपये मान लेते हैं। फिर हर कॉपी से तीन रुपये घटा दो।",
    "नहीं, तीन नहीं, हर कॉपी से नौ रुपये कम करने हैं।",
    "अब कुल दाम में सत्रह रुपये और जोड़ दो।",
  ]);
  const board = drawn(state);
  assert.equal(board.basket.count, 5);
  assert.equal(board.perItem.length, 5);
  assert.deepEqual(board.rows.slice(-2).map(({ equation }) => equation), [
    "₹600 − ₹45 = ₹555",
    "₹555 + ₹17 = ₹572",
  ]);
});

test("keeps the spoken count while waiting for a price, then recalculates on a count correction", () => {
  const pending = play(["maine 5 copy li"]);
  assert.equal(drawn(pending).basket.count, 5);
  assert.equal(drawn(pending).basket.amount, null);
  assert.equal(drawn(pending).rows.length, 0);
  const before = applyTurn(pending, notebooks, "36 rupees each");
  const discounted = applyTurn(before, notebooks, "हर कॉपी से नौ रुपये घटा दो");
  const corrected = applyTurn(discounted, notebooks, "नहीं, पाँच नहीं छह कॉपी");
  assert.deepEqual(drawn(corrected).rows.map(({ equation }) => equation), [
    "6 × ₹36 = ₹216",
    "₹216 − ₹54 = ₹162",
  ]);
  assert.equal(drawn(discounted).rows.at(-1).equation, "₹180 − ₹45 = ₹135");
});

test("parses decimals, colloquial Hindi hundreds, and offline percentage discounts cleanly", () => {
  assert.deepEqual(quantities(tokenize("डेढ़ सौ रुपये और 12.50")).map(n => n.amount), [150, 12.5]);
  assert.deepEqual(quantities(tokenize("ढाई सौ रुपये")).map(n => n.amount), [250]);
  assert.deepEqual(quantities(tokenize("4 समोसा पंद्रा के और 2 चाय दसकी")).map(n => n.amount), [4, 15, 2, 10]);
  const studio = PROBLEMS[3];
  const base = applyTurn(initialState(), studio, "450 / 6");
  assert.equal(drawn(base, studio).rows[0].equation, "₹450 ÷ 6 = ₹75");
  const discounted = applyTurn(base, studio, "10% off");
  assert.equal(drawn(discounted, studio).rows[1].equation, "₹75 − 10% (₹7.50) = ₹67.50");
});

test("chains fixed rupee discount and Hindi-transliterated add cleanly across turns", () => {
  const after = [
    "मैंने चार कॉपियां खरी दी हर एक का दाम सो रुपय था",
    "फिर मैंने उसमें 15% का discount लिया.",
    "उसमें 400 रुपये और एड की हैं",
    "फिर मैंने उसमें 50 रुपय का discount लेके 40 रुपय और add किये.",
  ].reduce((s, phrase) => applyTurn(s, notebooks, phrase), initialState());
  assert.deepEqual(drawn(after).rows.map(r => r.equation), [
    "4 × ₹100 = ₹400",
    "₹400 − 15% (₹60) = ₹340",
    "₹340 + ₹400 = ₹740",
    "₹740 − ₹50 = ₹690",
    "₹690 + ₹40 = ₹730",
  ]);
});

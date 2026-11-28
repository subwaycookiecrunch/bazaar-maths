import test from "node:test";
import assert from "node:assert/strict";
import { interpretTurn } from "../web/interpret.mjs";
import { applyTurn, currentTotal, initialState, PROBLEMS, working } from "../web/lesson.mjs";
import { quantities, tokenize } from "../web/numbers.mjs";

const p = PROBLEMS[0];
const rows = state => working(state, p).rows.map(row => row.equation);

test("ambiguous spoken basket, explicit scope and a bare spoken answer skip model inference", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("unexpected request"); });
  const waiting = await interpretTurn(initialState(), p, "मैंने पाँच कॉपी पाँच सौ की मान ली");
  assert.deepEqual(working(waiting, p).basket.choices.map(c => c.total).sort((a,b) => a-b), [500, 2500]);
  const resolved = await interpretTurn(waiting, p, "हर कॉपी का");
  assert.deepEqual(rows(resolved), ["5 × ₹500 = ₹2,500"]);
  assert.equal((await interpretTurn(initialState(), p, "दो सौ चौरानवे")).prompt.code, "method");
  assert.equal(fetch.mock.callCount(), 0);
});

test("a semantic clause extends fast working and carries its actual spoken evidence", async t => {
  const fetch = t.mock.method(globalThis, "fetch", (_, opts) => {
    const input = JSON.parse(opts.body);
    assert.deepEqual(input.values, [17]);
    assert.deepEqual(input.roles, ["money"]);
    return Response.json({ steps: [["take_total", 17]] });
  });
  const state = await interpretTurn(initialState(), p, "हर कॉपी सौ की मान ली। फिर दुकानदार ने 17 रुपये की छूट दी।");
  assert.deepEqual(rows(state), ["₹100 + ₹100 + ₹100 = ₹300", "₹300 − ₹17 = ₹283"]);
  assert.equal(working(state, p).rows.at(-1).quote, "दुकानदार ने 17 रुपये की छूट दी");
  assert.equal(fetch.mock.callCount(), 1);
});

test("irrelevant times, invented model operands and unavailable inference preserve the existing maths", async t => {
  const state = applyTurn(initialState(), p, "हर कॉपी सौ की मान ली");
  const fetch = t.mock.method(globalThis, "fetch", () => Response.json({ steps: [["unit", 2000]] }));
  for (const text of ["घर नौ बजे खुलेगा", "दुकानदार ने 17 रुपये की छूट दी"]) {
    assert.deepEqual(rows(await interpretTurn(state, p, text)), rows(state));
  }
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(() => { throw Error("unavailable"); });
  assert.deepEqual(rows(await interpretTurn(state, p, "हर कॉपी पर 17 रुपये की छूट मिली")), rows(state));
});

test("compound number parsing keeps Indian and English prices separate from item counts", () => {
  for (const phrase of ["पाँच कॉपियाँ बारह सौ पच्चीस की", "five copies twelve hundred twenty-five each"]) {
    assert.deepEqual(quantities(tokenize(phrase)).map(n => n.amount), [5, 1225]);
  }
  assert.deepEqual(quantities(tokenize("दो हज़ार पाँच सौ छियानवे")).map(n => n.amount), [2596]);
});

test("an implicit follow-up can resolve the saved basket without repeating its numbers", async t => {
  const waiting = await interpretTurn(initialState(), p, "maine 5 copy 500 ki maan li");
  const request = t.mock.method(globalThis, "fetch", (_, opts) => {
    const payload = JSON.parse(opts.body);
    assert.deepEqual(payload.values, []);
    assert.equal(payload.context.pending, "basketScope");
    return Response.json({ steps: [["scope_total"]] });
  });
  const total = await interpretTurn(waiting, p, "मैं सारे पैकेट के बारे में बोल रहा था");
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(rows(total), ["5 कॉपियों का कुल = ₹500"]);
  const less = await interpretTurn(total, p, "पूरे बिल पर सात रुपये कम कर दिए");
  assert.equal(less.adjustments[0].scope, "total");
  assert.deepEqual(rows(less).slice(-1), ["₹500 − ₹7 = ₹493"]);
});


test("one in a scope reply cannot replace the remembered price", async t => {
  t.mock.method(globalThis, "fetch", () => Response.json({ steps: [] }));
  const waiting = await interpretTurn(initialState(), p, "maine 5 copy 500 ki maan li");
  for (const text of ["मेरा मतलब एक नग का भाव था", "एक कॉपी की कीमत"]) {
    assert.deepEqual(rows(await interpretTurn(waiting, p, text)), ["5 × ₹500 = ₹2,500"]);
  }
  const aside = await interpretTurn(waiting, p, "बस ऐसे ही एक बात कह रहा था");
  assert.equal(aside.strategy.amount, 500);
  assert.equal(aside.strategy.count, 5);
  assert.equal(aside.prompt.code, "basketScope");
});

test("Open Studio handles multi-item cart, percentage discount, change, sharing, and live cart revisions", async t => {
  const studio = PROBLEMS[3];
  assert.equal(studio.free, true);
  let call = 0;
  const responses = [
    {
      kind: "steps",
      actions: [
        { op: "item", name: "samosa", a: 4, b: 15, scope: "each" },
        { op: "item", name: "chai", a: 2, b: 10, scope: "each" },
        { op: "pay", a: 100 },
      ],
    },
    {
      kind: "steps",
      actions: [
        { op: "pct_off", a: 10 },
        { op: "share", a: 4 },
      ],
    },
    {
      kind: "steps",
      actions: [{ op: "correct", a: 5, b: 4 }],
    },
  ];
  t.mock.method(globalThis, "fetch", () => Response.json(responses[call++]));

  const s1 = await interpretTurn(initialState(), studio, "4 samosa 15 each aur 2 chai 10 ki, 100 diya");
  const b1 = working(s1, studio);
  assert.equal(b1.cart.items.length, 2);
  assert.equal(b1.summary.total, 80);
  assert.equal(b1.summary.change.change, 20);
  assert.deepEqual(b1.rows.map(r => r.equation), [
    "4 samosa × ₹15 = ₹60",
    "2 chai × ₹10 = ₹20",
    "₹60 + ₹20 = ₹80",
    "₹100 − ₹80 = ₹20",
  ]);

  const s2 = await interpretTurn(s1, studio, "10 percent discount aur 4 logo mein baanto");
  const b2 = working(s2, studio);
  assert.equal(b2.summary.total, 72);
  assert.equal(b2.summary.change.change, 28);
  assert.equal(b2.summary.perPerson.each, 18);

  const s3 = await interpretTurn(s2, studio, "samosa 4 nahi 5 the");
  const b3 = working(s3, studio);
  // 5*15 + 2*10 = 95; 10% off 95 = 85.5; pay 100 -> change 14.5; / 4 = 21.38
  assert.equal(b3.cart.items[0].count, 5);
  assert.equal(b3.summary.total, 85.5);
  assert.equal(b3.summary.change.change, 14.5);
  assert.equal(b3.summary.perPerson.each, 21.38);
});

test("coach hints, undo signal, and grounded action filtering work safely", async t => {
  const responses = [
    { kind: "coach", reply: "98, 100 ke paas hai! Har copy 100 maan kar dekho." },
    { kind: "steps", actions: [{ op: "add", a: 9999, scope: "total" }] },
    { kind: "undo", reply: "Pichhla step hata diya." },
  ];
  let idx = 0;
  t.mock.method(globalThis, "fetch", () => Response.json(responses[idx++]));

  const base = applyTurn(initialState(), p, "हर कॉपी सौ की मान ली");
  const coached = await interpretTurn(base, p, "hint do");
  assert.equal(coached.coach.text, "98, 100 ke paas hai! Har copy 100 maan kar dekho.");
  assert.deepEqual(rows(coached), ["₹100 + ₹100 + ₹100 = ₹300"]);

  const rejected = await interpretTurn(coached, p, "kuch madad chahiye");
  assert.deepEqual(rows(rejected), ["₹100 + ₹100 + ₹100 = ₹300"]);

  const undone = await interpretTurn(coached, p, "undo");
  assert.equal(undone._undo, true);
});

test("casual Hinglish turns auto-switch to Studio, add/remove items, halve, and attach grounded replies", async t => {
  let idx = 0;
  const responses = [
    {
      kind: "steps",
      actions: [
        { op: "item", name: "samosa", a: 4, b: 15, scope: "each" },
        { op: "item", name: "chai", a: 2, b: 10, scope: "each" },
        { op: "pay", a: 100 },
      ],
      reply: "4 samosa aur 2 chai jod diye.",
    },
    { kind: "steps", actions: [{ op: "add_count", name: "samosa", a: 2 }], reply: "2 aur samosa jod diye!" },
    { kind: "steps", actions: [{ op: "remove_item", name: "chai" }], reply: "Chai hata di." },
    { kind: "steps", actions: [{ op: "halve" }], reply: "Aadha kar diya." },
  ];
  t.mock.method(globalThis, "fetch", () => Response.json(responses[idx++]));

  const s1 = await interpretTurn(initialState(), p, "haan yaar 4 samosa 15 wale aur 2 chai 10 ki, 100 diya");
  assert.equal(s1._switchToStudio, true);
  assert.match(s1.coach.text, /₹80/);
  assert.match(s1.coach.text, /₹20/);

  const studio = PROBLEMS[3];
  const s2 = await interpretTurn(s1, studio, "ek kaam kar 2 samosa aur jod de");
  assert.equal(working(s2, studio).cart.items[0].count, 6);
  assert.equal(working(s2, studio).summary.total, 110);

  const s3 = await interpretTurn(s2, studio, "chai hata de");
  assert.equal(working(s3, studio).cart.items.length, 1);
  assert.equal(working(s3, studio).summary.total, 90);

  const s4 = await interpretTurn(s3, studio, "ab iska aadha kar do");
  assert.equal(working(s4, studio).summary.total, 45);
});

test("per-unit price before item count never collapses to 1 item or total-scope bill", async t => {
  const studio = PROBLEMS[3];
  const phrase = "हर copy 100 रुपय की थी और ऐसी मैंने 3 copy खरी दी.";

  // In Open Studio, complete unambiguous unit+count parses skip error-prone LLM inference cleanly.
  const noCallFetch = t.mock.method(globalThis, "fetch", () => { throw Error("unexpected request"); });
  const direct = await interpretTurn(initialState(), studio, phrase);
  assert.equal(noCallFetch.mock.callCount(), 0);
  assert.equal(working(direct, studio).summary.total, 300);
  assert.deepEqual(working(direct, studio).rows.map(r => r.equation), ["3 × ₹100 = ₹300"]);

  // Even when Qwen3 is invoked (e.g. Lesson mode or conversational prefix) and returns duplicate round+total or round-only or unclear:
  let idx = 0;
  const buggyResponses = [
    { kind: "steps", actions: [{ op: "round", a: 100 }, { op: "item", name: "copy", a: 3, b: 100, scope: "total" }], reply: "3 copy jod di." },
    { kind: "steps", actions: [{ op: "round", a: 100 }], reply: "100 maan li." },
    { kind: "unclear", actions: [], reply: "" },
  ];
  noCallFetch.mock.mockImplementation(() => Response.json(buggyResponses[idx++]));

  const r1 = await interpretTurn(initialState(), p, phrase);
  assert.equal(currentTotal(r1, p), 300);
  const r2 = await interpretTurn(initialState(), studio, `हाँ यार ${phrase}`);
  assert.equal(currentTotal(r2, studio), 300);
  assert.equal(working(r2, studio).summary.total, 300);
  const r3 = await interpretTurn(initialState(), p, phrase);
  assert.equal(currentTotal(r3, p), 300);

  // Spoken ASR variant "पाच" (dropped candrabindu) + "एक ... 100 ... ऐसी ... पाच ..." must yield 5 x 100 = 500, never leaking ctx 98!
  const aisiPhrase = "मैंने एक copy 100 रुपय की खरीदी और ऐसी मैंने पाच copy खरीदी.";
  noCallFetch.mock.mockImplementation(() => { throw Error("should not call model when fast parse is complete"); });
  const fastDirect = await interpretTurn(initialState(), p, aisiPhrase);
  assert.equal(currentTotal(fastDirect, p), 500);
  assert.deepEqual(working(fastDirect, p).rows.map(r => r.equation), ["5 × ₹100 = ₹500"]);

  // Even when a conversational prefix triggers the model and the model hallucinates context price 98 + bogus reply:
  noCallFetch.mock.mockImplementation(() => Response.json({
    kind: "steps",
    actions: [
      { op: "item", name: "copy", a: 1, b: 100, scope: "each" },
      { op: "item", name: "copy", a: 5, b: 98, scope: "each" },
    ],
    reply: "एक कॉपी 100 रुपय की और पाच कॉपी 98 रुपय की खरीदी गई हैं।",
  }));
  const guarded = await interpretTurn(initialState(), p, `हाँ यार ${aisiPhrase}`);
  assert.equal(currentTotal(guarded, p), 500);
  assert.doesNotMatch(guarded.coach?.text || "", /98/);

  // Multi-op chained adjustment: if model drops -50 discount and returns only +40, fast multi-clause parse preserves both steps.
  const base740 = [
    "मैंने चार कॉपियां खरी दी हर एक का दाम सो रुपय था",
    "फिर मैंने उसमें 15% का discount लिया.",
    "उसमें 400 रुपये और एड की हैं",
  ].reduce((st, ph) => applyTurn(st, p, ph), initialState());
  noCallFetch.mock.mockImplementation(() => Response.json({
    kind: "steps",
    actions: [{ op: "add", a: 40, scope: "total" }],
    reply: "",
  }));
  const chained = await interpretTurn(base740, p, "हाँ यार मैंने उसमें 50 रुपय का discount लेके 40 रुपय और add किये.");
  assert.equal(currentTotal(chained, p), 730);
});

test("general client-side commerce parser handles arbitrary everyday Hinglish, English, and Whisper ASR output when backend is unavailable", async t => {
  const studio = PROBLEMS[3];
  t.mock.method(globalThis, "fetch", () => { throw Error("should not call fetch in hosted mode"); });

  // Garbled Whisper spacing/commas + fused number words ("दसकी", "सौधिये")
  const s1 = await interpretTurn(initialState(), studio, "हाँ, यार, चार, समोसा, पंद्रह के, और दो, चाई, दसकी, लेली, सौधिये.", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(s1, studio).summary.total, 80);
  assert.equal(working(s1, studio).summary.change.change, 20);

  // Starting from Lesson 1 with everyday items should auto-switch cleanly into Studio cart
  const sLesson = await interpretTurn(initialState(), p, "आज मैंने 120 की सब्जी और 80 का दूध लिया और 500 का नोट दिया", undefined, { uiLang: "hi", hosted: true });
  assert.equal(sLesson._switchToStudio, true);
  assert.equal(working(sLesson, p).summary.total, 200);
  assert.equal(working(sLesson, p).summary.change.change, 300);

  // Pure casual English & diverse items + containers
  const sBurger = await interpretTurn(initialState(), studio, "I got 3 burgers for 60 each and 2 coffees at 45, gave 300 bucks", undefined, { uiLang: "en", hosted: true });
  assert.equal(working(sBurger, studio).summary.total, 270);
  assert.equal(working(sBurger, studio).summary.change.change, 30);

  // Cart follow-ups with trailing Hindi verb "दो" and idiomatic "एक काम कर"
  const sAdd = await interpretTurn(s1, studio, "एक काम कर 2 समोसा और जोड़ दे", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sAdd, studio).summary.total, 110);
  const sRem = await interpretTurn(sAdd, studio, "चाय हटा दो", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sRem, studio).summary.total, 90);
  const sDiscShare = await interpretTurn(sRem, studio, "10% discount देके 4 लोगों में बाँट दो", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sDiscShare, studio).summary.total, 81);
  assert.equal(working(sDiscShare, studio).summary.perPerson.each, 20.25);

  // Unpunctuated speech with ₹ currency prefixes, Hindi pronoun "उसके लिए", fresh-order restart, and discount/add with "दिया/दिए"
  const sVoice1 = await interpretTurn(initialState(), p, "मैंने दो समोसे ₹15 के लिए दो चाय ₹10 की ली और उसके लिए मैं ₹100 दिए", undefined, { uiLang: "hi", hosted: true });
  assert.equal(sVoice1._switchToStudio, true);
  assert.deepEqual(working(sVoice1, p).cart.items.map(i => `${i.count} ${i.name}x${i.price}`), ["2 samosax15", "2 chaix10"]);
  assert.equal(working(sVoice1, p).summary.total, 50);
  assert.equal(working(sVoice1, p).summary.change.change, 50);

  const sVoice2 = await interpretTurn(sVoice1, studio, "मैंने चार समोसे 15 के और दो चाय 10 की ले ली ₹100 दिए", undefined, { uiLang: "hi", hosted: true });
  assert.deepEqual(working(sVoice2, studio).cart.items.map(i => `${i.count} ${i.name}x${i.price}`), ["4 samosax15", "2 chaix10"]);
  assert.equal(working(sVoice2, studio).summary.total, 80);
  assert.equal(working(sVoice2, studio).summary.change.change, 20);
  assert.ok(working(sVoice2, studio).rows.every(r => !r.revision));

  const sNewBill = await interpretTurn(sVoice2, studio, "120 की सब्जी 80 का दूध लिया 500 दिए", undefined, { uiLang: "hi", hosted: true });
  assert.deepEqual(working(sNewBill, studio).cart.items.map(i => `${i.count} ${i.name}x${i.price}`), ["1 sabzix120", "1 milkx80"]);
  assert.equal(working(sNewBill, studio).summary.total, 200);
  assert.equal(working(sNewBill, studio).summary.change.change, 300);

  const sDiscDiya = await interpretTurn(sNewBill, studio, "50 रुपये का डिस्काउंट दिया", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sDiscDiya, studio).summary.total, 150);
  const sAddDiye = await interpretTurn(sDiscDiya, studio, "10 रुपये और जोड़ दिए", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sAddDiye, studio).summary.total, 160);
  assert.equal(working(sAddDiye, studio).summary.change.change, 340);

  // Unseen vegetable nouns on Lesson 1 without punctuation or "और" should also auto-switch cleanly
  const sVeg = await interpretTurn(initialState(), p, "मैंने 2 टमाटर 40 के लिए 1 गोभी 30 की ली 100 दिए", undefined, { uiLang: "hi", hosted: true });
  assert.equal(sVeg._switchToStudio, true);
  assert.equal(working(sVeg, p).summary.total, 110);
  assert.equal(working(sVeg, p).summary.short.short, 10);

  // Chained cart increment + discount + share ("एक काम कर दो समोसा और जोड दे और 10 प्रतिशत discount दे के चार लोगों में बांट दे.")
  const sChained = await interpretTurn(sVoice2, studio, "एक काम कर दो समोसा और जोड दे और 10 प्रतिशत discount दे के चार लोगों में बांट दे.", undefined, { uiLang: "hi", hosted: true });
  assert.equal(working(sChained, studio).cart.items[0].count, 6);
  assert.equal(working(sChained, studio).summary.total, 99);
  assert.equal(working(sChained, studio).summary.change.change, 1);
  assert.equal(working(sChained, studio).summary.perPerson.each, 24.75);
});

test("a Hindi payment for the cart stays separate from purchases in one turn or the next", async () => {
  const studio = PROBLEMS[3];
  const hosted = { uiLang: "hi", hosted: true };
  const purchase = "चार समोसे 15 के, दो चाय 10 की ली";
  const payment = "मैंने उसके लिए सौ रुपये चुकाए";
  const say = (before, text) => interpretTurn(before, studio, text, undefined, hosted);

  const unpaid = await say(initialState(), purchase);
  const together = await say(initialState(), `${purchase}, ${payment}`);
  const separately = await say(unpaid, payment);
  const bothItems = await say(unpaid, "इन दोनों के लिए मैंने ₹100 दिए");
  const cashFirst = await say(initialState(), "उसके लिए पहले 100 रुपये चुकाए चार समोसे 15 के और दो चाय 10 की ली");
  for (const state of [together, separately, bothItems, cashFirst]) {
    const { cart, summary } = working(state, studio);
    assert.deepEqual(cart.items.map(({ name, count, price }) => [name, count, price]),
      [["samosa", 4, 15], ["chai", 2, 10]]);
    assert.deepEqual(summary.change, { paid: 100, bill: 80, change: 20 });
    assert.equal(summary.total, 80);
  }

  const added = working(await say(unpaid, "100 की छतरी भी खरीदी"), studio);
  assert.equal(added.cart.items.at(-1).name, "छतरी");
  assert.equal(added.summary.total, 180);
  assert.equal(added.summary.change, null);
  const denied = working(await say(unpaid, "उसके लिए ₹100 नहीं दिए"), studio);
  assert.equal(denied.summary.total, 80);
  assert.equal(denied.summary.change, null);
});

test("और before a payment cannot increase the quantity of the only item in the cart", async () => {
  const studio = PROBLEMS[3];
  const say = (before, text) => interpretTurn(before, studio, text, undefined, { hosted: true });
  const purchase = await say(initialState(), "चार समोसे 15 के");
  const paid = working(await say(purchase, "और उसके लिए मैं ₹100 दिए"), studio);
  assert.deepEqual(paid.cart.items.map(({ name, count }) => [name, count]), [["samosa", 4]]);
  assert.deepEqual(paid.summary.change, { paid: 100, bill: 60, change: 40 });
});

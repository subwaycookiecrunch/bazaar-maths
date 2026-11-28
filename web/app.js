import { applyTurn, chooseBasketScope, initialState, money, PROBLEMS, working } from "./lesson.mjs";
import { interpretTurn } from "./interpret.mjs";

const $ = id => document.getElementById(id);
const mic = $("mic");
const picker = $("sample-picker");
const promptAudio = new Audio();
const sampleAudio = new Audio();
const replyAudio = new Audio();
const MAX_RECORDING_MS = 30000;
const MIC_OPEN_TIMEOUT_MS = 15000;
const RECOGNITION_TIMEOUT_MS = 85000;

const UI = {
  hi: {
    docLang: "hi",
    toggleBtn: "EN",
    nav: ["कॉपियाँ <span>₹98</span>", "पेंसिलें <span>₹49</span>", "कागज़ पर", "✦ अपना सवाल"],
    titles: {
      notebooks: "तीन कॉपियों का हिसाब",
      pencils: "चार पेंसिलों का हिसाब",
      challenge: "अब अपने कागज़ पर",
      studio: "अपना सवाल बनाओ",
    },
    prompts: {
      notebooks: "एक कॉपी ₹98 की है। ऐसी तीन कॉपियों का दाम कैसे निकालोगे?",
      pencils: "एक पेंसिल ₹49 की है। ऐसी चार पेंसिलों का दाम कैसे निकालोगे?",
      challenge: "एक कॉपी ₹97 की है। ऐसी चार कॉपियों का दाम कागज़ पर निकालो।",
      studio: "दोस्त की तरह आराम से बोलो — खरीदारी, छूट, बचे पैसे, या कोई भी हिसाब।",
    },
    hintBtn: "मदद",
    replayBtn: "फिर सुनो",
    deskPrinted: "सवाल के छपे हुए दाम",
    deskCart: "तुम्हारे सवाल का सामान",
    deskCustom: "बनाया हुआ सवाल",
    workspaceTitle: "तुम्हारा हिसाब",
    undo: "पिछला हटाओ",
    reset: "फिर से",
    blank: "अपना तरीका बोलो या लिखो। उसके कदम यहाँ दिखेंगे।",
    blankStudio: "ऊपर से एक उदाहरण चुनो, या Live Chat / माइक से आराम से बात करो।",
    voiceTitle: "बोलकर बताओ",
    phases: {
      ready: ["दबाकर बोलें", "<kbd>Space</kbd> या माइक दबाए रखें — छोड़ते ही भेजेगा।", "दबाकर बोलें"],
      opening: ["माइक खोल रहे हैं…", "ज़रूरत हो तो माइक की अनुमति दो।", "माइक खुल रहा है"],
      listening: ["सुन रहा हूँ…", "बोलकर रुकें (या फिर दबाएँ)।", "बोलना रोको"],
      processing: ["समझ रहा हूँ…", "तुम्हारा हिसाब बना रहे हैं।", "आवाज़ समझ रहे हैं"],
      speaking: ["जवाब बोल रहा हूँ…", "बीच में बोलने के लिए <kbd>Space</kbd> या माइक दबाए रखें।", "बोलना रोककर अपनी बात कहें"],
      sample: ["नमूना चल रहा है…", "स्थानीय रूप से बनाई गई आवाज़।", "नमूना चल रहा है"],
    },
    holdLabel: "दबाकर बोल रहे हैं…",
    holdHelp: "छोड़ते ही भेजूँगा · <kbd>Esc</kbd> रद्द",
    micWarmReady: "माइक तैयार है — अब दबाकर बोलें।",
    cancel: "इस बार छोड़ो",
    liveChatOn: "लगातार बातचीत चालू (बंद करें)",
    liveChatOff: "लगातार बातचीत मोड (Live Chat)",
    autoStop: "रुकने पर ऑटो-स्टॉप",
    voiceReplies: "आवाज़ में जवाब",
    coachTag: "💬 साथी",
    heard: "अभी सुना",
    written: "तुमने लिखा",
    unclearSpeech: "कोई आवाज़ साफ़ नहीं सुनाई दी।",
    writeLabel: "लिखकर बताओ",
    editLabel: "शब्द सुधारो",
    yourMethod: "अपना तरीका",
    apply: "हिसाब दिखाओ",
    applyFix: "सुधार लागू करो",
    append: "नया कदम जोड़ो",
    sampleSummary: "Try a sample recording",
    sampleLabel: "बोलने का नमूना",
    samplePlay: "नमूना चलाओ",
    sampleCredit: "स्थानीय रूप से बनाई गई आवाज़ (Kokoro)।",
    speechLang: "बोलने की भाषा",
    replyVoiceLabel: "जवाब की आवाज़",
    voiceFemale: "दीया · स्वाभाविक",
    voiceMale: "आरव · शांत",
    startersTitle: "बोलकर देखो या एक उदाहरण चुनो:",
    paperTitle: "कागज़ और पेंसिल लो",
    paperBody: "पहले हिसाब लगाओ। फिर अपना तरीका किसी को समझाओ।",
    openStudioBtn: "✦ अपना सवाल खोलें",
    warming: "मॉडल तैयार हो रहे हैं…",
    readyMetal: "Local AI तैयार · Metal",
    readyCpu: "Local AI तैयार · CPU",
    readyHosted: "वेब डेमो · टाइप या ब्राउज़र माइक",
    hdSuffix: " · HD Voice",
    micQuiet: "माइक बहुत धीमा है — पास आकर बोलो या लिखो।",
    placeholder: "उदाहरण: यार 4 समोसा 15 के और 2 चाय 10 की ले ली, 100 दिए",
    totalPill: "कुल",
    changePill: "वापस",
    shortPill: "कम",
    eachPill: "प्रति व्यक्ति",
    changeTag: "वापस",
    shortTag: "कम",
    eachTag: "प्रति व्यक्ति",
  },
  en: {
    docLang: "en",
    toggleBtn: "हिन्दी",
    nav: ["Notebooks <span>₹98</span>", "Pencils <span>₹49</span>", "On Paper", "✦ Open Studio"],
    titles: {
      notebooks: "Three notebooks problem",
      pencils: "Four pencils problem",
      challenge: "Now try on paper",
      studio: "Open Maths Studio",
    },
    prompts: {
      notebooks: "One notebook costs ₹98. How would you calculate the cost of 3 notebooks?",
      pencils: "One pencil costs ₹49. How would you calculate the cost of 4 pencils?",
      challenge: "One notebook costs ₹97. Work out the price of 4 notebooks on paper.",
      studio: "Chat naturally like talking to a friend — shopping bills, discounts, change, sharing, or maths.",
    },
    hintBtn: "Hint",
    replayBtn: "Listen",
    deskPrinted: "Printed prices",
    deskCart: "Items in your problem",
    deskCustom: "Your custom problem",
    workspaceTitle: "Your Notebook",
    undo: "Undo",
    reset: "Reset",
    blank: "Speak or type your method. Each step appears here.",
    blankStudio: "Tap an example above, or start Live Chat and talk naturally.",
    voiceTitle: "Talk Naturally",
    phases: {
      ready: ["Hold to talk", "Hold <kbd>Space</kbd> or mic button — release to send instantly.", "Hold to talk"],
      opening: ["Opening mic…", "Allow microphone access if prompted.", "Opening microphone"],
      listening: ["Listening…", "Speak naturally — I’ll send on pause (or tap).", "Stop speaking"],
      processing: ["Thinking…", "Working out your steps locally.", "Understanding speech"],
      speaking: ["Replying…", "Hold <kbd>Space</kbd> or mic anytime to interrupt.", "Interrupt and speak"],
      sample: ["Playing sample…", "Locally generated sample audio.", "Playing sample"],
    },
    holdLabel: "Hold & speak…",
    holdHelp: "Release to send · <kbd>Esc</kbd> cancel",
    micWarmReady: "Mic is warmed up — hold again to speak.",
    cancel: "Cancel turn",
    liveChatOn: "Live Chat Active (Stop)",
    liveChatOff: "Start Live Chat (Hands-Free)",
    autoStop: "Auto-stop on pause",
    voiceReplies: "Speak replies",
    coachTag: "💬 Assistant",
    heard: "Heard",
    written: "You typed",
    unclearSpeech: "No clear speech was heard.",
    writeLabel: "Type your step",
    editLabel: "Edit transcript",
    yourMethod: "Your explanation",
    apply: "Show steps",
    applyFix: "Apply edit",
    append: "Add next step",
    sampleSummary: "Try a sample recording",
    sampleLabel: "Sample phrase",
    samplePlay: "Play sample",
    sampleCredit: "Locally generated sample audio (Kokoro).",
    speechLang: "Speech input",
    replyVoiceLabel: "Reply voice",
    voiceFemale: "Diya · Warm",
    voiceMale: "Aarav · Calm",
    startersTitle: "Try speaking, or click a live example:",
    paperTitle: "Grab paper and pencil",
    paperBody: "Work it out on paper first, then explain your method aloud.",
    openStudioBtn: "✦ Open Maths Studio",
    warming: "Warming up local AI…",
    readyMetal: "Local AI Ready · Metal",
    readyCpu: "Local AI Ready · CPU",
    readyHosted: "Web Demo · Type or Browser Mic",
    hdSuffix: " · HD Voice",
    micQuiet: "Mic looks very quiet — speak closer or type below.",
    placeholder: "e.g. Hey I bought 4 samosas at 15 and 2 chai at 10, paid 100",
    totalPill: "Total",
    changePill: "Change due",
    shortPill: "Short by",
    eachPill: "Per person",
    changeTag: "Change",
    shortTag: "Short",
    eachTag: "Each",
  },
};

const STUDIO_STARTERS = [
  {
    hi: "🥟 4 समोसा ₹15 + 2 चाय ₹10, ₹100 दिए",
    en: "🥟 4 samosas ₹15 + 2 chai ₹10, paid ₹100",
    text: "4 samosa 15 rupaye each aur 2 chai 10 ki, 100 rupaye diye",
  },
  {
    hi: "🥭 6 आम ₹45 प्रति (₹50 मानकर देखो)",
    en: "🥭 6 mangoes ₹45 each (try rounding)",
    text: "6 mangoes 45 rupees each",
  },
  {
    hi: "🏷️ ₹360 बिल, 10% छूट, 4 लोगों में बाँटो",
    en: "🏷️ ₹360 bill, 10% off, split by 4",
    text: "360 rupaye ka bill, 10 percent discount, 4 logo mein baant do",
  },
  {
    hi: "➗ 450 को 6 से भाग दो, फिर 25 जोड़ो",
    en: "➗ 450 ÷ 6, then add 25",
    text: "450 divided by 6 then add 25",
  },
];

const SAMPLES = {
  notebooks: [
    ["round", "हर कॉपी ₹100 की मान ली"],
    ["deduct", "फिर ₹2 घटाए"],
    ["each", "हर कॉपी के"],
    ["all", "कुल मिलाकर"],
    ["group-first", "दो कॉपियों के ₹196 (English)", "en"],
    ["group-next", "फिर एक और के ₹98 (English)", "en"],
    ["split", "₹90 और ₹8 अलग किए (English)", "en"],
    ["answer", "केवल जवाब: ₹294"],
    ["seven", "फिर ₹7 घटाए"],
    ["six", "छह कहा था, सात नहीं"],
  ],
  pencils: [
    ["fifty", "हर पेंसिल ₹50 की मान ली"],
    ["one", "हर पेंसिल से ₹1 घटाया"],
  ],
};

const ITEM_ICONS = [
  [/samosa|समोस/i, "🥟"],
  [/chai|tea|चाय|कॉफी|coffee/i, "☕"],
  [/mango|aam|आम/i, "🥭"],
  [/apple|seb|सेब/i, "🍎"],
  [/banana|kela|केल/i, "🍌"],
  [/orange|santra|संतरा|नारंगी/i, "🍊"],
  [/copy|copies|notebook|कॉपी|कापी/i, "📓"],
  [/pencil|पेंसिल/i, "✏️"],
  [/pen|पेन|कलम/i, "🖊️"],
  [/book|kitab|किताब/i, "📚"],
  [/milk|doodh|lassi|दूध|लस्सी/i, "🥛"],
  [/bread|roti|रोटी|ब्रेड/i, "🍞"],
  [/pizza|पिज़्ज़ा/i, "🍕"],
  [/burger|बर्गर/i, "🍔"],
  [/chocolate|toffee|चॉकलेट|टॉफी/i, "🍫"],
  [/biscuit|cookie|बिस्कुट/i, "🍪"],
  [/bag|बैग|थैला/i, "🎒"],
  [/ticket|टिकट/i, "🎟️"],
  [/shirt|कमीज़|शर्ट/i, "👕"],
  [/toy|खिलौन/i, "🧸"],
];

function iconFor(name) {
  for (const [pattern, icon] of ITEM_ICONS) {
    if (pattern.test(name || "")) return icon;
  }
  return "🛍️";
}

let problem = PROBLEMS[0];
let state = initialState();
let undoStack = [];
let dialogueHistory = [];
let phase = "ready";
let uiLang = "hi";
let generation = 0;
let turn = null;
let recording = null;
let liveChat = false;
let liveStream = null;
let warmTimer = null;
let holdGesture = null;
let suppressNextMicClickUntil = 0;
const HOLD_MIN_MS = 260;
let heard = null;
let notice = "";
let engineReady = false;
let engineMetal = false;
let hostedMode = false;
let ttsReady = null;
let statusPolls = 0;

const HOSTED_SAMPLES = {
  round: "मैंने हर कॉपी 100 की मान ली।",
  deduct: "फिर दो रुपये घटाए।",
  each: "हर कॉपी के",
  all: "दो रुपये कुल मिलाकर घटाए।",
  "group-first": "Two notebooks cost 196 rupees.",
  "group-next": "then one more for 98 rupees.",
  split: "I split the price into 90 rupees and 8 rupees.",
  answer: "दो सौ चौरानवे",
  seven: "फिर मैंने सात रुपये घटाए।",
  six: "मैंने 6 रुपये कहा था, 7 रुपये नहीं।",
  fifty: "हर पेंसिल पचास की मान ली।",
  one: "फिर हर पेंसिल से एक रुपया घटाया।",
};
let speakController = null;
let replyAudioUrl = "";
let cachedVoices = [];

const t = () => UI[uiLang];

if (typeof window !== "undefined" && window.speechSynthesis) {
  const refreshVoices = () => {
    try { cachedVoices = window.speechSynthesis.getVoices() || []; } catch {}
  };
  refreshVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
}

function element(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pickIndianVoice(hasDevanagari) {
  if (!cachedVoices.length && window.speechSynthesis) {
    try { cachedVoices = window.speechSynthesis.getVoices() || []; } catch {}
  }
  if (hasDevanagari) {
    return (
      cachedVoices.find(v => /lekha|google.*hindi|hi[-_]in/i.test(`${v.name} ${v.lang}`)) ||
      cachedVoices.find(v => /^hi/i.test(v.lang)) ||
      null
    );
  }
  return (
    cachedVoices.find(v => /rishi|isha|veena|sangeeta|en[-_]in/i.test(`${v.name} ${v.lang}`)) ||
    cachedVoices.find(v => /^en[-_](in|gb)/i.test(v.lang)) ||
    null
  );
}

function formatForSpeech(text) {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  return text
    .replace(/−\s*₹\s*([\d,]+(?:\.\d+)?)/g, (_, n) => (hasDevanagari ? `माइनस ${n} रुपये` : `minus ${n} rupees`))
    .replace(/₹\s*([\d,]+(?:\.\d+)?)/g, (_, n) => (hasDevanagari ? `${n} रुपये` : `${n} rupees`))
    .replace(/%/g, hasDevanagari ? " प्रतिशत" : " percent");
}

function stopSpeaking() {
  speakController?.abort();
  speakController = null;
  replyAudio.pause();
  if (replyAudioUrl) {
    URL.revokeObjectURL(replyAudioUrl);
    replyAudioUrl = "";
  }
  try { window.speechSynthesis?.cancel(); } catch {}
}

function speakWithBrowserFallback(text) {
  if (!text || !window.speechSynthesis) return Promise.resolve();
  return new Promise(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve();
    };
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const spokenText = formatForSpeech(text);
    const guard = setTimeout(done, Math.min(18000, Math.max(3500, spokenText.length * 105)));
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.lang = hasDevanagari ? "hi-IN" : "en-IN";
      const voice = pickIndianVoice(hasDevanagari);
      if (voice) utter.voice = voice;
      utter.rate = 0.98;
      utter.onend = done;
      utter.onerror = done;
      window.speechSynthesis.speak(utter);
    } catch {
      done();
    }
  });
}

async function speakText(text) {
  if (!text) return;
  stopSpeaking();
  if (ttsReady === false) return speakWithBrowserFallback(text);
  const controller = new AbortController();
  speakController = controller;
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const lang = hasDevanagari ? "hi" : (uiLang === "hi" ? "hi" : "en");
  const voice = $("reply-voice")?.value || "female";
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang, voice }),
    });
    if (!response.ok) {
      if (controller.signal.aborted) return;
      return speakWithBrowserFallback(text);
    }
    ttsReady = true;
    const blob = await response.blob();
    if (controller.signal.aborted) return;
    const url = URL.createObjectURL(blob);
    replyAudioUrl = url;
    replyAudio.src = url;
    await new Promise(resolve => {
      const finish = () => {
        replyAudio.removeEventListener("ended", finish);
        replyAudio.removeEventListener("error", finish);
        controller.signal.removeEventListener("abort", finish);
        if (replyAudioUrl === url) {
          URL.revokeObjectURL(url);
          replyAudioUrl = "";
        }
        resolve();
      };
      replyAudio.addEventListener("ended", finish);
      replyAudio.addEventListener("error", finish);
      controller.signal.addEventListener("abort", finish, { once: true });
      replyAudio.play().catch(finish);
    });
  } catch (error) {
    if (controller.signal.aborted) return;
    return speakWithBrowserFallback(text);
  } finally {
    if (speakController === controller) speakController = null;
  }
}

function playPrompt(id, fallbackText = "") {
  if (phase === "listening" || phase === "opening" || phase === "sample") return Promise.resolve();
  if (id && !problem.free) {
    return new Promise(resolve => {
      promptAudio.pause();
      promptAudio.src = `/audio/${id}.wav`;
      const finish = () => {
        promptAudio.removeEventListener("ended", finish);
        promptAudio.removeEventListener("error", finish);
        resolve();
      };
      promptAudio.addEventListener("ended", finish);
      promptAudio.addEventListener("error", finish);
      promptAudio.play().catch(() => {
        finish();
        if ($("voice-replies").checked && fallbackText) void speakText(fallbackText);
      });
    });
  }
  if (fallbackText && $("voice-replies").checked) return speakText(fallbackText);
  return Promise.resolve();
}

function renderEngineStatus() {
  const pill = $("engine-status");
  pill.dataset.state = engineReady ? "ready" : "warming";
  const base = engineReady
    ? (hostedMode ? t().readyHosted : (engineMetal ? t().readyMetal : t().readyCpu))
    : t().warming;
  $("engine-status-text").textContent = engineReady && ttsReady ? `${base}${t().hdSuffix}` : base;
}

async function pollStatus() {
  statusPolls++;
  try {
    const response = await fetch("/api/status");
    if (response.status === 404) {
      hostedMode = true;
      engineReady = true;
      engineMetal = false;
      ttsReady = false;
      renderEngineStatus();
      return;
    }
    if (response.ok) {
      const data = await response.json();
      hostedMode = false;
      engineReady = Boolean(data.ready);
      engineMetal = Boolean(data.metal);
      ttsReady = Boolean(data.tts);
      renderEngineStatus();
      if (engineReady && (ttsReady || statusPolls >= 5)) return;
    }
  } catch {
    // Retry softly while server initializes.
  }
  setTimeout(pollStatus, 2000);
}

function updateLiveChatButton() {
  const btn = $("live-chat-btn");
  btn.setAttribute("aria-pressed", String(liveChat));
  btn.disabled = Boolean(problem.challenge);
  $("live-chat-label").textContent = liveChat ? t().liveChatOn : t().liveChatOff;
}

function setPhase(next, message) {
  phase = next;
  const [label, help, micLabel] = t().phases[next];
  const holding = next === "listening" && Boolean(holdGesture && !holdGesture.released);
  $("voice").dataset.phase = next;
  $("voice").dataset.hold = String(holding);
  $("phase-label").textContent = holding ? t().holdLabel : label;
  if (message) {
    $("phase-help").textContent = message;
  } else {
    $("phase-help").innerHTML = holding ? t().holdHelp : help;
  }
  mic.setAttribute("aria-label", micLabel);
  mic.setAttribute("aria-pressed", String(next === "listening"));
  mic.disabled = !["ready", "listening", "speaking"].includes(next);
  if (next !== "listening") {
    mic.style.setProperty("--mic-level", "0");
    document.querySelectorAll("#voice-bars span").forEach(bar => { bar.style.height = "6px"; });
  }
  $("voice-bars").hidden = next !== "listening";
  $("level-meter").hidden = next !== "listening";
  $("sample-play").disabled = next !== "ready";
  $("written-turn").disabled = next !== "ready";
  $("apply-text").disabled = next !== "ready";
  $("append-text").disabled = next !== "ready";
  $("hint-btn").disabled = next !== "ready" || Boolean(problem.challenge);
  $("recording-time").hidden = next !== "listening";
  $("cancel-turn").hidden = next === "ready";
  picker.disabled = next !== "ready";
  $("replay").disabled = ["opening", "listening", "sample"].includes(next);
  $("replay-followup").disabled = $("replay").disabled;
  $("language").disabled = next !== "ready";
  document.querySelectorAll(".basket-choice, .starter-chip").forEach(button => {
    button.disabled = next !== "ready";
  });
  updateLiveChatButton();
}

function renderItem(chips, index, printed = true, itemObj = null) {
  const object = element("div", "object");
  object.dataset.tint = index % 3;
  const activeName = itemObj?.name || problem.name;
  const activePrice = itemObj?.price ?? problem.price;
  const activeKind = itemObj ? "custom" : problem.kind;
  if (printed && activePrice > 0) {
    object.setAttribute("aria-label", `${activeName} ${index + 1}, ${money(activePrice)}`);
  }
  if (activeKind === "custom" || activeKind === "studio") {
    const art = element("div", "art");
    art.setAttribute("aria-hidden", "true");
    art.append(element("div", "custom-badge", iconFor(activeName)));
    object.append(art);
  } else {
    const art = element("div", `art ${activeKind}`);
    art.setAttribute("aria-hidden", "true");
    const body = element("div", "art-body");
    body.append(element("span", "art-mark"), element("span", "art-line"));
    art.append(body);
    object.append(art);
  }
  if (printed && activePrice > 0) object.append(element("span", "price", money(activePrice)));
  const stack = element("div", "chip-stack");
  for (const chip of chips) stack.append(element("span", `chip ${chip.type}`, chip.label));
  object.append(stack);
  return object;
}

function spoken(text, className = "spoken") {
  const quote = element("q", className, text);
  quote.dir = "auto";
  return quote;
}

function renderObjects(board) {
  const objects = $("objects");
  const desk = $("desk");
  objects.classList.remove("cart-mode");
  objects.replaceChildren();

  if (board.cart && board.cart.items.length > 1) {
    desk.hidden = false;
    $("desk-label-text").textContent = t().deskCart;
    objects.classList.add("cart-mode");
    for (const item of board.cart.items) {
      const card = element("div", `cart-card${item.changed ? " changed" : ""}`);
      const top = element("div", "cart-card-top");
      top.append(element("span", "cart-emoji", iconFor(item.name)), element("span", "cart-count", `×${item.count}`));
      const meta = element("div", "cart-meta");
      const unitText = item.scope === "each" ? `${money(item.price)} / each` : `${money(item.price)} total`;
      const lineTotal = item.scope === "each" ? item.count * item.price : item.price;
      meta.append(element("span", "", unitText), element("strong", "", money(lineTotal)));
      card.append(top, element("div", "cart-name", item.name), meta);
      objects.append(card);
    }
    return;
  }

  if (board.cart && board.cart.items.length === 1) {
    const item = board.cart.items[0];
    desk.hidden = false;
    $("desk-label-text").textContent = t().deskCart;
    const shown = Math.min(item.count, 12);
    objects.style.setProperty("--count", shown);
    for (let index = 0; index < shown; index++) {
      objects.append(renderItem(board.perItem[index] ?? [], index, item.scope === "each", item));
    }
    return;
  }

  const activeCount = board.customProblem?.count || problem.count;
  const activePrice = board.customProblem?.price || problem.price;
  const activeName = board.customProblem?.name || problem.name;
  const activeKind = board.customProblem ? "custom" : problem.kind;

  if (!activeCount || problem.free && !board.customProblem) {
    desk.hidden = true;
    return;
  }

  desk.hidden = false;
  $("desk-label-text").textContent = board.customProblem ? t().deskCustom : t().deskPrinted;
  objects.style.setProperty("--count", activeCount);
  if (board.basket) {
    for (let index = 0; index < activeCount; index++) {
      objects.append(renderItem([], index, true, { name: activeName, price: activePrice, kind: activeKind }));
    }
    return;
  }
  let index = 0;
  for (const group of board.groups) {
    const wrapper = element("div", "group");
    wrapper.style.gridColumn = `span ${group.count}`;
    const row = element("div", "group-objects");
    row.style.setProperty("--count", group.count);
    for (; index < group.start + group.count; index++) {
      row.append(renderItem(board.perItem[index], index, true, board.customProblem ? { name: activeName, price: activePrice } : null));
    }
    const caption = element("div", "group-caption");
    caption.append(element("strong", "", money(group.amount)), spoken(group.quote));
    wrapper.append(row, caption);
    objects.append(wrapper);
  }
  for (; index < activeCount; index++) {
    objects.append(renderItem(board.perItem[index], index, true, board.customProblem ? { name: activeName, price: activePrice } : null));
  }
}

function renderBasket(board) {
  const { basket, perItem, rows } = board;
  const activeName = board.customProblem?.name || problem.name;
  const card = element("section", "basket");
  const title = element("h3", "", uiLang === "en" ? "Your items" : "तुम्हारी टोकरी");
  title.id = "basket-title";
  title.tabIndex = -1;
  card.setAttribute("aria-labelledby", title.id);
  const header = element("div", "basket-head");
  header.append(title);
  if (basket.count != null) {
    header.append(element("span", "basket-count", `${basket.count.toLocaleString("en-IN")} ${activeName}`));
  }
  card.append(header);

  if (basket.amount != null) {
    const amount = money(basket.amount);
    const description = {
      each: uiLang === "en" ? `Each ${activeName}: ${amount}` : `हर ${activeName} का बताया दाम ${amount}`,
      total: uiLang === "en" ? `All ${basket.count} together: ${amount}` : `सारी टोकरी का बताया दाम ${amount}`,
    };
    card.append(element("p", "basket-amount", description[basket.scope] ?? (uiLang === "en" ? `Amount: ${amount}` : `बताई रकम ${amount}`)));
  }
  const shown = Math.min(basket.count ?? 0, 6);
  if (shown) {
    const objects = element("div", "basket-objects");
    objects.style.setProperty("--basket-columns", shown);
    objects.style.setProperty("--basket-columns-small", Math.min(shown, 3));
    objects.setAttribute("aria-hidden", "true");
    for (let index = 0; index < shown; index++) {
      objects.append(renderItem(perItem[index] ?? [], index, false));
    }
    card.append(objects);
  }
  if (basket.count > shown) {
    card.append(element("p", "basket-extra", `+ ${(basket.count - shown).toLocaleString("en-IN")} ${activeName}`));
  }
  if (basket.quote && !rows.some(row => row.quote === basket.quote)) card.append(spoken(basket.quote));
  if (basket.choices.length) {
    card.append(element("p", "basket-help", uiLang === "en" ? "Speak your choice or click below:" : "बोलकर बताओ या नीचे से चुनो।"));
    const choices = element("div", "basket-choices");
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-label", uiLang === "en" ? "What is this price for?" : "बताया दाम किसके लिए है?");
    for (const choice of basket.choices) {
      const button = element("button", "basket-choice");
      button.type = "button";
      button.disabled = phase !== "ready";
      const equation = element("span", "basket-choice-equation", choice.equation);
      equation.dir = "ltr";
      button.append(element("span", "", choice.label), equation);
      button.addEventListener("click", () => {
        if (phase !== "ready") return;
        const next = chooseBasketScope(state, problem, choice.scope);
        if (next === state) return;
        const hadFocus = document.activeElement === button;
        promptAudio.pause();
        notice = "";
        undoStack.push(state);
        state = next;
        render();
        if (hadFocus) $("basket-title")?.focus();
      });
      choices.append(button);
    }
    card.append(choices);
  }
  return card;
}

function renderSummary(board) {
  const strip = $("summary-strip");
  strip.replaceChildren();
  const sum = board.summary;
  if (!sum || (sum.total === null && !sum.change && !sum.short && !sum.perPerson)) {
    strip.hidden = true;
    return;
  }
  strip.hidden = false;
  if (sum.total !== null) {
    strip.append(element("span", "summary-pill", `${t().totalPill}: ${money(sum.total)}`));
  }
  if (sum.change) {
    strip.append(element("span", "summary-pill accent", `${t().changePill}: ${money(sum.change.change)}`));
  }
  if (sum.short) {
    strip.append(element("span", "summary-pill warn", `${t().shortPill}: ${money(sum.short.short)}`));
  }
  if (sum.perPerson) {
    strip.append(element("span", "summary-pill accent", `${t().eachPill}: ${money(sum.perPerson.each)}`));
  }
}

function renderStarters(board) {
  const box = $("studio-starters");
  const show = Boolean(problem.free) && board.rows.length === 0 && !board.basket;
  box.hidden = !show;
  if (!show) return;
  $("starters-title").textContent = t().startersTitle;
  const container = $("starter-chips");
  container.replaceChildren();
  for (const starter of STUDIO_STARTERS) {
    const button = element("button", "starter-chip", starter[uiLang]);
    button.type = "button";
    button.disabled = phase !== "ready";
    button.addEventListener("click", () => {
      if (phase !== "ready") return;
      promptAudio.pause();
      notice = "";
      setPhase("processing");
      renderFeedback();
      void submitTurn(() => starter.text, { written: true });
    });
    container.append(button);
  }
}

function renderWork(board) {
  const work = $("work");
  work.replaceChildren();
  if (problem.challenge) {
    work.append(element("p", "challenge-expression", `${problem.count} × ${money(problem.price)} = ?`));
    return;
  }
  if (board.basket) work.append(renderBasket(board));
  if (board.unallocated) {
    const { subtotal, amount, pending } = board.unallocated;
    const track = element("div", "allocation");
    track.append(element("strong", "subtotal", money(subtotal)), element("span", "chip deduction", `−${money(amount)}`),
      element("span", "allocation-note", pending ? (uiLang === "en" ? "Where to subtract?" : "कहाँ घटाएँ?") : (uiLang === "en" ? "From total" : "कुल में से")));
    work.append(track);
  }
  if (board.rows.length === 0 && !board.basket) {
    work.append(element("p", "blank", problem.free ? t().blankStudio : t().blank));
  }
  let lastQuote = "";
  for (const row of board.rows) {
    const card = element("div", `work-row${row.changed ? " changed" : ""}`);
    const eqWrap = element("div", "");
    const equation = element("strong", "equation", row.equation);
    equation.dir = "ltr";
    eqWrap.append(equation);
    if (row.tag === "change") eqWrap.append(element("span", "row-badge", t().changeTag));
    else if (row.tag === "short") eqWrap.append(element("span", "row-badge short", t().shortTag));
    else if (row.tag === "per_person") eqWrap.append(element("span", "row-badge", t().eachTag));
    card.append(eqWrap);
    const showQuote = row.quote && row.quote !== lastQuote;
    const showRevision = row.revision && (!showQuote || row.revision !== row.quote);
    if (showQuote || showRevision) {
      const quotes = element("div", "quotes");
      if (showQuote) quotes.append(spoken(row.quote));
      if (showRevision) quotes.append(spoken(row.revision, "spoken revision"));
      card.append(quotes);
    }
    if (row.quote) lastQuote = row.quote;
    work.append(card);
  }
}

function renderFeedback() {
  const feedback = notice || state.prompt?.text;
  $("feedback").hidden = !feedback;
  $("feedback-text").textContent = feedback || "";
  $("replay-followup").hidden = !(state.prompt?.audio && !notice);
  $("coach").hidden = !state.coach?.text;
  $("coach-text").textContent = state.coach?.text || "";
  $("heard").hidden = !heard && phase !== "sample";
  $("heard-label").hidden = !heard?.before;
  $("heard-label").textContent = heard?.written ? t().written : t().heard;
  $("transcript").textContent = heard?.text || (heard?.before ? t().unclearSpeech : "");
  if (!$("text-entry").open) $("written-turn").value = heard?.text ?? "";
  $("text-entry-label").textContent = heard?.text ? t().editLabel : t().writeLabel;
  $("apply-text").textContent = heard?.text ? t().applyFix : t().apply;
  $("append-text").hidden = !heard?.text;
  $("input-source").hidden = phase !== "sample" && !heard?.sample;
}

function renderChrome() {
  const copy = t();
  document.documentElement.lang = copy.docLang;
  $("ui-lang").textContent = copy.toggleBtn;
  $("ui-lang").setAttribute("aria-label", uiLang === "en" ? "Switch to Hindi interface" : "Switch interface language");
  document.querySelector(".lesson-nav")?.setAttribute("aria-label", uiLang === "en" ? "Choose problem" : "सवाल चुनो");
  $("replay").setAttribute("aria-label", uiLang === "en" ? "Listen to problem" : "सवाल फिर सुनो");
  $("replay-followup").setAttribute("aria-label", uiLang === "en" ? "Replay follow-up" : "यह सवाल फिर सुनो");
  $("replay-coach").setAttribute("aria-label", uiLang === "en" ? "Listen to reply" : "जवाब सुनो");
  document.querySelectorAll("[data-problem]").forEach((button, idx) => {
    button.innerHTML = copy.nav[idx];
  });
  const activeTitle = state.customProblem?.title && problem.free ? state.customProblem.title : copy.titles[problem.id];
  $("title").textContent = activeTitle;
  $("question").textContent = copy.prompts[problem.id];
  $("hint-label").textContent = copy.hintBtn;
  $("replay-label").textContent = copy.replayBtn;
  $("workspace-title").textContent = copy.workspaceTitle;
  $("undo-label").textContent = copy.undo;
  $("reset-label").textContent = copy.reset;
  $("voice-title").textContent = copy.voiceTitle;
  $("cancel-turn").textContent = copy.cancel;
  $("auto-stop-label").textContent = copy.autoStop;
  $("voice-replies-label").textContent = copy.voiceReplies;
  $("coach-tag").textContent = copy.coachTag;
  $("written-label").textContent = copy.yourMethod;
  $("written-turn").placeholder = copy.placeholder;
  $("append-text").textContent = copy.append;
  $("sample-summary").textContent = copy.sampleSummary;
  $("sample-label").textContent = copy.sampleLabel;
  $("sample-play-label").textContent = copy.samplePlay;
  $("sample-credit").textContent = copy.sampleCredit;
  $("speech-lang-label").textContent = copy.speechLang;
  $("reply-voice-label").textContent = copy.replyVoiceLabel;
  const rv = $("reply-voice");
  if (rv && rv.options.length >= 2) {
    rv.options[0].textContent = copy.voiceFemale;
    rv.options[1].textContent = copy.voiceMale;
  }
  $("paper-prompt-title").textContent = copy.paperTitle;
  $("paper-prompt-body").textContent = copy.paperBody;
  $("open-studio-from-paper").textContent = copy.openStudioBtn;
  updateLiveChatButton();
  renderEngineStatus();
}

function render() {
  const board = working(state, problem);
  renderChrome();
  $("undo").disabled = undoStack.length === 0 || phase !== "ready";
  renderObjects(board);
  renderSummary(board);
  renderStarters(board);
  renderWork(board);
  renderFeedback();
}

function clearWarmIdleRelease() {
  if (warmTimer) {
    clearTimeout(warmTimer);
    warmTimer = null;
  }
}

function armWarmIdleRelease() {
  clearWarmIdleRelease();
  if (!liveChat) {
    warmTimer = setTimeout(() => {
      if (!recording && !liveChat && phase === "ready") stopLiveStream();
    }, 20000);
  }
}

function stopLiveStream() {
  clearWarmIdleRelease();
  if (liveStream) {
    liveStream.getTracks().forEach(track => track.stop());
    liveStream = null;
  }
}

function releaseRecording(session, keepStream = false) {
  if (recording === session) recording = null;
  clearTimeout(session.deadline);
  clearTimeout(session.stopWatchdog);
  clearInterval(session.clock);
  clearInterval(session.meterInterval);
  try { session.audioCtx?.close(); } catch {}
  if (!keepStream) {
    session.stream.getTracks().forEach(track => track.stop());
    if (liveStream === session.stream) liveStream = null;
  }
}

function recordingFailed(session) {
  if (recording !== session) return;
  liveChat = false;
  holdGesture = null;
  $("voice").dataset.hold = "false";
  releaseRecording(session, false);
  stopLiveStream();
  showError(new Error("mic_interrupted"));
}

function stopRecording(session) {
  if (!session || recording !== session || session.recorder.state !== "recording") return;
  holdGesture = null;
  $("voice").dataset.hold = "false";
  clearTimeout(session.deadline);
  clearInterval(session.clock);
  clearInterval(session.meterInterval);
  setPhase("processing");
  try {
    session.recorder.stop();
    session.stopWatchdog = setTimeout(() => recordingFailed(session), 4000);
  } catch {
    recordingFailed(session);
  }
}

function cancelTurn() {
  generation++;
  liveChat = false;
  holdGesture = null;
  $("voice").dataset.hold = "false";
  turn?.abort();
  turn = null;
  promptAudio.pause();
  sampleAudio.pause();
  stopSpeaking();
  if (recording) releaseRecording(recording, false);
  stopLiveStream();
}

function setProblem(index, read = false) {
  cancelTurn();
  problem = PROBLEMS[index];
  state = initialState();
  undoStack = [];
  dialogueHistory = [];
  notice = "";
  heard = null;
  $("text-entry").open = false;
  $("text-turn").reset();
  $("voice").hidden = Boolean(problem.challenge);
  $("paper-prompt").hidden = !problem.challenge;
  $("reset").hidden = Boolean(problem.challenge);
  $("undo").hidden = Boolean(problem.challenge);
  $("hint-btn").hidden = Boolean(problem.challenge);
  const sampleItems = SAMPLES[problem.id] || [];
  $("sample").hidden = sampleItems.length === 0;
  document.querySelectorAll("[data-problem]").forEach(button => {
    if (Number(button.dataset.problem) === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  picker.replaceChildren(...sampleItems.map(([id, label, language]) => {
    const option = element("option", "", label);
    option.value = id;
    option.dataset.language = language || "hi";
    return option;
  }));
  setPhase("ready");
  armWarmIdleRelease();
  render();
  if (read && !problem.free) void playPrompt(problem.id);
}

const ERRORS = {
  hi: {
    busy: "आवाज़ की पहचान चल रही है। थोड़ी देर में फिर दबाओ।",
    audio_size: "आवाज़ बहुत छोटी या लंबी थी। एक छोटा वाक्य बोलकर देखो।",
    bad_audio: "आवाज़ पढ़ नहीं पाए। एक बार फिर बोलो।",
    voice_unavailable: "आवाज़ की पहचान अभी तैयार नहीं है। थोड़ी देर में फिर से कोशिश करो।",
    voice_timeout: "समझने में ज़्यादा समय लगा। फिर बोलो या लिखकर बताओ।",
    mic_open_timeout: "माइक अभी नहीं खुला। ब्राउज़र में अनुमति देखो या लिखकर बताओ।",
    mic_interrupted: "माइक बीच में बंद हो गया। फिर बोलो या लिखकर बताओ।",
  },
  en: {
    busy: "Still finishing the previous turn. Try again in a moment.",
    audio_size: "Audio was too short or too long. Try a short sentence.",
    bad_audio: "Could not read audio. Please try speaking again.",
    voice_unavailable: "Speech service is warming up or unavailable. Try again shortly.",
    voice_timeout: "Timed out while processing. Please speak again or type below.",
    mic_open_timeout: "Microphone took too long to open. Check permissions or type below.",
    mic_interrupted: "Microphone stopped unexpectedly. Please speak again or type below.",
  },
};

async function recognize(blob, language, signal) {
  const query = language === "en" ? "?language=en" : language === "auto" ? "?language=auto" : "";
  const response = await fetch(`/api/hear${query}`, { method: "POST", body: blob, signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  if (typeof data.transcript !== "string") throw new Error("voice_unavailable");
  return data.transcript;
}

async function continueLiveChatAfterReply(currentGen, audioPromise) {
  if (!liveChat || currentGen !== generation) return;
  if (audioPromise) {
    setPhase("speaking");
    await audioPromise;
  }
  if (!liveChat || currentGen !== generation || problem.challenge) return;
  setTimeout(() => {
    if (liveChat && currentGen === generation && phase === "speaking") {
      setPhase("ready");
      void capture();
    } else if (liveChat && currentGen === generation && phase === "ready") {
      void capture();
    }
  }, 280);
}

function acceptTranscript(transcript, next, { sample = false, before = state, written = false } = {}) {
  const currentGen = generation;
  if (next._reset) {
    const keepLive = liveChat;
    setProblem(PROBLEMS.indexOf(problem));
    if (keepLive) {
      liveChat = true;
      updateLiveChatButton();
      void continueLiveChatAfterReply(generation, null);
    }
    return;
  }
  if (next._undo) {
    if (undoStack.length) {
      state = undoStack.pop();
      if (next.coach) state = { ...state, coach: next.coach };
    } else {
      state = initialState();
    }
    heard = { text: transcript, sample, before, written };
    $("text-entry").open = false;
    notice = "";
    setPhase("ready");
    render();
    if (liveChat && state.coach?.text && $("voice-replies").checked) {
      void continueLiveChatAfterReply(currentGen, speakText(state.coach.text));
    } else if (liveChat) {
      void continueLiveChatAfterReply(currentGen, null);
    }
    return;
  }
  if (next._switchToStudio && !problem.free) {
    const studioIndex = PROBLEMS.findIndex(p => p.free);
    if (studioIndex >= 0) {
      problem = PROBLEMS[studioIndex];
      document.querySelectorAll("[data-problem]").forEach(button => {
        if (Number(button.dataset.problem) === studioIndex) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
      $("sample").hidden = true;
    }
  }
  const cleanNext = { ...next };
  delete cleanNext._switchToStudio;
  delete cleanNext._undo;
  delete cleanNext._reset;

  if (cleanNext !== before) undoStack.push(before);
  heard = { text: transcript, sample, before, written };
  $("text-entry").open = false;
  notice = "";
  const previousQuestion = state.prompt?.text;
  state = cleanNext;

  const replySummary = state.coach?.text || state.prompt?.text || "";
  if (transcript && replySummary) {
    dialogueHistory = [...dialogueHistory.slice(-4), `User: ${transcript.slice(0, 70)} -> App: ${replySummary.slice(0, 90)}`];
  } else if (transcript) {
    dialogueHistory = [...dialogueHistory.slice(-4), `User: ${transcript.slice(0, 80)}`];
  }

  setPhase("ready");
  armWarmIdleRelease();
  render();

  const prompt = state.prompt;
  let audioDone = null;
  if (!written && prompt && prompt.text !== previousQuestion &&
      !["continue", "groupNext", "compare"].includes(prompt.code)) {
    audioDone = playPrompt(prompt.audio, prompt.text);
  } else if (state.coach?.text && $("voice-replies").checked) {
    audioDone = speakText(state.coach.text);
  }

  if (liveChat && !written && !sample) {
    void continueLiveChatAfterReply(currentGen, audioDone);
  }
}

function showError(error, { preserveTranscript = false } = {}) {
  if (!preserveTranscript) heard = null;
  const errTable = ERRORS[uiLang];
  notice = errTable[error.message] || errTable.voice_unavailable;
  setPhase("ready");
  armWarmIdleRelease();
  renderFeedback();
}

async function submitTurn(request, { sample = false, before = state, written = false } = {}) {
  const current = generation;
  const activeProblem = problem;
  const controller = new AbortController();
  turn = controller;
  const timeout = setTimeout(() => controller.abort(new Error("voice_timeout")), RECOGNITION_TIMEOUT_MS);
  let transcript;
  try {
    transcript = await request(controller.signal);
    controller.signal.throwIfAborted();
    if (current !== generation) return false;
    if (!transcript.trim() && liveChat && !sample && !written) {
      setPhase("ready");
      void continueLiveChatAfterReply(current, null);
      return true;
    }
    let next;
    try {
      next = await interpretTurn(before, activeProblem, transcript, controller.signal, {
        uiLang,
        dialogue: dialogueHistory,
        hosted: hostedMode,
      });
    } catch (error) {
      if (controller.signal.aborted) throw error;
      next = applyTurn(before, activeProblem, transcript);
    }
    controller.signal.throwIfAborted();
    if (current !== generation) return false;
    if (turn === controller) turn = null;
    acceptTranscript(transcript, next, { sample, before, written });
    return true;
  } catch (error) {
    if (current === generation) {
      if (sample) sampleAudio.pause();
      const editable = typeof transcript === "string";
      if (editable) heard = { text: transcript, sample, before, written };
      showError(controller.signal.reason || error, { preserveTranscript: editable });
    }
    return false;
  } finally {
    clearTimeout(timeout);
    if (turn === controller) turn = null;
  }
}

function attachMicMeter(session, stream, started) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const audioCtx = new AudioCtx();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    session.audioCtx = audioCtx;
    const bars = [...document.querySelectorAll("#voice-bars span")];
    let noiseSamples = [];
    let noiseFloor = 0.01;
    let speechMs = 0;
    let speechPeak = 0;
    let heardSpeech = false;
    let lastSpeechAt = started;
    let peakSeen = 0;
    let quietNoted = false;
    session.meterInterval = setInterval(() => {
      if (recording !== session || phase !== "listening") return;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      if (now - started < 280) {
        noiseSamples.push(rms);
        noiseFloor = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
      }
      peakSeen = Math.max(peakSeen, rms);
      const level = Math.min(1, rms * 7);
      mic.style.setProperty("--mic-level", level.toFixed(3));
      $("level-fill").style.width = `${Math.max(4, Math.round(level * 100))}%`;
      bars.forEach((bar, i) => {
        const shape = [0.65, 0.95, 1.15, 0.95, 0.65][i];
        bar.style.height = `${Math.max(5, Math.min(24, Math.round(5 + level * 19 * shape)))}px`;
      });

      const startThreshold = Math.max(0.022, noiseFloor * 2.2);
      if (rms > startThreshold) speechPeak = Math.max(speechPeak, rms);
      const activeThreshold = Math.max(0.016, noiseFloor * 1.9, speechPeak * 0.25);
      if (rms > activeThreshold) {
        speechMs += 70;
        lastSpeechAt = now;
        if (speechMs >= 210) heardSpeech = true;
      }
      if (!quietNoted && !liveChat && !holdGesture && now - started > 3000 && peakSeen < 0.006) {
        quietNoted = true;
        $("phase-help").textContent = t().micQuiet;
      }
      const pauseWait = liveChat ? 1150 : 1250;
      if (!holdGesture && (liveChat || $("auto-stop").checked) && heardSpeech && now - lastSpeechAt > pauseWait) {
        session.hadSpeech = true;
        stopRecording(session);
      }
    }, 70);
  } catch {
    // Web Audio metering is optional enhancement only.
  }
}

async function capture() {
  if (phase === "speaking") {
    // Barge-in: stop AI speech immediately and listen to the user.
    stopSpeaking();
    setPhase("ready");
    void capture();
    return;
  }
  if (phase === "listening") {
    if (liveChat) {
      liveChat = false;
      updateLiveChatButton();
    }
    stopRecording(recording);
    return;
  }
  if (phase !== "ready" || problem.challenge) return;
  if (hostedMode) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      holdGesture = null;
      $("voice").dataset.hold = "false";
      $("text-entry").open = true;
      notice = uiLang === "en"
        ? "Static web demo: type your step below or play a sample, or run Docker for local Whisper AI."
        : "वेब डेमो में नीचे टाइप करें या नमूना चलाएँ (पूरा Local AI Docker से चलता है)।";
      renderFeedback();
      return;
    }
    const current = generation;
    clearWarmIdleRelease();
    promptAudio.pause();
    stopSpeaking();
    notice = "";
    renderFeedback();
    const rec = new SpeechRec();
    const selLang = $("language").value;
    rec.lang = selLang === "en" ? "en-IN" : "hi-IN";
    rec.interimResults = true;
    rec.continuous = true;
    let spoken = "";
    let finalized = false;
    const session = {
      stream: {
        getTracks: () => [{ readyState: "live", stop() { finalized = true; try { rec.abort(); } catch {} } }],
        getAudioTracks: () => [],
      },
      recorder: {
        state: "recording",
        stop() {
          this.state = "inactive";
          try { rec.stop(); } catch {}
        },
      },
    };
    recording = session;
    const started = performance.now();
    $("recording-time").textContent = "0 / 30s";
    session.clock = setInterval(() => {
      const elapsed = Math.min(30, Math.floor((performance.now() - started) / 1000));
      $("recording-time").textContent = `${elapsed} / 30s`;
    }, 1000);
    session.deadline = setTimeout(() => stopRecording(session), MAX_RECORDING_MS);
    rec.onresult = event => {
      spoken = [...event.results].map(r => r[0].transcript).join(" ").trim();
      if (spoken) $("transcript").textContent = spoken;
    };
    rec.onerror = event => {
      if (finalized) return;
      if (event.error === "no-speech" || event.error === "aborted") {
        // Let onend deliver whatever transcript was captured (or clean "no speech" notice).
        return;
      }
      finalized = true;
      releaseRecording(session, false);
      if (current === generation) {
        holdGesture = null;
        $("voice").dataset.hold = "false";
        setPhase("ready");
        if (event.error === "not-allowed" || event.error === "audio-capture") {
          notice = uiLang === "en" ? "Allow microphone permission in browser settings, or type below." : "माइक की अनुमति दो या नीचे टाइप करो।";
          renderFeedback();
        } else if (event.error === "network" || event.error === "service-not-allowed") {
          $("text-entry").open = true;
          notice = uiLang === "en"
            ? "Browser speech service unavailable here — type below, play a sample, or run Docker for local Whisper."
            : "ब्राउज़र की आवाज़ सेवा इस ब्राउज़र/नेटवर्क पर बंद है — नीचे टाइप करो, नमूना चलाओ, या Docker चलाओ।";
          renderFeedback();
        }
      }
    };
    rec.onend = () => {
      if (finalized) return;
      finalized = true;
      releaseRecording(session, false);
      if (current !== generation) return;
      setPhase("processing");
      void submitTurn(() => spoken);
    };
    setPhase("listening");
    try {
      rec.start();
    } catch {
      releaseRecording(session, false);
      setPhase("ready");
    }
    return;
  }
  const current = generation;
  clearWarmIdleRelease();
  promptAudio.pause();
  stopSpeaking();
  notice = "";
  renderFeedback();
  setPhase("opening");
  let stream = liveStream;
  const openingTimeout = setTimeout(() => {
    if (current !== generation || phase !== "opening") return;
    generation++;
    liveChat = false;
    holdGesture = null;
    $("voice").dataset.hold = "false";
    stopLiveStream();
    showError(new Error("mic_open_timeout"));
  }, MIC_OPEN_TIMEOUT_MS);
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      throw new DOMException("Microphone requires a compatible browser and a secure origin.", "NotSupportedError");
    }
    if (!stream || stream.getAudioTracks().some(tr => tr.readyState !== "live")) {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    }
    if (current !== generation) {
      if (stream !== liveStream) stream.getTracks().forEach(track => track.stop());
      return;
    }
    liveStream = stream;

    if (holdGesture?.released) {
      const heldMs = holdGesture.heldMs ?? (performance.now() - holdGesture.downAt);
      holdGesture = null;
      $("voice").dataset.hold = "false";
      if (heldMs >= HOLD_MIN_MS) {
        armWarmIdleRelease();
        setPhase("ready");
        notice = t().micWarmReady;
        renderFeedback();
        return;
      }
    }

    const recorder = new MediaRecorder(stream);
    const parts = [];
    const session = { stream, recorder, hadSpeech: false };
    recording = session;
    recorder.addEventListener("dataavailable", event => {
      if (event.data.size) parts.push(event.data);
    });
    recorder.addEventListener("error", () => recordingFailed(session), { once: true });
    stream.getAudioTracks().forEach(track =>
      track.addEventListener("ended", () => recordingFailed(session), { once: true }));
    recorder.addEventListener("stop", () => {
      if (recording !== session) return;
      releaseRecording(session, true);
      armWarmIdleRelease();
      const blob = new Blob(parts, { type: recorder.mimeType || "application/octet-stream" });
      parts.length = 0;
      if (!blob.size) {
        if (liveChat) {
          setPhase("ready");
          void continueLiveChatAfterReply(current, null);
        } else {
          acceptTranscript("", applyTurn(state, problem, ""));
        }
        return;
      }
      setPhase("processing");
      const language = $("language").value;
      void submitTurn(signal => recognize(blob, language, signal));
    }, { once: true });
    recorder.start(250);
    const started = performance.now();
    $("recording-time").textContent = "0 / 30s";
    session.clock = setInterval(() => {
      const elapsed = Math.min(30, Math.floor((performance.now() - started) / 1000));
      $("recording-time").textContent = `${elapsed} / 30s`;
    }, 1000);
    session.deadline = setTimeout(() => stopRecording(session), MAX_RECORDING_MS);
    setPhase("listening");
    attachMicMeter(session, stream, started);
  } catch (error) {
    liveChat = false;
    holdGesture = null;
    $("voice").dataset.hold = "false";
    if (recording && recording.stream === stream) releaseRecording(recording, false);
    else stream?.getTracks().forEach(track => track.stop());
    stopLiveStream();
    if (current !== generation) return;
    setPhase("ready");
    notice = error.name === "NotAllowedError"
      ? (uiLang === "en" ? "Allow microphone permission in browser settings, or type / play a sample below." : "माइक की अनुमति चाहिए। ब्राउज़र की सेटिंग में अनुमति दो या नीचे नमूना चलाओ।")
      : (uiLang === "en" ? "Microphone unavailable. You can type or play a sample below." : "माइक उपलब्ध नहीं है। नीचे नमूना चला सकते हो।");
    renderFeedback();
  } finally {
    clearTimeout(openingTimeout);
  }
}

function beginHold(type, pointerId = null) {
  if (problem.challenge) return;
  if (phase === "speaking") {
    stopSpeaking();
    setPhase("ready");
  }
  if (phase === "listening" && !holdGesture) {
    suppressNextMicClickUntil = performance.now() + 500;
    if (liveChat) {
      liveChat = false;
      updateLiveChatButton();
    }
    stopRecording(recording);
    return;
  }
  if (phase !== "ready") return;
  holdGesture = { type, pointerId, downAt: performance.now(), released: false };
  void capture();
}

function endHold(type, cancel = false) {
  if (!holdGesture || holdGesture.type !== type) return;
  suppressNextMicClickUntil = performance.now() + 500;
  const gesture = holdGesture;
  gesture.released = true;
  const heldMs = performance.now() - gesture.downAt;
  gesture.heldMs = heldMs;
  if (cancel) {
    holdGesture = null;
    $("voice").dataset.hold = "false";
    cancelTurn();
    setPhase("ready");
    renderFeedback();
    return;
  }
  if (phase === "opening") return;
  holdGesture = null;
  $("voice").dataset.hold = "false";
  if (phase === "listening") {
    if (heldMs >= HOLD_MIN_MS) {
      stopRecording(recording);
    } else {
      setPhase("listening");
    }
  }
}

function playSampleAudio(url, signal) {
  sampleAudio.src = url;
  return new Promise(resolve => {
    const finish = () => {
      sampleAudio.removeEventListener("ended", finish);
      sampleAudio.removeEventListener("error", finish);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    if (signal.aborted) {
      finish();
      return;
    }
    sampleAudio.addEventListener("ended", finish);
    sampleAudio.addEventListener("error", finish);
    signal.addEventListener("abort", finish, { once: true });
    sampleAudio.play().catch(finish);
  });
}

async function trySample() {
  if (phase !== "ready" || !picker.value) return;
  const choice = picker.selectedIndex;
  const language = picker.selectedOptions[0].dataset.language;
  const url = `/audio/sample-${picker.value}.wav`;
  promptAudio.pause();
  stopSpeaking();
  notice = "";
  heard = { text: "", sample: true };
  setPhase("sample");
  renderFeedback();
  const accepted = await submitTurn(async signal => {
    const playback = playSampleAudio(url, signal).then(() => {
      if (!signal.aborted) setPhase("processing");
    });
    if (hostedMode && HOSTED_SAMPLES[picker.value]) {
      await playback;
      return HOSTED_SAMPLES[picker.value];
    }
    const recognized = fetch(url, { signal }).then(async response => {
      if (!response.ok) throw new Error("bad_audio");
      return recognize(await response.blob(), language, signal);
    });
    const [transcript] = await Promise.all([recognized, playback]);
    return transcript;
  }, { sample: true });
  if (accepted && choice + 1 < picker.length) picker.selectedIndex = choice + 1;
}

document.querySelectorAll("[data-problem]").forEach(button => {
  button.addEventListener("click", event => {
    if (event.detail) button.blur();
    const index = Number(button.dataset.problem);
    if (PROBLEMS[index] !== problem) setProblem(index, true);
  });
});

$("ui-lang").addEventListener("click", event => {
  if (event.detail) $("ui-lang").blur();
  uiLang = uiLang === "hi" ? "en" : "hi";
  setPhase(phase);
  render();
});

$("live-chat-btn").addEventListener("click", event => {
  if (event.detail) $("live-chat-btn").blur();
  if (problem.challenge) return;
  if (liveChat) {
    cancelTurn();
    setPhase("ready");
    renderFeedback();
    return;
  }
  liveChat = true;
  $("auto-stop").checked = true;
  $("voice-replies").checked = true;
  updateLiveChatButton();
  if (phase === "ready") void capture();
});

$("hint-btn").addEventListener("click", event => {
  if (event.detail) $("hint-btn").blur();
  if (phase !== "ready" || problem.challenge) return;
  const hintAsk = uiLang === "en"
    ? "Give me a short hint for how to solve this step by step."
    : "इस सवाल को आसान तरीके से कैसे हल करें? छोटा हिंट दो।";
  promptAudio.pause();
  stopSpeaking();
  notice = "";
  setPhase("processing");
  renderFeedback();
  void submitTurn(() => hintAsk, { written: true });
});

$("open-studio-from-paper").addEventListener("click", event => {
  if (event.detail) $("open-studio-from-paper").blur();
  const studioIndex = PROBLEMS.findIndex(p => p.free);
  if (studioIndex >= 0) setProblem(studioIndex, false);
});

mic.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  suppressNextMicClickUntil = performance.now() + 500;
  try { mic.setPointerCapture(event.pointerId); } catch {}
  beginHold("pointer", event.pointerId);
});
mic.addEventListener("contextmenu", event => event.preventDefault());
window.addEventListener("pointerup", () => {
  if (holdGesture?.type === "pointer") endHold("pointer", false);
});
window.addEventListener("pointercancel", () => {
  if (holdGesture?.type === "pointer") endHold("pointer", true);
});
mic.addEventListener("click", () => {
  if (performance.now() < suppressNextMicClickUntil) return;
  void capture();
});
$("cancel-turn").addEventListener("click", () => {
  cancelTurn();
  notice = "";
  if (!heard?.before) heard = null;
  setPhase("ready");
  renderFeedback();
});

$("written-turn").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    const targetBtn = !$("append-text").hidden ? $("append-text") : $("apply-text");
    $("text-turn").requestSubmit(targetBtn);
  }
});

$("text-turn").addEventListener("submit", event => {
  event.preventDefault();
  const text = $("written-turn").value.trim();
  if (!text || phase !== "ready" || problem.challenge) return;
  promptAudio.pause();
  stopSpeaking();
  const before = event.submitter?.id === "append-text" ? state : heard?.before ?? state;
  notice = "";
  setPhase("processing");
  renderFeedback();
  void submitTurn(() => text, { before, written: true });
});

$("undo").addEventListener("click", event => {
  if (event.detail) $("undo").blur();
  if (phase !== "ready" || !undoStack.length) return;
  promptAudio.pause();
  stopSpeaking();
  notice = "";
  state = undoStack.pop();
  heard = null;
  render();
});

$("sample-play").addEventListener("click", trySample);
$("replay").addEventListener("click", () => playPrompt(problem.free ? null : problem.id, $("question").textContent));
$("replay-followup").addEventListener("click", () => playPrompt(state.prompt?.audio, state.prompt?.text));
$("replay-coach").addEventListener("click", () => speakText(state.coach?.text));
$("reset").addEventListener("click", event => {
  if (event.detail) $("reset").blur();
  setProblem(PROBLEMS.indexOf(problem));
});

window.addEventListener("keydown", event => {
  if (event.code === "Escape" && (liveChat || holdGesture || phase !== "ready")) {
    cancelTurn();
    setPhase("ready");
    renderFeedback();
    return;
  }
  if (event.code !== "Space" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  const tag = document.activeElement?.tagName;
  if (["TEXTAREA", "INPUT", "SELECT", "A", "SUMMARY"].includes(tag)) return;
  if (tag === "BUTTON" && document.activeElement !== mic) return;
  if (!problem.challenge && ["ready", "listening", "speaking"].includes(phase)) {
    event.preventDefault();
    beginHold("space");
  }
});

window.addEventListener("keyup", event => {
  if (event.code === "Space" && holdGesture?.type === "space") {
    event.preventDefault();
    endHold("space", false);
  }
});

window.addEventListener("blur", () => {
  if (holdGesture) endHold(holdGesture.type, false);
});

window.addEventListener("pagehide", () => {
  cancelTurn();
  if (!heard?.before) heard = null;
  setPhase("ready");
  renderFeedback();
});

setProblem(0, true);
void pollStatus();

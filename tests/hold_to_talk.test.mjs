import { test, before, after } from "node:test";
import assert from "node:assert/strict";

let fakeNow = 1000;
const origPerf = globalThis.performance;
const activeTimeouts = new Set();
const activeIntervals = new Set();
const origSetTimeout = globalThis.setTimeout;
const origClearTimeout = globalThis.clearTimeout;
const origSetInterval = globalThis.setInterval;
const origClearInterval = globalThis.clearInterval;

class MockEvent {
  constructor(type, props = {}) {
    this.type = type;
    Object.assign(this, props);
    this.defaultPrevented = false;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
}

class MockElement {
  constructor(tagName = "DIV", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = { setProperty() {} };
    this.classList = {
      _set: new Set(),
      toggle: (name, force) => {
        if (force === undefined) {
          if (this.classList._set.has(name)) this.classList._set.delete(name);
          else this.classList._set.add(name);
        } else if (force) {
          this.classList._set.add(name);
        } else {
          this.classList._set.delete(name);
        }
      },
      add: (...names) => names.forEach(n => this.classList._set.add(n)),
      remove: (...names) => names.forEach(n => this.classList._set.delete(n)),
      contains: name => this.classList._set.has(name),
    };
    this.children = [];
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.open = false;
    this.value = "";
    this.placeholder = "";
    this.textContent = "";
    this.innerHTML = "";
    this.className = "";
    this.pointerCaptures = [];
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  removeAttribute(k) { this.attributes.delete(k); }
  addEventListener(type, fn, opts = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ fn, once: Boolean(opts?.once) });
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(type, list.filter(item => item.fn !== fn));
  }
  dispatchEvent(event) {
    const list = [...(this.listeners.get(event.type) || [])];
    for (const item of list) {
      if (item.once) this.removeEventListener(event.type, item.fn);
      item.fn.call(this, event);
    }
    return !event.defaultPrevented;
  }
  setPointerCapture(pointerId) { this.pointerCaptures.push(pointerId); }
  focus() { mockDocument.activeElement = this; }
  blur() { if (mockDocument.activeElement === this) mockDocument.activeElement = mockDocument.body; }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  reset() { this.value = ""; }
  requestSubmit(submitter) {
    const ev = new MockEvent("submit", { submitter });
    this.dispatchEvent(ev);
  }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  click() {
    if (this.disabled) return;
    this.dispatchEvent(new MockEvent("click", { button: 0 }));
  }
}

const elements = new Map();
function makeEl(id, tagName = "DIV", extra = {}) {
  const el = new MockElement(tagName, id);
  Object.assign(el, extra);
  elements.set(id, el);
  return el;
}

const KNOWN_IDS = [
  ["mic", "BUTTON"],
  ["sample-picker", "SELECT", { value: "round", selectedIndex: 0, length: 2, selectedOptions: [{ dataset: { language: "hi" } }], options: [{ value: "round" }, { value: "chai" }] }],
  ["engine-status", "DIV"],
  ["engine-status-text", "SPAN"],
  ["ui-lang", "BUTTON"],
  ["title", "H1"],
  ["question", "P"],
  ["hint-btn", "BUTTON"],
  ["hint-label", "SPAN"],
  ["replay", "BUTTON"],
  ["replay-label", "SPAN"],
  ["desk", "SECTION"],
  ["printed-prices", "DIV"],
  ["desk-label-text", "SPAN"],
  ["objects", "DIV"],
  ["workspace-title", "H2"],
  ["undo", "BUTTON"],
  ["undo-label", "SPAN"],
  ["reset", "BUTTON"],
  ["reset-label", "SPAN"],
  ["summary-strip", "DIV"],
  ["studio-starters", "DIV"],
  ["starters-title", "H3"],
  ["starter-chips", "DIV"],
  ["work", "DIV"],
  ["voice", "SECTION"],
  ["voice-title", "H2"],
  ["phase-label", "P"],
  ["phase-help", "P"],
  ["voice-bars", "DIV"],
  ["level-meter", "DIV"],
  ["level-fill", "DIV"],
  ["recording-time", "SPAN"],
  ["cancel-turn", "BUTTON"],
  ["live-chat-btn", "BUTTON"],
  ["live-chat-label", "SPAN"],
  ["auto-stop", "INPUT", { checked: true }],
  ["voice-replies", "INPUT", { checked: true }],
  ["auto-stop-label", "SPAN"],
  ["voice-replies-label", "SPAN"],
  ["coach", "DIV"],
  ["coach-tag", "SPAN"],
  ["replay-coach", "BUTTON"],
  ["coach-text", "P"],
  ["feedback", "DIV"],
  ["feedback-text", "P"],
  ["replay-followup", "BUTTON"],
  ["heard", "DIV"],
  ["heard-label", "SPAN"],
  ["transcript", "P"],
  ["input-source", "SPAN"],
  ["text-entry", "DETAILS"],
  ["text-entry-label", "SUMMARY"],
  ["text-turn", "FORM"],
  ["written-label", "LABEL"],
  ["written-turn", "TEXTAREA"],
  ["apply-text", "BUTTON"],
  ["append-text", "BUTTON"],
  ["sample", "DETAILS"],
  ["sample-summary", "SUMMARY"],
  ["sample-label", "LABEL"],
  ["sample-play", "BUTTON"],
  ["sample-play-label", "SPAN"],
  ["sample-credit", "P"],
  ["language", "SELECT", { value: "auto" }],
  ["speech-lang-label", "LABEL"],
  ["reply-voice-label", "LABEL"],
  ["reply-voice", "SELECT", { value: "female", options: [{ textContent: "" }, { textContent: "" }] }],
  ["paper-prompt", "DIV"],
  ["paper-prompt-title", "H3"],
  ["paper-prompt-body", "P"],
  ["open-studio-from-paper", "BUTTON"],
];

for (const [id, tag, extra] of KNOWN_IDS) makeEl(id, tag, extra);

const problemButtons = [0, 1, 2, 3].map(idx => {
  const b = new MockElement("BUTTON");
  b.dataset.problem = String(idx);
  return b;
});
const voiceBarSpans = [0, 1, 2, 3, 4].map(() => new MockElement("SPAN"));
const lessonNav = new MockElement("NAV");

const bodyEl = new MockElement("BODY");
const mockDocument = {
  documentElement: new MockElement("HTML"),
  body: bodyEl,
  activeElement: bodyEl,
  getElementById(id) {
    if (!elements.has(id)) makeEl(id, "DIV");
    return elements.get(id);
  },
  createElement(tag) {
    return new MockElement(tag);
  },
  querySelector(selector) {
    if (selector === ".lesson-nav") return lessonNav;
    return null;
  },
  querySelectorAll(selector) {
    if (selector === "[data-problem]") return problemButtons;
    if (selector === "#voice-bars span") return voiceBarSpans;
    return [];
  },
};

const windowListeners = new Map();
const mockWindow = {
  addEventListener(type, fn, opts = {}) {
    if (!windowListeners.has(type)) windowListeners.set(type, []);
    windowListeners.get(type).push({ fn, once: Boolean(opts?.once) });
  },
  removeEventListener(type, fn) {
    const list = windowListeners.get(type);
    if (!list) return;
    windowListeners.set(type, list.filter(item => item.fn !== fn));
  },
  dispatchEvent(event) {
    const list = [...(windowListeners.get(event.type) || [])];
    for (const item of list) {
      if (item.once) this.removeEventListener(event.type, item.fn);
      item.fn.call(this, event);
    }
    return !event.defaultPrevented;
  },
  speechSynthesis: {
    cancelled: 0,
    cancel() { this.cancelled++; },
    getVoices() { return []; },
    speak() {},
  },
};

const audioInstances = [];
class MockAudio {
  constructor() {
    this.listeners = new Map();
    this.src = "";
    this.paused = false;
    this.currentTime = 0;
    this.holdPlayback = false;
    audioInstances.push(this);
  }
  addEventListener(type, fn, opts = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ fn, once: Boolean(opts?.once) });
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(type, list.filter(item => item.fn !== fn));
  }
  dispatchEvent(event) {
    const list = [...(this.listeners.get(event.type) || [])];
    for (const item of list) {
      if (item.once) this.removeEventListener(event.type, item.fn);
      item.fn.call(this, event);
    }
  }
  pause() {
    this.paused = true;
  }
  load() {}
  play() {
    this.paused = false;
    if (!this.holdPlayback) {
      queueMicrotask(() => this.dispatchEvent(new MockEvent("ended")));
    }
    return Promise.resolve();
  }
}

let currentSampleByte = 128; // 128 => digital silence; 175 => ~0.367 rms speech
let getUserMediaCalls = 0;
let pendingStreamResolver = null;
const createdTracks = [];
const recorderInstances = [];

class MockTrack {
  constructor() {
    this.readyState = "live";
    this.stopped = false;
    this.listeners = new Map();
    createdTracks.push(this);
  }
  stop() {
    this.stopped = true;
    this.readyState = "ended";
  }
  addEventListener(type, fn, opts = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ fn, once: Boolean(opts?.once) });
  }
  removeEventListener() {}
}

class MockStream {
  constructor() {
    this.tracks = [new MockTrack()];
  }
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks; }
}

class MockMediaRecorder {
  constructor(stream) {
    this.stream = stream;
    this.state = "inactive";
    this.mimeType = "audio/webm";
    this.listeners = new Map();
    recorderInstances.push(this);
  }
  addEventListener(type, fn, opts = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ fn, once: Boolean(opts?.once) });
  }
  dispatchEvent(event) {
    const list = [...(this.listeners.get(event.type) || [])];
    for (const item of list) {
      if (item.once) this.listeners.set(event.type, list.filter(x => x !== item));
      item.fn.call(this, event);
    }
  }
  start() {
    this.state = "recording";
  }
  stop() {
    if (this.state !== "recording") return;
    this.state = "inactive";
    queueMicrotask(() => {
      this.dispatchEvent(new MockEvent("dataavailable", {
        data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" }),
      }));
      this.dispatchEvent(new MockEvent("stop"));
    });
  }
}

class MockAudioContext {
  createMediaStreamSource() { return { connect() {} }; }
  createAnalyser() {
    return {
      fftSize: 512,
      getByteTimeDomainData(arr) {
        arr.fill(currentSampleByte);
      },
    };
  }
  close() {}
}

const fetchCalls = [];
let hearHandler = async () => ({
  transcript: "मैंने हर कॉपी 100 की मान ली",
});
let interpretHandler = null;
let holdSpeakResponse = false;

async function flush(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await new Promise(resolve => origSetTimeout(resolve, 0));
  }
}

async function waitFor(predicate, label = "condition", timeoutMs = 1500) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for ${label} (phase=${elements.get("voice").dataset.phase}, hold=${elements.get("voice").dataset.hold})`);
    }
    await new Promise(resolve => origSetTimeout(resolve, 10));
  }
}

before(async () => {
  globalThis.setTimeout = (fn, ms, ...args) => {
    const id = origSetTimeout((...a) => {
      activeTimeouts.delete(id);
      fn(...a);
    }, ms, ...args);
    activeTimeouts.add(id);
    return id;
  };
  globalThis.clearTimeout = id => {
    activeTimeouts.delete(id);
    origClearTimeout(id);
  };
  globalThis.setInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, ms, ...args);
    activeIntervals.add(id);
    return id;
  };
  globalThis.clearInterval = id => {
    activeIntervals.delete(id);
    origClearInterval(id);
  };
  Object.defineProperty(globalThis, "performance", {
    configurable: true,
    value: { now: () => fakeNow },
  });

  globalThis.document = mockDocument;
  globalThis.window = mockWindow;
  globalThis.Audio = MockAudio;
  globalThis.MediaRecorder = MockMediaRecorder;
  globalThis.AudioContext = MockAudioContext;
  mockWindow.MediaRecorder = MockMediaRecorder;
  mockWindow.AudioContext = MockAudioContext;
  globalThis.SpeechSynthesisUtterance = class SpeechSynthesisUtterance {
    constructor(text) { this.text = text; }
  };
  if (!globalThis.URL.createObjectURL) globalThis.URL.createObjectURL = () => "blob:mock-tts";
  if (!globalThis.URL.revokeObjectURL) globalThis.URL.revokeObjectURL = () => {};

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => {
          getUserMediaCalls++;
          if (pendingStreamResolver) {
            return await new Promise(resolve => { pendingStreamResolver = () => resolve(new MockStream()); });
          }
          return new MockStream();
        },
      },
    },
  });

  globalThis.fetch = async (url, opts = {}) => {
    fetchCalls.push({ url, method: opts.method || "GET" });
    if (url === "/api/status") {
      return new Response(JSON.stringify({ ready: true, whisper: true, meaning: true, tts: true, metal: true }), { status: 200 });
    }
    if (url.startsWith("/api/hear")) {
      const payload = await hearHandler();
      return new Response(JSON.stringify(payload), { status: 200 });
    }
    if (url === "/api/interpret") {
      if (interpretHandler) {
        return new Response(JSON.stringify(await interpretHandler()), { status: 200 });
      }
      // Trigger clean local semantic/regex parser fallback inside web/interpret.mjs
      return new Response(JSON.stringify({ error: "offline_test" }), { status: 503 });
    }
    if (url === "/api/speak") {
      if (holdSpeakResponse && audioInstances[2]) {
        audioInstances[2].holdPlayback = true;
      }
      return new Response(new Uint8Array([82, 73, 70, 70]), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  await import("../web/app.js");
  await flush();
});

after(() => {
  for (const id of activeTimeouts) origClearTimeout(id);
  for (const id of activeIntervals) origClearInterval(id);
  activeTimeouts.clear();
  activeIntervals.clear();
  Object.defineProperty(globalThis, "performance", {
    configurable: true,
    value: origPerf,
  });
});

test("pointer Hold-to-Talk stays listening through silence, submits immediately on pointerup outside mic, and suppresses late click", async () => {
  const voice = elements.get("voice");
  const mic = elements.get("mic");
  const hearCountBefore = fetchCalls.filter(c => c.url.startsWith("/api/hear")).length;

  assert.equal(voice.dataset.phase, "ready");
  assert.equal(elements.get("phase-label").textContent, "दबाकर बोलें");

  fakeNow = 2000;
  currentSampleByte = 129; // Quiet ambient room during first 280ms noise calibration
  mic.dispatchEvent(new MockEvent("pointerdown", { pointerType: "mouse", button: 0, pointerId: 7 }));
  await waitFor(() => voice.dataset.phase === "listening", "pointerdown listening");

  assert.equal(voice.dataset.hold, "true");
  assert.equal(elements.get("phase-label").textContent, "दबाकर बोल रहे हैं…");
  assert.deepEqual(mic.pointerCaptures.at(-1), 7);

  // Calibrate noise floor (< 280ms), then speak, then stay silent > 1950ms while STILL holding — must stay listening!
  await new Promise(r => origSetTimeout(r, 90));
  currentSampleByte = 175;
  fakeNow = 2350;
  await new Promise(r => origSetTimeout(r, 90));
  fakeNow = 2600;
  await new Promise(r => origSetTimeout(r, 170));
  currentSampleByte = 128;
  fakeNow = 4600; // > 2000ms of silence after speech
  await new Promise(r => origSetTimeout(r, 100));
  assert.equal(voice.dataset.phase, "listening");
  assert.equal(voice.dataset.hold, "true");

  // Release pointer outside mic button (>500ms after pointerdown) -> must immediately stop & submit.
  mockWindow.dispatchEvent(new MockEvent("pointerup"));
  // Browser emits synthetic click immediately after pointerup even after long holds:
  fakeNow = 4605;
  mic.dispatchEvent(new MockEvent("click", { button: 0 }));

  await waitFor(() => voice.dataset.phase === "ready", "turn completion");
  const hearCountAfter = fetchCalls.filter(c => c.url.startsWith("/api/hear")).length;
  assert.equal(hearCountAfter, hearCountBefore + 1);
  assert.equal(voice.dataset.hold, "false");
  assert.match(elements.get("transcript").textContent, /100/);
  assert.equal(getUserMediaCalls, 1);
});

test("Space hold works from document body and focused mic button and reuses warm microphone stream", async () => {
  const voice = elements.get("voice");
  const mic = elements.get("mic");
  const hearCountBefore = fetchCalls.filter(c => c.url.startsWith("/api/hear")).length;

  // Turn 1: Space while document.body is active
  mockDocument.activeElement = mockDocument.body;
  fakeNow = 6000;
  const downEv = new MockEvent("keydown", { code: "Space" });
  mockWindow.dispatchEvent(downEv);
  assert.equal(downEv.defaultPrevented, true);
  await waitFor(() => voice.dataset.phase === "listening", "space down listening");
  assert.equal(voice.dataset.hold, "true");

  // Space autorepeat must be ignored
  fakeNow = 6150;
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Space", repeat: true }));
  assert.equal(voice.dataset.phase, "listening");

  fakeNow = 6500; // 500ms hold
  mockWindow.dispatchEvent(new MockEvent("keyup", { code: "Space" }));
  await waitFor(() => voice.dataset.phase === "ready", "space turn 1 ready");

  // Turn 2: Space while #mic button itself is focused (+ synthetic trailing click check)
  mic.focus();
  fakeNow = 8000;
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Space" }));
  await waitFor(() => voice.dataset.phase === "listening", "focused mic space hold");
  fakeNow = 8400;
  mockWindow.dispatchEvent(new MockEvent("keyup", { code: "Space" }));
  fakeNow = 8405;
  mic.dispatchEvent(new MockEvent("click", { button: 0 }));
  await waitFor(() => voice.dataset.phase === "ready", "space turn 2 ready");

  assert.equal(fetchCalls.filter(c => c.url.startsWith("/api/hear")).length, hearCountBefore + 2);
  // Warm stream cache must reuse the original stream across all 3 turns!
  assert.equal(getUserMediaCalls, 1);
  mockDocument.activeElement = mockDocument.body;
});

test("Quick tap (< 260ms) enters hands-free listening with VAD auto-stop and can toggle UI to English", async () => {
  const voice = elements.get("voice");
  const mic = elements.get("mic");
  const hearCountBefore = fetchCalls.filter(c => c.url.startsWith("/api/hear")).length;

  // Toggle UI to English to verify bilingual Hold-to-Talk strings too
  elements.get("ui-lang").click();
  assert.equal(elements.get("phase-label").textContent, "Hold to talk");

  fakeNow = 10000;
  currentSampleByte = 129; // Quiet ambient room during first 280ms calibration
  mic.dispatchEvent(new MockEvent("pointerdown", { pointerType: "mouse", button: 0, pointerId: 9 }));
  await waitFor(() => voice.dataset.phase === "listening", "quick tap opening");
  assert.equal(voice.dataset.hold, "true");
  assert.equal(elements.get("phase-label").textContent, "Hold & speak…");

  // Release after 90ms (< 260ms) -> stays listening in hands-free mode
  fakeNow = 10090;
  mockWindow.dispatchEvent(new MockEvent("pointerup"));
  fakeNow = 10095;
  mic.dispatchEvent(new MockEvent("click", { button: 0 }));

  assert.equal(voice.dataset.phase, "listening");
  assert.equal(voice.dataset.hold, "false");
  assert.equal(elements.get("phase-label").textContent, "Listening…");

  // Sample ambient noise floor during <280ms, then speak >=210ms, then pause >1250ms -> VAD auto-stop submits!
  await new Promise(r => origSetTimeout(r, 90));
  currentSampleByte = 175;
  fakeNow = 10350;
  await new Promise(r => origSetTimeout(r, 90));
  fakeNow = 10550; // >= 210ms cumulative speech (3+ meter ticks)
  await new Promise(r => origSetTimeout(r, 170));
  currentSampleByte = 128;
  fakeNow = 12100; // > 1250ms silence after lastSpeechAt
  await new Promise(r => origSetTimeout(r, 100));

  await waitFor(() => voice.dataset.phase === "ready", "hands-free VAD submit");
  assert.equal(fetchCalls.filter(c => c.url.startsWith("/api/hear")).length, hearCountBefore + 1);
  // Restore Hindi UI
  elements.get("ui-lang").click();
  assert.equal(elements.get("phase-label").textContent, "दबाकर बोलें");
});

test("Early release during opening honors actual hold duration, Escape cancels, blur releases, and hold barges in over speaking", async () => {
  const voice = elements.get("voice");
  const mic = elements.get("mic");
  const hearCountBefore = fetchCalls.filter(c => c.url.startsWith("/api/hear")).length;

  // Force next getUserMedia call to stay pending cleanly (invalidate cached tracks first via cancel/reset)
  elements.get("reset").click();
  await flush();

  // Case 1: Slow mic opening + long hold released BEFORE permission resolves (>= 260ms actual hold) -> warms stream & stays ready
  const origGetUserMedia = navigator.mediaDevices.getUserMedia;
  let manualResolve = null;
  navigator.mediaDevices.getUserMedia = async () => {
    getUserMediaCalls++;
    return await new Promise(resolve => { manualResolve = () => resolve(new MockStream()); });
  };

  fakeNow = 15000;
  mic.dispatchEvent(new MockEvent("pointerdown", { pointerType: "mouse", button: 0, pointerId: 11 }));
  assert.equal(voice.dataset.phase, "opening");
  fakeNow = 15400; // Held 400ms before releasing while still opening
  mockWindow.dispatchEvent(new MockEvent("pointerup"));
  manualResolve();
  await waitFor(() => voice.dataset.phase === "ready", "warm ready after opening release");
  assert.match(elements.get("feedback-text").textContent, /माइक तैयार/);

  // Case 2: Clear warm stream so getUserMedia must open again; slow opening (>260ms wall wait) + QUICK 70ms tap released early -> stays hands-free listening!
  elements.get("reset").click();
  await flush();
  fakeNow = 17000;
  mic.dispatchEvent(new MockEvent("pointerdown", { pointerType: "mouse", button: 0, pointerId: 12 }));
  assert.equal(voice.dataset.phase, "opening");
  fakeNow = 17070; // 70ms quick tap!
  mockWindow.dispatchEvent(new MockEvent("pointerup"));
  fakeNow = 17450; // Permission prompt took 450ms! Must still honor 70ms actual hold duration.
  manualResolve();
  await waitFor(() => voice.dataset.phase === "listening", "quick tap stays listening after slow permission");
  assert.equal(voice.dataset.hold, "false");

  // Escape cancels clean back to ready
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Escape" }));
  assert.equal(voice.dataset.phase, "ready");
  navigator.mediaDevices.getUserMedia = origGetUserMedia;

  // Case 3: window.blur during Space hold cleanly ends hold and submits
  fakeNow = 20000;
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Space" }));
  await waitFor(() => voice.dataset.phase === "listening", "blur test listening");
  fakeNow = 20500;
  mockWindow.dispatchEvent(new MockEvent("blur"));
  await waitFor(() => voice.dataset.phase === "ready", "blur submit completes");
  assert.equal(fetchCalls.filter(c => c.url.startsWith("/api/hear")).length, hearCountBefore + 1);

  // Case 4: Barge-in from AI speaking state during Live Chat when pressing & holding Space
  elements.get("reset").click();
  await flush();
  const prevHear = hearHandler;
  hearHandler = async () => ({ transcript: "इस सवाल का छोटा हिंट बताओ" });
  interpretHandler = async () => ({
    kind: "coach",
    reply: "हर कॉपी को 100 रुपये मानकर पहले जोड़ो!",
  });
  holdSpeakResponse = true;
  audioInstances.forEach(a => { a.holdPlayback = true; });
  fakeNow = 23000;
  currentSampleByte = 129;
  elements.get("live-chat-btn").click();
  await waitFor(() => voice.dataset.phase === "listening", "live chat listening before AI reply");
  await new Promise(r => origSetTimeout(r, 90));
  currentSampleByte = 175;
  fakeNow = 23350;
  await new Promise(r => origSetTimeout(r, 260)); // >= 3 ticks (210ms+) so heardSpeech latches reliably
  fakeNow = 23650;
  currentSampleByte = 128;
  await new Promise(r => origSetTimeout(r, 90));
  fakeNow = 24900; // >1150ms live chat pause
  await waitFor(() => voice.dataset.phase === "speaking", "entered AI speaking phase");

  // User presses & holds Space mid-sentence -> interrupts AI speech immediately and starts hold listening!
  fakeNow = 25100;
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Space" }));
  await waitFor(() => voice.dataset.phase === "listening", "barge-in interrupted speech into listening");
  assert.equal(voice.dataset.hold, "true");

  hearHandler = prevHear;
  interpretHandler = null;
  holdSpeakResponse = false;
  audioInstances.forEach(a => { a.holdPlayback = false; });
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Escape" }));
  assert.equal(voice.dataset.phase, "ready");
});

test("Clicking a lesson tab with mouse blurs focus so Space Hold-to-Talk starts immediately", async () => {
  const voice = elements.get("voice");
  const studioBtn = problemButtons[3];
  studioBtn.focus();
  assert.equal(mockDocument.activeElement, studioBtn);
  studioBtn.dispatchEvent(new MockEvent("click", { detail: 1 }));
  assert.notEqual(mockDocument.activeElement, studioBtn);

  fakeNow = 28000;
  const downEv = new MockEvent("keydown", { code: "Space" });
  mockWindow.dispatchEvent(downEv);
  assert.equal(downEv.defaultPrevented, true);
  await waitFor(() => voice.dataset.phase === "listening", "Space starts Hold-to-Talk after clicking tab");
  assert.equal(voice.dataset.hold, "true");
  mockWindow.dispatchEvent(new MockEvent("keydown", { code: "Escape" }));
  assert.equal(voice.dataset.phase, "ready");
});

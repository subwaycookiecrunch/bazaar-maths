# Bazaar Maths

Bazaar Maths is a voice-first mental maths notebook and bazaar calculator for Hindi, Hinglish, and English speakers. It was built for Scaler x Wispr Flow's Build for Bharat hackathon.

Instead of forcing kids or everyday shopkeepers to type strict formulas, the app listens to how people naturally think out loud (`"har copy 100 ki maan lo"`, `"4 samosa 15 each aur 2 chai 10 ki, 100 diya"`, `"50 rupay ka discount leke 40 aur add kiye"`) and draws every step, item card, discount, split, and cash change live on screen.

## Quick start with Docker (one command)

Docker builds and runs the full stack locally (Whisper speech recognition, Qwen3 semantic reasoning, and the web notebook) with no API keys or external accounts required:

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080) in your browser and allow microphone access.

What the first build pulls and prepares:
- Compiles pinned CPU builds of `whisper.cpp` and `llama.cpp`.
- Downloads the two local models (`ggml-large-v3-turbo-q5_0.bin` at 574 MB and `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` at 2.50 GB, about 3.1 GB total).
- Budget around 15 GB of free disk space for image layers and 8 GB RAM for the container. Subsequent runs via `docker compose up` start offline from the cached image.

## Faster local run on Apple Silicon (Metal GPU)

If you are on an M-series Mac with Python 3, FFmpeg, CMake, and Xcode Command Line Tools installed, you can run directly on Apple Metal for sub-second voice turnaround:

```sh
sh scripts/run-macos.sh
```

Then open [http://localhost:8080](http://localhost:8080). If port 8080 is busy, pass `BAZAAR_PORT=8082`. If Kokoro ONNX voice assets are present (see [scripts/tts_server.py](scripts/tts_server.py)), the Mac launcher also enables neural Hindi/English voice replies alongside browser speech fallback.

## Using the app

- **Hold-to-Talk:** Press and hold `Space` or the microphone button while you speak, then release to process immediately with no post-speech silence wait. A 20-second warm microphone stream prevents first-syllable clipping on follow-up turns.
- **Hands-free quick tap & Live Chat:** A quick tap (`< 260 ms`) switches to hands-free listening with automatic pause detection. Toggle **Live Chat** for continuous voice back-and-forth, or press/hold `Space` or the mic button mid-reply for instant barge-in.
- **Guided problems and Open Studio:** Practice structured word problems (`Notebooks Rs 98`, `Pencils Rs 49`, `On Paper`) or open **Open Studio** for freeform shopping carts, fixed or percentage discounts, bill splitting among friends, live count/price corrections, and inline word editing.
- **No microphone available:** Open the typed step panel (`Type your step`) or run any pre-recorded clip under **Try a sample recording**.

## How it works

1. **Speech to text ([server.py](server.py)):** Browser `MediaRecorder` streams audio to `POST /api/hear`, where FFmpeg resamples in memory, trims silence without cutting mid-sentence pauses, runs `whisper.cpp`, and retries once on decoder repeat loops.
2. **Fast deterministic parser + grounded LLM ([web/numbers.mjs](web/numbers.mjs), [web/lesson.mjs](web/lesson.mjs), [web/interpret.mjs](web/interpret.mjs), [intent.py](intent.py)):** Explicit calculations, multi-clause chains, and unit-rate baskets resolve immediately in the browser in milliseconds. Ambiguous casual phrasing routes to local `Qwen3-4B-Instruct` via GBNF grammar-constrained JSON, and both Python and JS verify every operand and reply number against what the user actually spoke.
3. **Spoken coaching ([scripts/tts_server.py](scripts/tts_server.py), [web/app.js](web/app.js)):** Normalizes rupees, decimals, and common Hinglish words for local Kokoro-82M synthesis (`/api/speak`), falling back cleanly to browser `speechSynthesis` when Kokoro is not running.

## Deploying the web client on Vercel

Because Vercel's serverless runtime cannot run native `whisper.cpp` / `llama.cpp` binaries or 3 GB of model weights, [vercel.json](vercel.json) publishes the static frontend (`web/`). When hosted without the Python backend, the UI detects static mode automatically, keeps Open Studio and all lesson math working client-side, plays sample recordings with their reference transcripts, and uses browser Web Speech API / `speechSynthesis` where supported. For full offline Whisper + Qwen3 accuracy, use the Docker setup above.

## Tests

Run all JavaScript logic and Hold-to-Talk state-machine tests, Python unit tests, and live audio end-to-end checks:

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test*.py'
python3 tests/audio_check.py
```

See [CREDITS.md](CREDITS.md) for model hashes, fonts, and audio attribution, and [submission/checklist.md](submission/checklist.md) for hackathon artifacts.

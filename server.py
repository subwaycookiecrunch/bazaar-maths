"""Same-origin static hosting and bounded, in-memory audio recognition."""
import array
import io
import json
import math
import os
import signal
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
import wave
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import intent

WEB = Path(__file__).resolve().parent / "web"
TTS_SCRIPT = Path(__file__).resolve().parent / "scripts" / "tts_server.py"
WHISPER_PORT = int(os.getenv("BAZAAR_WHISPER_PORT", "8081"))
WHISPER = f"http://127.0.0.1:{WHISPER_PORT}"
TTS_PORT = int(os.getenv("BAZAAR_TTS_PORT", "8086"))
TTS_URL = f"http://127.0.0.1:{TTS_PORT}"
USE_METAL = os.getenv("BAZAAR_METAL") == "1"
MAX_BYTES = 4 * 1024 * 1024
MAX_SECONDS = 30
SAMPLE_RATE = 16000
INFERENCE = threading.BoundedSemaphore(1)
INTERPRETING = threading.BoundedSemaphore(1)
SPEAKING = threading.BoundedSemaphore(1)

WHISPER_PROMPTS = {
    "hi": "मैंने चार कॉपियाँ सौ रुपये की मान ली और फिर पंद्रह प्रतिशत की छूट ली। हाँ यार चार समोसे पंद्रह के और दो चाय दस की ले ली और सौ रुपये दिए।",
    "en": "I bought four notebooks at 100 rupees each, took a 15 percent discount, and paid 500 rupees altogether.",
    "auto": "हाँ यार मैंने चार समोसे पंद्रह के और दो चाय दस की ले ली और सौ रुपये दिए। har copy 100 rupay ki thi aur 15 percent discount ke baad bill bana. I bought 3 burgers at 60 each and paid 200.",
}


def prepare_pcm(frames):
    samples = array.array("h", frames)
    if len(samples) < SAMPLE_RATE // 5:
        return None
    window_size = SAMPLE_RATE // 20
    levels = []
    for start in range(0, len(samples), window_size):
        window = samples[start:start + window_size]
        levels.append(math.sqrt(sum(sample * sample for sample in window) / len(window)))
    sorted_levels = sorted(levels)
    noise_floor = sorted_levels[0]
    gate = max(25, min(115, 3 * noise_floor))
    active = [index for index, level in enumerate(levels) if level > gate]
    if len(active) < 3:
        return None

    # Remove dead air at the edges while leaving every mid-sentence pause intact.
    padding = 7
    first = active[0] - padding if active[0] > padding * 2 else 0
    last = active[-1] + padding + 1 if len(levels) - active[-1] > padding * 2 else len(levels)
    samples = samples[first * window_size:last * window_size]
    loud_level = sorted_levels[max(0, len(levels) - max(1, len(active) // 4))]
    if loud_level < 300:
        peak = max(abs(sample) for sample in samples)
        gain = min(6, 800 / loud_level, 31000 / peak)
        if gain > 1:
            samples = array.array("h", (round(sample * gain) for sample in samples))
    return samples.tobytes()


def decode_audio(blob):
    result = subprocess.run(
        ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
         "-protocol_whitelist", "pipe", "-i", "pipe:0", "-vn", "-t", str(MAX_SECONDS),
         "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "pipe:1"],
        input=blob, capture_output=True, timeout=10,
    )
    if result.returncode or not result.stdout:
        raise ValueError("bad_audio")
    frames = prepare_pcm(result.stdout)
    if frames is None:
        return None
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        wav.writeframes(frames)
    return output.getvalue()


def audio_context(wav):
    # Keep Metal on the model's full window. Changing compact window sizes
    # with flash attention can expose stale padded cross-attention data.
    if USE_METAL:
        return 0
    # Encoder frames represent 20 ms. Leave several seconds of padding per turn.
    seconds = max(0, (len(wav) - 44) / (2 * SAMPLE_RATE))
    return min(1500, max(384, math.ceil((seconds + 3) * 50 / 64) * 64))


def decode_speech(wav, language, timeout, alternate=False):
    boundary = uuid.uuid4().hex
    fields = {"language": language, "response_format": "json", "temperature": "0",
              "temperature_inc": "0", "audio_ctx": str(audio_context(wav))}
    prompt = WHISPER_PROMPTS.get(language)
    if prompt:
        fields["prompt"] = prompt
    if alternate:
        fields["beam_size"] = "1"
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
        for key, value in fields.items()
    ]
    parts.extend([
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="turn.wav"\r\n'
        f'Content-Type: audio/wav\r\n\r\n'.encode(),
        wav, f"\r\n--{boundary}--\r\n".encode(),
    ])
    request = urllib.request.Request(
        f"{WHISPER}/inference", data=b"".join(parts),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        try:
            data = json.load(response)
        except (UnicodeError, ValueError):
            raise RuntimeError("Invalid recognition response") from None
    if not isinstance(data, dict) or not isinstance(data.get("text"), str) or "error" in data:
        raise RuntimeError("Inference failed")
    return data["text"].strip()


def garbled(text):
    if len(text) > 4000 or text.count("\ufffd") > 1 or text and not any(char.isalnum() for char in text):
        return True
    words = [word for raw in text.casefold().split()
             if (word := raw.strip(".,!?।;:-"))]
    for size in range(1, 4):
        width = size * 4
        for start in range(len(words) - width + 1):
            if words[start:start + width] == words[start:start + size] * 4:
                return True
    return False


def recognize(wav, language):
    deadline = time.monotonic() + 62
    text = decode_speech(wav, language, timeout=62)
    if text and not garbled(text):
        return text
    remaining = deadline - time.monotonic()
    if remaining < (5 if USE_METAL else 15) or not (text or USE_METAL):
        return ""
    # An obviously failed decode gets one different search, within the same
    # request budget. Never apply a repeated-token loop to the maths workspace.
    retry = decode_speech(wav, language, timeout=remaining, alternate=True)
    return "" if garbled(retry) else retry


def port_ready(port):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1.5):
            return True
    except (OSError, urllib.error.URLError):
        return False


def prewarm_meaning(meaning):
    """Warm llama-server's KV cache once after startup so the first live turn is fast."""
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        meaning.ensure_running()
        if port_ready(intent.PORT):
            if INTERPRETING.acquire(timeout=2):
                try:
                    intent.warm_up()
                except (OSError, ValueError, RuntimeError):
                    pass
                finally:
                    INTERPRETING.release()
            return
        time.sleep(0.5)


class VoiceProcess:
    def __init__(self, command):
        self.command = command
        self.process = None
        self.lock = threading.Lock()
        self.closed = False

    def ensure_running(self):
        with self.lock:
            if not self.closed and (self.process is None or self.process.poll() is not None):
                self.process = subprocess.Popen(
                    self.command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                )

    def stop(self, close=False):
        with self.lock:
            self.closed |= close
            if self.process is not None and self.process.poll() is None:
                self.process.terminate()
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
            self.process = None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, voice, meaning, tts=None, **kwargs):
        self.voice = voice
        self.meaning = meaning
        self.tts = tts
        super().__init__(*args, **kwargs)

    def setup(self):
        self.request.settimeout(30)
        super().setup()

    def log_message(self, format, *args):
        # Avoid collecting paths or request metadata from a child's session.
        pass

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Permissions-Policy", "microphone=(self)")
        route = self.path.split("?", 1)[0]
        if route == "/" or Path(route).suffix in {".html", ".js", ".mjs", ".css"}:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def respond(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode()
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # The learner may reset the page while Whisper is finishing.
            pass

    def do_GET(self):
        if self.path == "/api/status":
            self.voice.ensure_running()
            self.meaning.ensure_running()
            if self.tts:
                self.tts.ensure_running()
            whisper_ok = port_ready(WHISPER_PORT)
            meaning_ok = port_ready(intent.PORT)
            tts_ok = bool(self.tts and port_ready(TTS_PORT))
            self.respond(200, {
                "ready": whisper_ok and meaning_ok,
                "whisper": whisper_ok,
                "meaning": meaning_ok,
                "tts": tts_ok,
                "metal": USE_METAL,
            })
            return
        if self.path != "/api/health":
            return super().do_GET()
        self.voice.ensure_running()
        self.meaning.ensure_running()
        if self.tts:
            self.tts.ensure_running()
        if port_ready(WHISPER_PORT) and port_ready(intent.PORT):
            self.respond(200, {"status": "ready"})
        else:
            self.respond(503, {"status": "warming_up"})

    def do_POST(self):
        if self.path not in ("/api/hear", "/api/hear?language=hi", "/api/hear?language=en", "/api/hear?language=auto", "/api/interpret", "/api/speak"):
            return self.respond(404, {"error": "not_found"})
        origin = self.headers.get("Origin")
        host = self.headers.get("Host")
        if origin and origin not in (f"http://{host}", f"https://{host}"):
            return self.respond(403, {"error": "origin"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if self.path == "/api/interpret":
            return self.interpret_turn(length)
        if self.path == "/api/speak":
            return self.speak_turn(length)
        if not 0 < length <= MAX_BYTES:
            return self.respond(413, {"error": "audio_size"})
        if not INFERENCE.acquire(blocking=False):
            return self.respond(503, {"error": "busy"})
        try:
            try:
                blob = self.rfile.read(length)
                if len(blob) != length:
                    raise ValueError("incomplete turn")
                wav = decode_audio(blob)
            except (ValueError, TimeoutError, subprocess.TimeoutExpired):
                return self.respond(422, {"error": "bad_audio"})
            except OSError:
                return self.respond(503, {"error": "voice_unavailable"})
            if self.path.endswith("=en"):
                language = "en"
            elif self.path.endswith("=auto"):
                language = "auto"
            else:
                language = "hi"
            try:
                if wav:
                    self.voice.ensure_running()
                transcript = recognize(wav, language) if wav else ""
                self.respond(200, {"transcript": transcript})
            except (TimeoutError, urllib.error.URLError) as error:
                if isinstance(error, TimeoutError) or isinstance(getattr(error, "reason", None), TimeoutError):
                    # A hung child holds whisper.cpp's inference mutex. The next
                    # request or health check will start a clean worker.
                    self.voice.stop()
                self.respond(503, {"error": "voice_unavailable"})
            except (OSError, RuntimeError):
                self.respond(503, {"error": "voice_unavailable"})
        finally:
            INFERENCE.release()

    def interpret_turn(self, length):
        if not 0 < length <= 32768:
            return self.respond(413, {"error": "turn_size"})
        if not INTERPRETING.acquire(blocking=False):
            return self.respond(503, {"error": "busy"})
        try:
            try:
                turn = intent.read_input(json.loads(self.rfile.read(length)))
            except (ValueError, TimeoutError):
                return self.respond(422, {"error": "bad_turn"})
            self.meaning.ensure_running()
            self.respond(200, intent.interpret_turn(*turn))
        except (ValueError, OSError, RuntimeError):
            self.respond(503, {"error": "meaning_unavailable"})
        finally:
            INTERPRETING.release()

    def speak_turn(self, length):
        if not self.tts:
            return self.respond(503, {"error": "tts_unavailable"})
        if not 0 < length <= 4096:
            return self.respond(413, {"error": "text_size"})
        if not SPEAKING.acquire(timeout=4):
            return self.respond(503, {"error": "busy"})
        try:
            try:
                body = json.loads(self.rfile.read(length))
                text = str(body.get("text", "")).strip()
                if not 1 <= len(text) <= 600:
                    raise ValueError("bad_text")
                lang = body.get("lang", "auto")
                voice = body.get("voice", "female")
                if lang not in ("hi", "en", "auto"):
                    lang = "auto"
                if voice not in ("female", "male"):
                    voice = "female"
            except (ValueError, TypeError, TimeoutError):
                return self.respond(422, {"error": "bad_speak"})
            self.tts.ensure_running()
            req = urllib.request.Request(
                f"{TTS_URL}/synthesize",
                data=json.dumps({"text": text, "lang": lang, "voice": voice}).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                wav = resp.read()
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(wav)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError, urllib.error.URLError, ValueError):
            self.respond(503, {"error": "tts_unavailable"})
        finally:
            SPEAKING.release()


def raise_exit(*_):
    raise SystemExit(0)


if __name__ == "__main__":
    threads = os.getenv("WHISPER_THREADS", str(min(6, os.cpu_count() or 2)))
    binary = os.getenv("BAZAAR_WHISPER_BINARY", "whisper-server")
    model = os.getenv("BAZAAR_WHISPER_MODEL", "/model/ggml-large-v3-turbo-q5_0.bin")
    port = int(os.getenv("BAZAAR_PORT", "8080"))
    host = os.getenv("BAZAAR_BIND", "0.0.0.0")
    # CPU uses smaller turns without the flash-attention padding path.
    device_flags = [] if USE_METAL else ["-ng", "-nfa"]
    voice = VoiceProcess([
        binary, "--host", "127.0.0.1", "--port", str(WHISPER_PORT),
        "-m", model, "-t", threads, "-l", "hi", "-sns", "-bs", "3", *device_flags,
    ])
    meaning = VoiceProcess([
        os.getenv("BAZAAR_LLAMA_BINARY", "llama-server"),
        "-m", os.getenv("BAZAAR_INTENT_MODEL", "/model/intent.gguf"),
        "--host", "127.0.0.1", "--port", str(intent.PORT), "-c", "3072",
        "-np", "1", "-t", threads, "-ngl", "99" if USE_METAL else "0",
    ])
    tts_python = os.getenv("BAZAAR_TTS_PYTHON", "")
    tts_model = os.getenv("BAZAAR_TTS_MODEL", "/private/tmp/bazaar-tts-assets/kokoro-v1.0.int8.onnx")
    tts_voices = os.getenv("BAZAAR_TTS_VOICES", "/private/tmp/bazaar-tts-assets/voices-v1.0.bin")
    tts = None
    if tts_python and Path(tts_python).exists() and Path(tts_model).exists() and Path(tts_voices).exists():
        tts = VoiceProcess([
            tts_python, str(TTS_SCRIPT), "--host", "127.0.0.1", "--port", str(TTS_PORT),
            "--model", tts_model, "--voices", tts_voices,
        ])
    signal.signal(signal.SIGTERM, raise_exit)
    try:
        with ThreadingHTTPServer((host, port), partial(Handler, directory=WEB, voice=voice, meaning=meaning, tts=tts)) as server:
            voice.ensure_running()
            meaning.ensure_running()
            if tts:
                tts.ensure_running()
            threading.Thread(target=prewarm_meaning, args=(meaning,), daemon=True).start()
            print(f"Bazaar Maths is listening on port {port}")
            server.serve_forever()
    finally:
        voice.stop(close=True)
        meaning.stop(close=True)
        if tts:
            tts.stop(close=True)

"""Persistent loopback Kokoro-82M neural TTS service for Bazaar Maths."""
import argparse
from collections import OrderedDict
import io
import json
import os
import re
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from kokoro_onnx import Kokoro

HINGLISH_TO_DEVANAGARI = {
    "haan": "हाँ", "han": "हाँ", "nahi": "नहीं", "nahin": "नहीं", "na": "ना",
    "aur": "और", "phir": "फिर", "fir": "फिर", "ab": "अब", "abhi": "अभी",
    "tak": "तक", "kar": "कर", "karo": "करो", "kiye": "किए", "kiya": "किया",
    "diya": "दिया", "diye": "दिए", "liya": "लिया", "liye": "लिए", "le": "ले",
    "hua": "हुआ", "hue": "हुए", "hai": "है", "hain": "हैं", "tha": "था", "the": "थे",
    "thi": "थी", "theek": "ठीक", "thik": "ठीक", "bilkul": "बिल्कुल",
    "badhiya": "बढ़िया", "shabash": "शाबाश", "namaste": "नमस्ते",
    "yaar": "यार", "bhai": "भाई", "dekho": "देखो", "suno": "सुनो",
    "samjhao": "समझाओ", "samajh": "समझ", "hisab": "हिसाब", "hisaab": "हिसाब",
    "kul": "कुल", "milaakar": "मिलाकर", "milakar": "मिलाकर", "har": "हर",
    "ek": "एक", "do": "दो", "teen": "तीन", "chaar": "चार", "paanch": "पाँच",
    "chhe": "छह", "saat": "सात", "aath": "आठ", "nau": "नौ", "das": "दस",
    "sau": "सौ", "hazaar": "हज़ार", "hajar": "हज़ार", "aadha": "आधा",
    "jod": "जोड़", "ghata": "घटा", "baant": "बाँट", "hata": "हटा",
    "wapas": "वापस", "bache": "बचे", "banenge": "बनेंगे", "bana": "बना",
    "bane": "बने", "milega": "मिलेगा", "milenge": "मिलेंगे", "chahiye": "चाहिए",
    "sabko": "सबको", "pichhla": "पिछला", "ka": "का", "ke": "के", "ki": "की",
    "ko": "को", "se": "से", "mein": "में", "par": "पर", "pe": "पे", "toh": "तो",
    "bhi": "भी", "iska": "इसका", "usme": "उसमें", "isme": "इसमें", "yeh": "यह",
    "ye": "ये", "woh": "वो", "kitna": "कितना", "kitne": "कितने", "kaise": "कैसे",
    "chhoot": "छूट", "rupaye": "रुपये", "rupees": "रुपये", "rupee": "रुपया",
    "samosa": "समोसा", "samosas": "समोसा", "chai": "चाय", "coffee": "कॉफी",
    "copy": "कॉपी", "copies": "कॉपियाँ", "notebook": "कॉपी", "notebooks": "कॉपियाँ",
    "pencil": "पेंसिल", "pencils": "पेंसिलें", "aam": "आम", "mango": "आम",
    "mangoes": "आम", "apple": "सेब", "seb": "सेब", "kela": "केला", "lassi": "लस्सी",
    "total": "टोटल", "change": "चेंज", "discount": "डिस्काउंट", "bill": "बिल",
    "add": "ऐड", "step": "स्टेप", "item": "आइटम", "items": "आइटम",
    "each": "प्रति", "percent": "प्रतिशत",
}


def normalize_for_speech(text, lang):
    clean = re.sub(r"[💬✦↩↻🔊💡▶]+", " ", text).strip()
    clean = re.sub(r"\s+", " ", clean)
    is_hindi = lang == "hi" or bool(re.search(r"[\u0900-\u097F]", clean))
    if is_hindi:
        clean = re.sub(
            r"−\s*₹\s*([\d,]+(?:\.\d+)?)",
            lambda m: f"माइनस {m.group(1).replace(',', '')} रुपये",
            clean,
        )
        clean = re.sub(
            r"₹\s*([\d,]+)\.(\d{1,2})",
            lambda m: f"{m.group(1).replace(',', '')} रुपये {int(m.group(2))} पैसे"
            if int(m.group(2)) > 0 else f"{m.group(1).replace(',', '')} रुपये",
            clean,
        )
        clean = re.sub(
            r"₹\s*([\d,]+)",
            lambda m: f"{m.group(1).replace(',', '')} रुपये",
            clean,
        )
        clean = clean.replace("%", " प्रतिशत").replace("×", " गुणा ").replace("÷", " भाग ").replace("+", " प्लस ").replace("−", " माइनस ")
        clean = re.sub(
            r"\b([A-Za-z]+)\b",
            lambda m: HINGLISH_TO_DEVANAGARI.get(m.group(1).lower(), m.group(1)),
            clean,
        )
        return clean, "hi"

    clean = re.sub(r"−\s*₹\s*([\d,]+(?:\.\d+)?)", lambda m: f"minus {m.group(1).replace(',', '')} rupees", clean)
    clean = re.sub(r"₹\s*([\d,]+(?:\.\d+)?)", lambda m: f"{m.group(1).replace(',', '')} rupees", clean)
    clean = clean.replace("%", " percent").replace("×", " times ").replace("÷", " divided by ").replace("+", " plus ").replace("−", " minus ")
    return clean, "en-us"


class Engine:
    def __init__(self, model_path, voices_path):
        self.tts = Kokoro(model_path, voices_path)
        self.lock = threading.Lock()
        self.cache = OrderedDict()
        self.styles = {
            ("hi", "female"): (0.82 * self.tts.get_voice_style("hf_alpha") + 0.18 * self.tts.get_voice_style("af_heart"), 0.94),
            ("hi", "male"): (0.85 * self.tts.get_voice_style("hm_omega") + 0.15 * self.tts.get_voice_style("am_adam"), 0.95),
            ("en-us", "female"): (0.75 * self.tts.get_voice_style("af_heart") + 0.25 * self.tts.get_voice_style("af_bella"), 0.96),
            ("en-us", "male"): (0.80 * self.tts.get_voice_style("am_adam") + 0.20 * self.tts.get_voice_style("bm_daniel"), 0.97),
        }

    def synthesize(self, text, lang="auto", voice="female"):
        normalized, resolved_lang = normalize_for_speech(text, lang)
        if not normalized:
            raise ValueError("empty_text")
        gender = "male" if voice == "male" else "female"
        key = (normalized, resolved_lang, gender)
        with self.lock:
            if key in self.cache:
                self.cache.move_to_end(key)
                return self.cache[key]
            style, speed = self.styles[(resolved_lang, gender)]
            samples, rate = self.tts.create(normalized, voice=style, speed=speed, lang=resolved_lang)
            if len(samples):
                # Gentle 15ms fade edges + clean headroom prevent harsh speaker clicks.
                fade = min(int(rate * 0.015), len(samples) // 4)
                if fade > 0:
                    ramp = np.linspace(0.0, 1.0, fade, dtype=samples.dtype)
                    samples = samples.copy()
                    samples[:fade] *= ramp
                    samples[-fade:] *= ramp[::-1]
                peak = float(np.max(np.abs(samples)))
                if peak > 0:
                    samples = samples * (0.90 / max(peak, 0.90))
            pcm = (32760 * np.clip(samples, -1.0, 1.0)).astype("<i2").tobytes()
            buf = io.BytesIO()
            with wave.open(buf, "wb") as wav:
                wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
                wav.writeframes(pcm)
            wav_bytes = buf.getvalue()
            self.cache[key] = wav_bytes
            if len(self.cache) > 64:
                self.cache.popitem(last=False)
            return wav_bytes


def make_handler(engine):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def do_GET(self):
            if self.path != "/health":
                self.send_error(404)
                return
            body = b'{"status":"ready"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            if self.path != "/synthesize":
                self.send_error(404)
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 4096:
                    raise ValueError("bad_size")
                payload = json.loads(self.rfile.read(length))
                text = str(payload.get("text", "")).strip()
                if not 1 <= len(text) <= 600:
                    raise ValueError("bad_text")
                lang = payload.get("lang", "auto")
                voice = payload.get("voice", "female")
                wav = engine.synthesize(text, lang=lang, voice=voice)
            except ValueError:
                self.send_error(422)
                return
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav)))
            self.end_headers()
            self.wfile.write(wav)

    return Handler


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.getenv("BAZAAR_TTS_PORT", "8086")))
    parser.add_argument("--model", default=os.getenv("BAZAAR_TTS_MODEL", "/private/tmp/bazaar-tts-assets/kokoro-v1.0.int8.onnx"))
    parser.add_argument("--voices", default=os.getenv("BAZAAR_TTS_VOICES", "/private/tmp/bazaar-tts-assets/voices-v1.0.bin"))
    args = parser.parse_args()
    engine = Engine(args.model, args.voices)
    with ThreadingHTTPServer((args.host, args.port), make_handler(engine)) as server:
        server.serve_forever()

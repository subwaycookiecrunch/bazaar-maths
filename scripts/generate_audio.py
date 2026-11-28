"""Regenerate the bundled WAVs offline with kokoro-onnx and the v1.0 weights."""
import argparse
from pathlib import Path
import wave

CLIPS = {
    "notebooks": ("एक कॉपी अट्ठानवे रुपये की है। ऐसी तीन कॉपियों का दाम कैसे निकालोगे?", "hf_alpha"),
    "pencils": ("एक पेंसिल उनचास रुपये की है। ऐसी चार पेंसिलों का दाम कैसे निकालोगे?", "hf_alpha"),
    "challenge": ("एक कॉपी सत्तानवे रुपये की है। ऐसी चार कॉपियों का दाम कागज़ पर निकालो।", "hf_alpha"),
    "scope": ("दो रुपये कुल मिलाकर, या हर कॉपी के?", "hf_alpha"),
    "scope-general": ("कुल मिलाकर, या हर चीज़ के लिए?", "hf_alpha"),
    "method": ("कैसे निकाला?", "hf_alpha"),
    "compare": ("अपना हिसाब छपे हुए दामों से मिलाकर देखो।", "hf_alpha"),
    "repeat": ("एक बार फिर बोलोगे?", "hf_alpha"),
    "continue": ("फिर क्या किया?", "hf_alpha"),
    "amount": ("कितने रुपये? थोड़ा और बताओ।", "hf_alpha"),
    "sample-round": ("मैंने हर कॉपी सौ की मान ली।", "hf_alpha"),
    "sample-deduct": ("फिर दो रुपये घटाए।", "hm_omega"),
    "sample-each": ("हर कॉपी के।", "hf_alpha"),
    "sample-all": ("दो रुपये कुल मिलाकर घटाए।", "hf_beta"),
    "sample-group-first": ("Two notebooks cost one hundred ninety-six rupees.", "af_heart"),
    "sample-group-next": ("Then one more for ninety-eight rupees.", "af_heart"),
    "sample-split": ("I split the price into ninety rupees and eight rupees.", "af_heart"),
    "sample-answer": ("दो सौ चौरानवे।", "hf_alpha"),
    "sample-seven": ("फिर मैंने सात रुपये घटाए।", "hm_psi"),
    "sample-six": ("मैंने छह रुपये कहा था, सात रुपये नहीं।", "hf_beta"),
    "sample-fifty": ("हर पेंसिल पचास की मान ली।", "hf_alpha"),
    "sample-one": ("फिर हर पेंसिल से एक रुपया घटाया।", "hm_omega"),
}
SLOWER_VOICES = {"hf_alpha", "hm_omega"}


def generate(model_path, voice_path):
    from kokoro_onnx import Kokoro
    import numpy as np

    tts = Kokoro(model_path, voice_path)
    output = Path(__file__).resolve().parents[1] / "web" / "audio"
    output.mkdir(exist_ok=True)
    for name, (text, voice) in CLIPS.items():
        speed = 0.90 if voice in SLOWER_VOICES else 0.92
        language = "en-us" if voice == "af_heart" else "hi"
        samples, rate = tts.create(text, voice=voice, speed=0.94 if language == "en-us" else speed, lang=language)
        with wave.open(str(output / f"{name}.wav"), "wb") as wav:
            wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            wav.writeframes((32760 * np.clip(samples, -1, 1)).astype("<i2").tobytes())


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("model", help="kokoro-v1.0.int8.onnx")
    args.add_argument("voices", help="voices-v1.0.bin")
    config = args.parse_args()
    generate(config.model, config.voices)

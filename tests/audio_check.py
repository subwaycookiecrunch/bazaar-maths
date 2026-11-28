"""Send real bundled WAVs and digital silence through the running Docker service."""
import io
import json
import os
import subprocess
import urllib.request
import wave
from pathlib import Path

BASE = os.environ.get("BAZAAR_URL", "http://localhost:8080")
ROOT = Path(__file__).resolve().parents[1]

SCENARIOS = [
    (0, ["round", "deduct", "each"], [
        ["₹100 + ₹100 + ₹100 = ₹300", "continue"],
        ["₹300 − ₹2 = ₹298", "scope"],
        ["₹300 − ₹6 = ₹294", None],
    ]),
    (0, ["round", "deduct", "all"], [
        ["₹100 + ₹100 + ₹100 = ₹300", "continue"],
        ["₹300 − ₹2 = ₹298", "scope"],
        ["₹300 − ₹2 = ₹298", "compare"],
    ]),
    (0, ["group-first", "group-next"], [
        ["2 × ₹98 = ₹196", "groupNext"],
        ["₹196 + ₹98 = ₹294", None],
    ]),
    (0, ["split"], [["₹270 + ₹24 = ₹294", None]]),
    (0, ["answer"], [[None, "method"]]),
    (0, ["round", "seven", "six"], [
        ["₹100 + ₹100 + ₹100 = ₹300", "continue"],
        ["₹300 − ₹7 = ₹293", "scope"],
        ["₹300 − ₹6 = ₹294", "scope"],
    ]),
    (1, ["fifty", "one"], [
        ["₹50 + ₹50 + ₹50 + ₹50 = ₹200", "continue"],
        ["₹200 − ₹4 = ₹196", None],
    ]),
]

EVALUATE = """
import {applyTurn, initialState, PROBLEMS, working} from './web/lesson.mjs';
let input = '';
for await (const chunk of process.stdin) input += chunk;
const {problem, lines} = JSON.parse(input);
let state = initialState();
const steps = lines.map(line => {
  state = applyTurn(state, PROBLEMS[problem], line);
  return [working(state, PROBLEMS[problem]).rows.at(-1)?.equation ?? null, state.prompt?.code ?? null];
});
console.log(JSON.stringify(steps));
"""


def read(route, data=None):
    with urllib.request.urlopen(BASE + route, data=data, timeout=70) as response:
        return response.read()


def transcript(audio, language="hi"):
    route = "/api/hear?language=en" if language == "en" else "/api/hear"
    return json.loads(read(route, audio))["transcript"]


def silence():
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        wav.writeframes(bytes(32000))
    return buffer.getvalue()


def evaluate(problem, lines):
    process = subprocess.run(
        ["node", "--input-type=module", "-e", EVALUATE],
        input=json.dumps({"problem": problem, "lines": lines}),
        text=True, capture_output=True, check=True, cwd=ROOT,
    )
    return json.loads(process.stdout)


if __name__ == "__main__":
    assert json.loads(read("/api/health")) == {"status": "ready"}
    assert transcript(silence()) == ""
    print("PASS: digital silence", flush=True)
    heard = {}
    failed = False
    for problem, clips, expected in SCENARIOS:
        for clip in clips:
            if clip not in heard:
                language = "en" if clip.startswith("group-") or clip == "split" else "hi"
                heard[clip] = transcript(read(f"/audio/sample-{clip}.wav"), language)
                print(f"{clip}: {heard[clip]}", flush=True)
        actual = evaluate(problem, [heard[clip] for clip in clips])
        if actual == expected:
            print(f"PASS: {', '.join(clips)}", flush=True)
        else:
            failed = True
            print(f"FAIL: {', '.join(clips)}. Expected {expected!r}, got {actual!r}.", flush=True)
    raise SystemExit(failed)

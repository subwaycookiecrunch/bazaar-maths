"""Exercise quiet turns, preserved pauses, and recovery from bad local decoding."""
import array
import unittest
from unittest.mock import patch

import server

WINDOW = server.SAMPLE_RATE // 20


class VoiceTests(unittest.TestCase):
    def test_edge_silence_is_trimmed_but_internal_pause_is_preserved(self):
        levels = [0] * 25 + [650] * 8 + [0] * 30 + [900] * 8 + [0] * 25
        raw = array.array("h", (level for level in levels for _ in range(WINDOW)))
        result = array.array("h", server.prepare_pcm(raw.tobytes()))
        self.assertEqual(result.tolist(), raw[18 * WINDOW:78 * WINDOW].tolist())

    def test_quiet_speech_is_not_discarded_or_clipped(self):
        raw = array.array("h", [0] * WINDOW + [60] * (7 * WINDOW))
        result = array.array("h", server.prepare_pcm(raw.tobytes()))
        self.assertGreater(max(result), 115)
        self.assertEqual(result[:WINDOW], raw[:WINDOW])
        self.assertIsNone(server.prepare_pcm(bytes(9 * WINDOW * 2)))

    def test_obvious_decoder_loop_retries_once_in_the_same_language(self):
        with patch.object(server, "decode_speech", side_effect=[
            "ग ग ग ग ग ग", "मैंने हर कॉपी बीस की मान ली",
        ]) as decode:
            self.assertEqual(server.recognize(b"wav", "hi"), "मैंने हर कॉपी बीस की मान ली")
        self.assertEqual(decode.call_count, 2)
        self.assertEqual(decode.call_args.args, (b"wav", "hi"))
        self.assertTrue(decode.call_args.kwargs["alternate"])

    def test_repeated_phrase_remains_unclear_after_fallback(self):
        loop = "एक बात एक बात एक बात एक बात"
        with patch.object(server, "decode_speech", return_value=loop) as decode:
            self.assertEqual(server.recognize(b"wav", "hi"), "")
        self.assertEqual(decode.call_count, 2)

    def test_exited_child_is_replaced(self):
        with patch.object(server.subprocess, "Popen") as start:
            voice = server.VoiceProcess(["whisper-server"])
            voice.ensure_running()
            start.return_value.poll.return_value = None
            voice.ensure_running()
            self.assertEqual(start.call_count, 1)
            start.return_value.poll.return_value = 1
            voice.ensure_running()
            self.assertEqual(start.call_count, 2)
            voice.stop(close=True)
            voice.ensure_running()
            self.assertEqual(start.call_count, 2)


    def test_garbled_detects_replacement_chars_and_accepts_clean_text(self):
        self.assertFalse(server.garbled("4 samosa 15 rupees each"))
        self.assertFalse(server.garbled("मैंने हर कॉपी 100 की मान ली"))
        self.assertTrue(server.garbled("bad\ufffd\ufffdtext"))

    def test_intent_sanitizes_and_grounds_operands(self):
        import intent
        spoken = {4, 15, 2, 10, 100}
        ctx = {80}
        ops = [
            {"op": "item", "name": "samosa", "a": 4, "b": 15, "scope": "each"},
            {"op": "item", "name": "chai", "a": 2, "b": 10, "scope": "each"},
            {"op": "pay", "a": 100},
            {"op": "add", "a": 999, "scope": "total"},  # invented number should be dropped
        ]
        cleaned = intent._sanitize_ops(ops, spoken, ctx)
        self.assertEqual(len(cleaned), 3)
        self.assertEqual(cleaned[-1], {"op": "pay", "a": 100})

    def test_intent_sanitizes_unit_scope_and_dedupes_round(self):
        import intent
        ops = [
            {"op": "round", "a": 100},
            {"op": "item", "name": "copy", "a": 3, "b": 100, "scope": "total"},
        ]
        cleaned = intent._sanitize_ops(
            ops,
            {100, 3},
            set(),
            utterance="हर copy 100 रुपय की थी और ऐसी मैंने 3 copy खरी दी.",
        )
        self.assertEqual(cleaned, [{"op": "item", "name": "copy", "a": 3, "b": 100, "scope": "each"}])

    def test_intent_blocks_unspoken_context_price_leak_and_bad_reply(self):
        import intent
        # "पाच" must map to 5, and context unit_price=98 must NEVER leak into unmentioned item.b
        spoken, ctx_nums = intent._allowed_numbers(
            "मैंने एक copy 100 रुपय की खरीदी और ऐसी मैंने पाच copy खरीदी.",
            [1, 100],
            {"price": 98, "items": 3},
        )
        self.assertIn(5, spoken)
        ops = [{"op": "item", "name": "copy", "a": 5, "b": 98, "scope": "each"}]
        cleaned = intent._sanitize_ops(
            ops,
            spoken,
            ctx_nums,
            context={"price": 98, "items": 3},
            utterance="मैंने एक copy 100 रुपय की खरीदी और ऐसी मैंने पाच copy खरीदी.",
        )
        self.assertEqual(cleaned, [])

    def test_allowed_numbers_splits_fused_whisper_hindi_tokens(self):
        import intent
        spoken, _ = intent._allowed_numbers(
            "हाँ, यार, चार, समोसा, पंद्रह के, और दो, चाई, दसकी, लेली, सौधिये.",
            [4, 15, 2],
            {},
        )
        self.assertTrue({4, 15, 2, 10, 100}.issubset(spoken))
        spoken2, _ = intent._allowed_numbers(
            "मैंने दो समोसे ₹15 के लिए दो चाय ₹10 की ली और उसके लिए मैं ₹100 दिए",
            [2, 15, 2, 10],
            {},
        )
        self.assertTrue({2, 15, 10, 100}.issubset(spoken2))

    def test_sanitize_ops_drops_pronoun_item_names(self):
        import intent
        cleaned = intent._sanitize_ops(
            [{"op": "item", "name": "उसके", "a": 1, "b": 100}, {"op": "pay", "a": 100}],
            {100},
            set(),
            context={},
            utterance="उसके लिए मैं ₹100 दिए",
        )
        self.assertEqual(cleaned, [{"op": "pay", "a": 100}])

    def test_tts_normalizes_currency_and_hinglish_cleanly(self):
        import importlib.util
        import sys
        from unittest.mock import MagicMock
        spec = importlib.util.spec_from_file_location("tts_server", "scripts/tts_server.py")
        mod = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"numpy": MagicMock(), "kokoro_onnx": MagicMock()}):
            spec.loader.exec_module(mod)
        hi_text, hi_lang = mod.normalize_for_speech("4 samosa aur 2 chai jod diye! कुल ₹80 बने।", "hi")
        self.assertEqual(hi_lang, "hi")
        self.assertIn("समोसा और 2 चाय जोड़ दिए", hi_text)
        self.assertIn("80 रुपये", hi_text)
        en_text, en_lang = mod.normalize_for_speech("Total is ₹73.50 with 10% off", "en")
        self.assertEqual(en_lang, "en-us")
        self.assertIn("73.50 rupees", en_text)
        self.assertIn("10 percent", en_text)


if __name__ == "__main__":
    unittest.main()

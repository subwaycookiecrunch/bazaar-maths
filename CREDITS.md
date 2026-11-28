# Credits

- Bazaar Maths lesson state, Hindi scripts, number/operation parser, web interface, and CSS illustrations are original project implementation.
- [whisper.cpp v1.8.3](https://github.com/ggml-org/whisper.cpp/tree/2eeeba56e9edd762b4b38467bab96c2517163158) (MIT). Docker compiles commit `2eeeba56e9edd762b4b38467bab96c2517163158` for CPU.
- [OpenAI Whisper](https://github.com/openai/whisper) (MIT). [Multilingual Large v3 Turbo Q5_0 GGML weights](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin) at revision `5359861c739e955e79d9a303bcbc70fb988958b1`. File SHA-256 `394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2`.
- [llama.cpp b6650](https://github.com/ggml-org/llama.cpp/tree/7c156df4148eb524b22f7f363bfd2df00f264e0b) (MIT) serves the offline sentence interpreter on loopback. Pinned commit `7c156df4148eb524b22f7f363bfd2df00f264e0b`.
- [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) (Apache-2.0), using [Unsloth’s Q4_K_M GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf) at revision `a06e946bb6b655725eafa393f4a9745d460374c9`. SHA-256 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`.
- [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) and [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) generated the Hindi narration, bundled synthetic Hindi and English learner samples and English demo voiceover locally. Kokoro uses eSpeak NG pronunciation during local clip authoring. The runtime ships the finished WAVs. The [audio source](scripts/generate_audio.py) contains their scripts.
- [FFmpeg](https://ffmpeg.org/legal.html) (Debian package) decodes audio and resamples to mono PCM. Docker installs FFmpeg from Debian Bookworm. See the distribution notices inside the image under `/usr/share/doc/`.
- [Outfit](https://github.com/Outfitio/Outfit-Fonts) and [Noto Sans Devanagari](https://github.com/notofonts/devanagari), redistributed as Fontsource WOFF2 subsets under SIL Open Font License 1.1. The licenses are in `web/fonts/`.

To regenerate the app’s WAVs, install `kokoro-onnx==0.4.9` in a separate Python environment and run `python scripts/generate_audio.py kokoro-v1.0.int8.onnx voices-v1.0.bin` with the files from the [Kokoro ONNX v1.0 release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0). Their SHA-256 hashes are:

- `kokoro-v1.0.int8.onnx` — `6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb`
- `voices-v1.0.bin` — `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d`

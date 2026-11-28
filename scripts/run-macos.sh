#!/bin/sh
set -eu

if [ "$(uname -s)" != Darwin ] || [ "$(uname -m)" != arm64 ]; then
    printf '%s\n' 'This Metal launcher is for Apple Silicon macOS. Use Docker Compose on other hosts.' >&2
    exit 1
fi

for command in ffmpeg python3; do
    if ! command -v "$command" >/dev/null; then
        printf 'Install %s before running Bazaar Maths.\n' "$command" >&2
        exit 1
    fi
done

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cache_dir=${BAZAAR_MAC_CACHE:-"$HOME/Library/Caches/bazaar-maths/whisper-v1.8.3"}
cmake_command=${BAZAAR_CMAKE:-cmake}
whisper_commit=2eeeba56e9edd762b4b38467bab96c2517163158
llama_commit=7c156df4148eb524b22f7f363bfd2df00f264e0b
whisper_sha=394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2
intent_sha=3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
whisper_url='https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin?download=true'
intent_url='https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf?download=true'

# Separate source and build trees: both projects include their own ggml.
build_engine() (
    project=$1
    revision=$2
    source_dir=$3
    build_dir=$4
    target=$5
    shift 5
    if [ -x "$build_dir/bin/$target" ]; then return; fi
    if ! command -v "$cmake_command" >/dev/null; then
        printf '%s\n' 'Install CMake and the Xcode Command Line Tools for the first native build.' >&2
        exit 1
    fi
    mkdir -p "$source_dir"
    archive=$(mktemp "$cache_dir/source.XXXXXXXX")
    trap 'rm -f "$archive"' EXIT
    curl -fsSL --retry 3 "https://codeload.github.com/ggml-org/$project/tar.gz/$revision" -o "$archive"
    tar -xzf "$archive" -C "$source_dir" --strip-components=1
    "$cmake_command" -S "$source_dir" -B "$build_dir" -DCMAKE_BUILD_TYPE=Release \
        -DBUILD_SHARED_LIBS=OFF -DGGML_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON "$@"
    "$cmake_command" --build "$build_dir" --target "$target" -j 4
)

verify_model() {
    printf '%s  %s\n' "$1" "$2" | shasum -a 256 -c -
}

fetch_model() (
    path=$1
    url=$2
    digest=$3
    if [ -f "$path" ] && verify_model "$digest" "$path"; then return; fi
    temp=$(mktemp "$cache_dir/model.XXXXXXXX")
    trap 'rm -f "$temp"' EXIT
    curl -fL --retry 3 "$url" -o "$temp"
    verify_model "$digest" "$temp"
    mv "$temp" "$path"
)

mkdir -p "$cache_dir"
build_engine whisper.cpp "$whisper_commit" "$cache_dir/source" "$cache_dir/build" whisper-server \
    -DWHISPER_BUILD_TESTS=OFF
build_engine llama.cpp "$llama_commit" "$cache_dir/llama-source" "$cache_dir/llama-build" llama-server \
    -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF

model="$cache_dir/model.bin"
intent_model="$cache_dir/intent-instruct.gguf"
fetch_model "$model" "$whisper_url" "$whisper_sha"
if [ -n "${BAZAAR_INTENT_MODEL:-}" ]; then
    intent_model=$BAZAAR_INTENT_MODEL
    verify_model "$intent_sha" "$intent_model"
else
    fetch_model "$intent_model" "$intent_url" "$intent_sha"
fi

export BAZAAR_WHISPER_BINARY="$cache_dir/build/bin/whisper-server" BAZAAR_WHISPER_MODEL="$model"
export BAZAAR_LLAMA_BINARY="$cache_dir/llama-build/bin/llama-server" BAZAAR_INTENT_MODEL="$intent_model"
export BAZAAR_METAL=1 BAZAAR_BIND=127.0.0.1
if [ -x /tmp/bazaar-tts/bin/python ] && [ -f /private/tmp/bazaar-tts-assets/kokoro-v1.0.int8.onnx ] && [ -f /private/tmp/bazaar-tts-assets/voices-v1.0.bin ]; then
    export BAZAAR_TTS_PYTHON=${BAZAAR_TTS_PYTHON:-/tmp/bazaar-tts/bin/python}
    export BAZAAR_TTS_MODEL=${BAZAAR_TTS_MODEL:-/private/tmp/bazaar-tts-assets/kokoro-v1.0.int8.onnx}
    export BAZAAR_TTS_VOICES=${BAZAAR_TTS_VOICES:-/private/tmp/bazaar-tts-assets/voices-v1.0.bin}
fi
exec python3 "$repo_dir/server.py"

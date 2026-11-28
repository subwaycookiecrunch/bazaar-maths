FROM debian:bookworm-slim AS compile
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN curl -fsSL --retry 3 https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/2eeeba56e9edd762b4b38467bab96c2517163158 \
    -o whisper.tar.gz && tar -xzf whisper.tar.gz --strip-components=1 \
    && cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
       -DGGML_NATIVE=OFF -DGGML_METAL=OFF -DWHISPER_BUILD_TESTS=OFF \
    && cmake --build build --target whisper-server -j 4

FROM debian:bookworm-slim AS model
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /model
RUN curl -fsSL --retry 3 \
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin?download=true' \
    -o ggml-large-v3-turbo-q5_0.bin \
    && echo '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2  ggml-large-v3-turbo-q5_0.bin' | sha256sum -c -

FROM compile AS intent-compile
WORKDIR /llama
RUN curl -fsSL --retry 3 https://codeload.github.com/ggml-org/llama.cpp/tar.gz/7c156df4148eb524b22f7f363bfd2df00f264e0b \
    -o /tmp/llama.tar.gz && tar -xzf /tmp/llama.tar.gz --strip-components=1 \
    && cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
        -DGGML_NATIVE=OFF -DGGML_METAL=OFF -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF \
    && cmake --build build --target llama-server -j 4

FROM python:3.12-slim-bookworm AS intent-model
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY scripts/fetch_model.py /build/fetch_model.py
RUN --mount=type=cache,target=/var/cache/bazaar-model,sharing=locked \
    python /build/fetch_model.py \
    'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf?download=true' \
    /model/intent.gguf 2497281120 3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597 /var/cache/bazaar-model
RUN curl -fsSL --retry 3 https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/resolve/cdbee75f17c01a7cc42f958dc650907174af0554/LICENSE -o /model/qwen-license.txt \
    && echo '832dd9e00a68dd83b3c3fb9f5588dad7dcf337a0db50f7d9483f310cd292e92e  /model/qwen-license.txt' | sha256sum -c -

FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=compile /src/build/bin/whisper-server /usr/local/bin/whisper-server
COPY --from=compile /src/LICENSE /licenses/whisper.cpp.txt
COPY --from=model /model/ggml-large-v3-turbo-q5_0.bin /model/ggml-large-v3-turbo-q5_0.bin
COPY --from=intent-compile /llama/build/bin/llama-server /usr/local/bin/llama-server
COPY --from=intent-compile /llama/LICENSE /licenses/llama.cpp.txt
COPY --from=intent-model /model/intent.gguf /model/intent.gguf
COPY --from=intent-model /model/qwen-license.txt /licenses/Qwen3-4B.txt
WORKDIR /app
COPY server.py intent.py ./
COPY web/ web/
ENV PYTHONUNBUFFERED=1
USER 10001:10001
EXPOSE 8080
CMD ["python", "server.py"]

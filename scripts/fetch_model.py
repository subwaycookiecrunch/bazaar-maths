"""Download a pinned large model with resumable, independently retried HTTP ranges."""
import argparse
import hashlib
import re
import shutil
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

CHUNK = 32 * 1024 * 1024


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


def fetch(url, target, size, sha, cache_dir):
    if target.is_file() and target.stat().st_size == size and digest(target) == sha:
        return
    chunks = cache_dir / sha
    chunks.mkdir(parents=True, exist_ok=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    starts = list(range(0, size, CHUNK))

    def get(start):
        end = min(start + CHUNK, size) - 1
        piece = chunks / str(start)
        if piece.is_file():
            length = piece.stat().st_size
            if length == end - start + 1 or start == 0 and length == size:
                return piece
        # Use a distinct resolve URL per range. Some redirect caches otherwise
        # replay a signed CDN URL that permits only the first requested range.
        parts = urlsplit(url)
        query = (parts.query + "&" if parts.query else "") + f"part={start}"
        ranged_url = urlunsplit(parts._replace(query=query))
        with tempfile.TemporaryDirectory(dir=chunks) as temp:
            body, headers = Path(temp) / "body", Path(temp) / "headers"
            for attempt in range(5):
                result = subprocess.run(
                    ["curl", "-4", "-fsSL", "--connect-timeout", "15", "--speed-time", "45",
                     "--speed-limit", "1024", "--range", f"{start}-{end}", "-D", str(headers),
                     "-o", str(body), "-w", "%{http_code}", ranged_url],
                    stdout=subprocess.PIPE, text=True,
                )
                if result.returncode == 0:
                    if result.stdout == "200" and body.stat().st_size == size and start == 0:
                        # A server may ignore Range. Accept its complete file
                        # through the same checksum verification as an assembly.
                        body.replace(piece)
                        return piece
                    ranges = re.findall(r"^content-range:\s*([^\n]+)", headers.read_text("latin1"),
                                        re.MULTILINE | re.IGNORECASE)
                    if (result.stdout == "206" and ranges and
                            ranges[-1].strip() == f"bytes {start}-{end}/{size}" and
                            body.stat().st_size == end - start + 1):
                        body.replace(piece)
                        return piece
                if attempt < 4:
                    time.sleep(2 ** attempt)
        raise OSError(f"Could not download and validate bytes {start}-{end}.")

    # One probe also prevents concurrent full downloads on hosts without Range.
    first = get(0)
    if first.stat().st_size == size:
        pieces = [first]
    else:
        with ThreadPoolExecutor(max_workers=8) as pool:
            pieces = [first]
            for piece in pool.map(get, starts[1:]):
                pieces.append(piece)
                if len(pieces) % 8 == 0 or len(pieces) == len(starts):
                    print(f"{target.name}: {len(pieces)}/{len(starts)} ranges ready", flush=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as out:
        assembled = Path(out.name)
    try:
        with assembled.open("wb") as out:
            for piece in pieces:
                with piece.open("rb") as source:
                    shutil.copyfileobj(source, out, length=1024 * 1024)
        if digest(assembled) != sha:
            for piece in pieces:
                piece.unlink(missing_ok=True)
            raise ValueError("Model checksum mismatch. Cleared cached ranges for the next build.")
        assembled.chmod(0o644)
        assembled.replace(target)
        print(f"Verified {target.name} SHA-256 {sha}", flush=True)
    finally:
        assembled.unlink(missing_ok=True)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("url")
    args.add_argument("output", type=Path)
    args.add_argument("size", type=int)
    args.add_argument("sha256")
    args.add_argument("cache_dir", type=Path)
    options = args.parse_args()
    if not re.fullmatch(r"[a-f0-9]{64}", options.sha256) or options.size <= 0:
        args.error("Expected a positive byte size and lowercase SHA-256.")
    fetch(options.url, options.output, options.size, options.sha256, options.cache_dir)

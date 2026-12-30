"""Idempotent setup script for local offline IndicOCR (CPU, ~785 MB total).

Downloads:
  - Prebuilt Windows CPU llama-server.exe (llama.cpp b13842)
  - Hansda/indic-ocr-GGUF helper scripts, processor/tokenizer.json, and quantized weights:
      IndicDocLayout-F32.gguf (127 MB)
      mmproj-IndicBlockOCR-Q8_0.gguf (111 MB)
      IndicBlockOCR-Q4_K_M.gguf (520 MB)

Usage (from repo root, inside your virtual environment):
  pip install -r Backend/scripts/ocr/requirements.txt
  python Backend/scripts/ocr/setup.py
  python Backend/scripts/ocr/indicocr_server.py
"""

import gzip
import json
import os
from pathlib import Path
import shutil
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[2] / "models" / "indicocr"
LLAMA_DIR = ROOT / "llama"
HF_REPO = "Hansda/indic-ocr-GGUF"
LLAMA_WIN_CPU_URL = "https://github.com/ggml-org/llama.cpp/releases/download/b13842/llama-b13842-bin-win-cpu-x64.zip"

WEIGHT_FILES = [
    "IndicDocLayout-F32.gguf",
    "mmproj-IndicBlockOCR-Q8_0.gguf",
    "IndicBlockOCR-Q4_K_M.gguf",
]


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"SKIP {dest.name} ({dest.stat().st_size // (1024 * 1024)} MB)")
        return
    print(f"GET  {dest.name} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "Lok-Sahay-Setup/1.0"})
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(req, timeout=120) as resp, open(tmp, "wb") as out:
        shutil.copyfileobj(resp, out, length=1024 * 1024)
    tmp.replace(dest)
    print(f"OK   {dest.name} ({dest.stat().st_size // (1024 * 1024)} MB)")


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    LLAMA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Prebuilt llama-server binary (Windows CPU build)
    llama_exe = LLAMA_DIR / ("llama-server.exe" if os.name == "nt" else "llama-server")
    if not llama_exe.exists():
        if os.name != "nt":
            raise SystemExit(
                f"Automatic binary download is configured for Windows. "
                f"Place a compiled llama-server binary at {llama_exe}."
            )
        zip_path = ROOT / "llama-cpu.zip"
        download(LLAMA_WIN_CPU_URL, zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(LLAMA_DIR)
        zip_path.unlink(missing_ok=True)
        print("OK   Extracted llama-server.exe")
    else:
        print(f"SKIP {llama_exe.name}")

    # 2. Helper scripts & processor/tokenizer files
    api_url = f"https://huggingface.co/api/models/{HF_REPO}"
    meta = json.loads(urllib.request.urlopen(urllib.request.Request(api_url, headers={"User-Agent": "Lok-Sahay-Setup/1.0"}), timeout=30).read())
    for entry in meta.get("siblings", []):
        rel = entry["rfilename"]
        if rel.endswith(".py") or rel.startswith("processor/"):
            download(f"https://huggingface.co/{HF_REPO}/resolve/main/{rel}", ROOT / rel)

    tok_gz = ROOT / "processor" / "tokenizer.json.gz"
    tok_out = ROOT / "processor" / "tokenizer.json"
    if tok_gz.exists() and not tok_out.exists():
        tok_out.write_bytes(gzip.decompress(tok_gz.read_bytes()))
        print("OK   Decompressed processor/tokenizer.json")

    # 3. Quantized IndicOCR weights
    for fn in WEIGHT_FILES:
        download(f"https://huggingface.co/{HF_REPO}/resolve/main/{fn}", ROOT / fn)

    print(f"\nIndicOCR ready under {ROOT}")
    print("Start with: python Backend/scripts/ocr/indicocr_server.py")


if __name__ == "__main__":
    main()

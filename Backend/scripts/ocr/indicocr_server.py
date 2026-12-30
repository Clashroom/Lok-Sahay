"""Local offline AI4Bharat/Bodhan.AI IndicOCR FastAPI server for Lok Sahay.

Contract matches Backend/src/lib/ocrProvider.ts:
  GET  /health
  POST /v1/ocr/extract   multipart/form-data (file, lang, model) -> { text, markdown, confidence }

Automatically spawns the bundled CPU llama-server.exe on loopback port 8018
(keeps your 4 GB GPU free for Ollama & IndicF5) and terminates it cleanly on exit.

Environment overrides:
  INDICOCR_DIR         Model directory (default: Backend/models/indicocr)
  INDICOCR_DEVICE      "cpu" (default) or "cuda" (for layout detector)
  INDICOCR_LLAMA_PORT  Internal llama-server port (default: 8018)
  INDICOCR_CTX_SIZE    Context size (default: 8192)
  OCR_PORT             Public HTTP port (default: 8008)
  OCR_HOST             Bind host (default: 127.0.0.1)
"""

import atexit
from contextlib import asynccontextmanager
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from threading import Lock
import time
from urllib.request import urlopen

from fastapi import FastAPI, File, Form, HTTPException, UploadFile

MODELS_DIR = Path(os.environ.get("INDICOCR_DIR", Path(__file__).resolve().parents[2] / "models" / "indicocr"))
LLAMA_EXE = MODELS_DIR / "llama" / ("llama-server.exe" if os.name == "nt" else "llama-server")
OCR_GGUF = MODELS_DIR / "IndicBlockOCR-Q4_K_M.gguf"
MMPROJ_GGUF = MODELS_DIR / "mmproj-IndicBlockOCR-Q8_0.gguf"
LAYOUT_GGUF = MODELS_DIR / "IndicDocLayout-F32.gguf"
PROCESSOR_DIR = MODELS_DIR / "processor"
LLAMA_PORT = int(os.environ.get("INDICOCR_LLAMA_PORT", "8018"))
LLAMA_URL = f"http://127.0.0.1:{LLAMA_PORT}"
LAYOUT_DEVICE = os.environ.get("INDICOCR_DEVICE", "cpu").strip().lower()
CTX_SIZE = int(os.environ.get("INDICOCR_CTX_SIZE", "8192"))

if str(MODELS_DIR) not in sys.path:
    sys.path.insert(0, str(MODELS_DIR))

_lock = Lock()
_llama_proc: subprocess.Popen | None = None
_detector = None
_recognizer = None


def _files_ready() -> bool:
    return all(p.exists() for p in (LLAMA_EXE, OCR_GGUF, MMPROJ_GGUF, LAYOUT_GGUF, PROCESSOR_DIR / "tokenizer.json"))


def _llama_healthy() -> bool:
    try:
        with urlopen(f"{LLAMA_URL}/health", timeout=2) as resp:
            return resp.status == 200
    except Exception:
        return False


def _stop_llama() -> None:
    global _llama_proc
    if _llama_proc is not None and _llama_proc.poll() is None:
        try:
            _llama_proc.terminate()
            _llama_proc.wait(timeout=5)
        except Exception:
            try:
                _llama_proc.kill()
            except Exception:
                pass
    _llama_proc = None


atexit.register(_stop_llama)


def _start_llama() -> None:
    global _llama_proc
    if _llama_healthy():
        return
    if not _files_ready():
        raise RuntimeError(f"IndicOCR files missing under {MODELS_DIR}.")
    threads = str(max(2, min(8, (os.cpu_count() or 4))))
    cmd = [
        str(LLAMA_EXE),
        "-m", str(OCR_GGUF),
        "--mmproj", str(MMPROJ_GGUF),
        "--host", "127.0.0.1",
        "--port", str(LLAMA_PORT),
        "--ctx-size", str(CTX_SIZE),
        "--parallel", "1",
        "--image-min-tokens", "64",
        "--image-max-tokens", "2025",
        "-t", threads,
    ]
    print(f"[IndicOCR] Starting llama-server on {LLAMA_URL} (threads={threads})...", flush=True)
    _llama_proc = subprocess.Popen(
        cmd,
        cwd=str(LLAMA_EXE.parent),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
    )
    deadline = time.time() + 90
    while time.time() < deadline:
        if _llama_proc.poll() is not None:
            raise RuntimeError(f"llama-server exited early with code {_llama_proc.returncode}")
        if _llama_healthy():
            print(f"[IndicOCR] llama-server ready on {LLAMA_URL}", flush=True)
            return
        time.sleep(0.5)
    raise RuntimeError("llama-server did not become healthy within 90s.")


def _ensure_pipeline():
    global _detector, _recognizer
    _start_llama()
    if _detector is not None and _recognizer is not None:
        return _detector, _recognizer

    from indic_ocr_gguf import GGUFLayout, ServerRecognizer
    from idp_offline import IndicBlockOCR, IndicDocLayout
    from transformers import AutoTokenizer

    class _LightServerRecognizer(ServerRecognizer):
        """Same as ServerRecognizer, but loads AutoTokenizer only (avoids torchvision dep)."""
        def __init__(self, server, processor, max_tokens=2048, timeout=300):
            from urllib.request import urlopen as _urlopen
            import json as _json
            self.server = server.rstrip("/")
            self.processor = AutoTokenizer.from_pretrained(processor)
            self.max_tokens = max_tokens
            self.timeout = timeout
            with _urlopen(self.server + "/props", timeout=timeout) as response:
                self.marker = _json.load(response)["media_marker"]

    t0 = time.perf_counter()
    print(f"[IndicOCR] Loading layout detector ({LAYOUT_GGUF.name}, device={LAYOUT_DEVICE})...", flush=True)
    _detector = IndicDocLayout(backend=GGUFLayout(LAYOUT_GGUF, LAYOUT_DEVICE))
    _recognizer = IndicBlockOCR(backend=_LightServerRecognizer(LLAMA_URL, PROCESSOR_DIR))
    print(f"[IndicOCR] Pipeline ready in {time.perf_counter() - t0:.1f}s", flush=True)
    return _detector, _recognizer


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        if _files_ready():
            _start_llama()
    except Exception as exc:
        print(f"[IndicOCR] Startup warning: {exc}", file=sys.stderr, flush=True)
    yield
    _stop_llama()


app = FastAPI(title="Lok Sahay IndicOCR Server", lifespan=lifespan)


@app.get("/health")
def health():
    ready = _files_ready()
    return {
        "ok": ready,
        "ready": ready,
        "loaded": _detector is not None and _recognizer is not None,
        "llamaServerRunning": _llama_healthy(),
        "device": LAYOUT_DEVICE,
        "model": "ai4bharat/indicocr (Q4_K_M GGUF)",
    }


@app.post("/v1/ocr/extract")
async def extract(
    file: UploadFile = File(...),
    lang: str = Form("auto"),
    model: str = Form(""),
):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty upload.")
    content_type = (file.content_type or "").lower()
    if "pdf" in content_type or (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Send JPG/PNG/WebP page scans (PDF rasterization not enabled).")

    suffix = Path(file.filename or "page.jpg").suffix or ".jpg"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(raw)
            tmp_path = tmp.name

        with _lock:
            t0 = time.perf_counter()
            detector, recognizer = _ensure_pipeline()
            layout = detector.detect(tmp_path)
            page = recognizer.run(tmp_path, layout)
            text = (page.markdown or "").strip()
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            print(f"[IndicOCR] Extracted {len(text)} chars in {elapsed_ms}ms (lang={lang})", flush=True)
            return {
                "text": text,
                "markdown": text,
                "confidence": None,
                "latencyMs": elapsed_ms,
                "model": "ai4bharat/indicocr",
            }
    except HTTPException:
        raise
    except Exception as exc:
        print(f"[IndicOCR] Error: {exc}", file=sys.stderr, flush=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("OCR_PORT", "8008"))
    host = os.environ.get("OCR_HOST", "127.0.0.1")
    uvicorn.run(app, host=host, port=port)

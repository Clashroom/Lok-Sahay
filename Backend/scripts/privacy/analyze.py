"""Local JSON-lines worker. Never print input, diagnostics or results outside the private pipe."""
import json
import sys
from importlib.util import find_spec

from presidio_analyzer import AnalyzerEngine
from presidio_analyzer.nlp_engine import SpacyNlpEngine

# Avoid spaCy's automatic download when the model isn't provisioned.
if not find_spec("en_core_web_sm"):
    raise SystemExit(1)
engine = SpacyNlpEngine(models=[{"lang_code": "en", "model_name": "en_core_web_sm"}])
analyzer = AnalyzerEngine(nlp_engine=engine)


def redact(text: str) -> str:
    if not text:
        return text
    hits = analyzer.analyze(text=text, language="en", entities=["PERSON"])
    for hit in sorted(hits, key=lambda item: item.start, reverse=True):
        text = text[:hit.start] + "[NAME]" + text[hit.end:]
    return text


for line in sys.stdin:
    try:
        request = json.loads(line)
        print(json.dumps([redact(text) for text in request]), flush=True)
    except Exception:
        print("null", flush=True)

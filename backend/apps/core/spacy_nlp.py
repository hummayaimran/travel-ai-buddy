"""Lazy-loaded spaCy model (en_core_web_sm). Install: python -m spacy download en_core_web_sm"""

import re
import threading

_nlp = None
_load_failed = False
_lock = threading.Lock()


def get_spacy_nlp():
    global _nlp, _load_failed
    if _load_failed:
        return None
    with _lock:
        if _nlp is not None:
            return _nlp
        try:
            import spacy

            _nlp = spacy.load("en_core_web_sm")
            return _nlp
        except Exception:
            _load_failed = True
            _nlp = None
            return None


def spacy_enrich(text, base_out):
    """Merge entities and light hints into rule-based parse output."""
    nlp = get_spacy_nlp()
    if not nlp or not (text or "").strip():
        return base_out

    doc = nlp((text or "")[:10000])
    ents = [{"text": e.text, "label": e.label_} for e in doc.ents]
    base_out["entities"] = ents
    base_out["parser"] = "spacy_en_core_web_sm+rules"

    low = text.lower()
    for e in doc.ents:
        lab = e.label_
        et = e.text.lower()
        if lab in ("GPE", "LOC", "FAC"):
            if base_out.get("region") is None:
                if any(x in et for x in ("hunza", "skardu", "gilgit", "naran", "kaghan")):
                    base_out["region"] = "north"
                elif any(x in et for x in ("karachi", "lahore", "islamabad", "peshawar", "multan")):
                    base_out["region"] = "city"
                elif "gwadar" in et or "beach" in low:
                    base_out["region"] = "coast"
        if lab == "DATE" and base_out.get("duration_days") is None:
            if "weekend" in et or "week end" in et:
                base_out["duration_days"] = 2
        if lab == "MONEY" and base_out.get("budget_pkr") is None:
            m = re.search(r"([\d,]+)", e.text)
            if m:
                try:
                    val = int(m.group(1).replace(",", ""))
                    if val > 0:
                        base_out["budget_pkr"] = val
                except ValueError:
                    pass

    return base_out

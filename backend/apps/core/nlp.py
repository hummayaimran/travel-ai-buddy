import re

from .intent_classifier import classify_intent
from .spacy_nlp import spacy_enrich


def parse_query(text):
    q = (text or "").strip()
    low = q.lower()

    out = {
        "intent": "general_travel",
        "intent_confidence": 0.0,
        "duration_days": None,
        "budget_pkr": None,
        "region": None,
        "activity_type": None,
        "destination": None,
        "raw_query": q,
        "parser": "sklearn_intent+spacy_rule_fallback",
    }

    # --- Intent classification: scikit-learn TF-IDF + Logistic Regression ---
    intent_label, confidence = classify_intent(q)
    out["intent"] = intent_label
    out["intent_confidence"] = confidence

    if re.search(r"\bweekend\b", low):
        out["duration_days"] = 2
    elif re.search(r"\b(one week|a week|7\s*days?)\b", low):
        out["duration_days"] = 7
    elif re.search(r"\b(two weeks|14\s*days?)\b", low):
        out["duration_days"] = 14
    else:
        m_days = re.search(r"\b(\d+)\s*days?\b", low)
        if m_days:
            out["duration_days"] = int(m_days.group(1))

    budget_patterns = [
        # "under 30000", "budget of rs 25,000", "around 30k pkr"
        r"(?:under|below|max|maximum|around|budget(?:\s*of)?|for)\s*"
        r"(?:pkr|rs\.?|rs)?\s*([\d,]+)\s*(k|thousand)?\s*(?:pkr|rs\.?|rs)?\b",
        # "pkr 30000", "rs 20000" (currency comes first, no keyword)
        r"(?:pkr|rs\.?|rs)\s*([\d,]+)\s*(k|thousand)?\b",
        # "30k", "20 thousand" (standalone, no keyword/currency)
        r"\b([\d,]+)\s*(k|thousand)\b",
    ]

    out["budget_pkr"] = None
    for pattern in budget_patterns:
        m_budget = re.search(pattern, low)
        if m_budget:
            amount = int(m_budget.group(1).replace(",", ""))
            unit = m_budget.group(2)
            if unit in ("k", "thousand"):
                amount *= 1000
            out["budget_pkr"] = amount
            break

    if out["budget_pkr"] is not None:
        if out["budget_pkr"] <= 20000:
            out["budget_tier"] = "economy"
        elif out["budget_pkr"] <= 40000:
            out["budget_tier"] = "standard"
        else:
            out["budget_tier"] = "premium"
    else:
        out["budget_tier"] = None

    region_map = [
        (
            "north",
            [
                "northern",
                "hunza",
                "gilgit",
                "skardu",
                "naran",
                "kaghan",
                "kashmir",
            ],
        ),
        (
            "city",
            [
                "lahore",
                "karachi",
                "islamabad",
                "peshawar",
                "multan",
            ],
        ),
        (
            "coast",
            [
                "beach",
                "coast",
                "coastal",
                "gwadar",
            ],
        ),
    ]

    for region, keys in region_map:
        if any(k in low for k in keys):
            out["region"] = region
            break

    destination_map = [
        ("naran-kaghan", ["naran", "kaghan"]),
        ("swat", ["swat"]),
        ("hunza", ["hunza"]),
        ("skardu", ["skardu"]),
        ("gilgit", ["gilgit"]),
        ("lahore", ["lahore"]),
        ("karachi", ["karachi"]),
        ("islamabad", ["islamabad"]),
        ("peshawar", ["peshawar"]),
        ("multan", ["multan"]),
        ("murree-hills", ["murree", "galiyat"]),
        ("srinagar-kashmir", ["srinagar", "kashmir"]),
        ("chitral", ["chitral"]),
        ("fairy-meadows", ["fairy meadows", "nanga parbat"]),
    ]

    for slug, keywords in destination_map:
        if any(k in low for k in keywords):
            out["destination"] = slug
            break

    if re.search(r"adventure|hiking|trek|climb|adventurous", low):
        out["activity_type"] = "adventure"
    elif re.search(r"relax|relaxing|beach|honeymoon|chill", low):
        out["activity_type"] = "relaxation"
    elif re.search(r"culture|cultural|history|historical|museum|heritage", low):
        out["activity_type"] = "culture"
    elif re.search(
        r"nature|natural|mountain|mountains|lake|lakes|scenery|scenic",
        low
    ):
        out["activity_type"] = "nature"
    elif re.search(r"family|kids|children|family-friendly", low):
        out["activity_type"] = "family"
    elif re.search(r"luxury|luxurious|premium", low):
        out["activity_type"] = "luxury"
    elif re.search(r"solo|alone", low):
        out["activity_type"] = "solo"

    enriched = spacy_enrich(q, out)

    if out.get("destination"):
        enriched["destination"] = out["destination"]

    if out.get("duration_days") is not None:
        enriched["duration_days"] = out["duration_days"]

    if out.get("budget_pkr") is not None:
        enriched["budget_pkr"] = out["budget_pkr"]

    if out.get("activity_type"):
        enriched["activity_type"] = out["activity_type"]

    # Preserve ML intent + confidence (spacy_enrich resets "parser" but not intent)
    enriched["intent"] = out["intent"]
    enriched["intent_confidence"] = out["intent_confidence"]
    enriched["budget_tier"] = out["budget_tier"]
    enriched["parser"] = f"sklearn_intent+{enriched.get('parser', 'rules')}"

    enriched["days"] = enriched.get("duration_days")
    enriched["budget"] = enriched.get("budget_tier") or "standard"
    enriched["style"] = enriched.get("activity_type") or "culture"
    return enriched


def recommend_destinations(parsed, destinations, user_profile=None):
    user_profile = user_profile or {}
    recs = []

    for d in destinations:
        score = 0
        reasons = []

        destination = parsed.get("destination")

        if destination and d.get("slug") == destination:
            score += 10
            reasons.append("exact destination match")

        if parsed.get("region") and d.get("region") == parsed["region"]:
            score += 3
            reasons.append("region match")

        activity = parsed.get("activity_type")

        if activity and activity in d.get("styles", []):
            score += 3
            reasons.append("activity match")

        budget = parsed.get("budget_pkr")

        if budget is not None:
            if budget <= 20000 and "economy" in d.get("budgets", []):
                score += 2
                reasons.append("budget fit")
            elif 20000 < budget <= 40000 and "standard" in d.get("budgets", []):
                score += 2
                reasons.append("budget fit")
            elif budget > 40000 and "premium" in d.get("budgets", []):
                score += 2
                reasons.append("budget fit")

        for style in user_profile.get("styles", []):
            if style in d.get("styles", []):
                score += 1
                reasons.append("profile style fit")
                break

        rec = dict(d)
        rec["score"] = score
        rec["reasons"] = reasons
        recs.append(rec)

    def _rating_value(d):
        match = re.search(r"[\d.]+", str(d.get("rating", "")))
        try:
            return float(match.group()) if match else 0.0
        except ValueError:
            return 0.0

    recs.sort(
        key=lambda x: (x.get("score", 0), _rating_value(x)),
        reverse=True
    )

    return recs[:6]
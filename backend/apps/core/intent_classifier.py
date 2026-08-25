"""scikit-learn intent classifier: TF-IDF + Logistic Regression, trained once on labeled example queries."""

import threading

_model = None
_vectorizer = None
_lock = threading.Lock()

# Labeled training data: (example_query, intent_label)
TRAINING_DATA = [
    # travel_planning
    ("plan a 3 day trip to hunza", "travel_planning"),
    ("help me plan my itinerary for swat", "travel_planning"),
    ("organize a weekend trip to murree", "travel_planning"),
    ("schedule a 5 day tour of northern pakistan", "travel_planning"),
    ("i want to plan a trip with my family", "travel_planning"),
    ("create an itinerary for lahore", "travel_planning"),
    ("plan my vacation to skardu", "travel_planning"),
    ("build a travel plan for gilgit baltistan", "travel_planning"),
    ("i need a schedule for a week long trip", "travel_planning"),
    ("plan a honeymoon trip to kashmir", "travel_planning"),
    ("organize my 7 day northern tour", "travel_planning"),
    ("help me plan a trekking trip to fairy meadows", "travel_planning"),
    ("make an itinerary for 4 days in chitral", "travel_planning"),
    ("plan a solo trip to islamabad", "travel_planning"),

    # destination_search
    ("find me the best places to visit in pakistan", "destination_search"),
    ("recommend a good destination for adventure", "destination_search"),
    ("search for beaches near karachi", "destination_search"),
    ("suggest some places for a family trip", "destination_search"),
    ("what are the best places for a honeymoon", "destination_search"),
    ("show me destinations for hiking", "destination_search"),
    ("looking for a cultural destination", "destination_search"),
    ("find adventure spots in the north", "destination_search"),
    ("recommend places for solo travel", "destination_search"),
    ("suggest a relaxing destination", "destination_search"),
    ("where should i go for a nature trip", "destination_search"),
    ("best place to visit in 3 days", "destination_search"),
    ("find historical places near lahore", "destination_search"),
    ("suggest a place for trekking", "destination_search"),

    # budget_check
    ("what can i do under 25000 pkr", "budget_check"),
    ("cheap trip options for students", "budget_check"),
    ("how much does a trip to hunza cost", "budget_check"),
    ("budget friendly destinations under 20k", "budget_check"),
    ("what is the cost of a 5 day trip", "budget_check"),
    ("i have 30000 rupees for a trip", "budget_check"),
    ("cheapest places to visit this weekend", "budget_check"),
    ("low budget travel options", "budget_check"),
    ("expensive luxury trip under 100k", "budget_check"),
    ("affordable trip for a family of four", "budget_check"),
    ("trip under 15000 for students", "budget_check"),
    ("what's the estimated cost for swat valley", "budget_check"),
    ("is hunza expensive to visit", "budget_check"),
    ("budget trip under 40000", "budget_check"),

    # general_travel
    ("tell me about pakistan tourism", "general_travel"),
    ("what is the weather like in the north", "general_travel"),
    ("hello i need some travel advice", "general_travel"),
    ("is it safe to travel to gilgit", "general_travel"),
    ("what should i pack for a mountain trip", "general_travel"),
    ("give me some travel tips", "general_travel"),
    ("how many days should i spend in hunza", "general_travel"),
    ("what is the best time to visit swat", "general_travel"),
    ("tell me about murree", "general_travel"),
    ("is northern pakistan safe right now", "general_travel"),
]


def _ensure_model():
    """Lazily train and cache the TF-IDF + LogisticRegression model (in-memory singleton)."""
    global _model, _vectorizer
    if _model is not None:
        return _model, _vectorizer
    with _lock:
        if _model is not None:
            return _model, _vectorizer

        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.linear_model import LogisticRegression

        texts = [t for t, _ in TRAINING_DATA]
        labels = [lbl for _, lbl in TRAINING_DATA]

        vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1, stop_words="english")
        X = vectorizer.fit_transform(texts)

        model = LogisticRegression(max_iter=1000, C=5.0)
        model.fit(X, labels)

        _model = model
        _vectorizer = vectorizer
        return _model, _vectorizer


def classify_intent(text):
    """
    Returns (intent_label: str, confidence: float).
    Falls back to ('general_travel', 0.0) if text is empty or sklearn errors out.
    """
    text = (text or "").strip()
    if not text:
        return "general_travel", 0.0

    try:
        model, vectorizer = _ensure_model()
        X = vectorizer.transform([text])
        probs = model.predict_proba(X)[0]
        classes = model.classes_
        best_idx = probs.argmax()
        return str(classes[best_idx]), float(round(probs[best_idx], 4))
    except Exception:
        return "general_travel", 0.0


def intent_probabilities(text):
    """Returns dict of intent -> probability for all classes. Useful for debugging/demo screenshots."""
    text = (text or "").strip()
    if not text:
        return {}
    try:
        model, vectorizer = _ensure_model()
        X = vectorizer.transform([text])
        probs = model.predict_proba(X)[0]
        return {cls: float(round(p, 4)) for cls, p in zip(model.classes_, probs)}
    except Exception:
        return {}
"""scikit-learn: TF–IDF + cosine similarity blended with rule-based scores."""

from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.preprocessing import normalize

from .nlp import recommend_destinations


def _dest_text(d):
    parts = [
        d.get("title", ""),
        d.get("description", ""),
        d.get("meta", ""),
        " ".join(d.get("styles", [])),
        d.get("region", ""),
        " ".join(d.get("budgets", [])),
    ]
    return " ".join(p for p in parts if p)


@lru_cache(maxsize=1)
def _tfidf_matrix(docs_tuple):
    if not docs_tuple or not any(docs_tuple):
        return None, None
    vectorizer = TfidfVectorizer(
        max_features=128,
        stop_words="english",
        ngram_range=(1, 2),
        min_df=1,
    )
    matrix = vectorizer.fit_transform(list(docs_tuple))
    matrix = normalize(matrix, axis=1)
    return vectorizer, matrix


def recommend_ranked_ml(parsed, query_text, destinations, user_profile=None):
    """
    Rule engine first, then re-rank with sklearn TF–IDF cosine similarity to the raw query.
    """
    user_profile = user_profile or {}
    rule_recs = recommend_destinations(parsed, destinations, user_profile=user_profile)
    docs_tuple = tuple(_dest_text(d) for d in destinations)
    vectorizer, dest_mat = _tfidf_matrix(docs_tuple)
    q = (query_text or parsed.get("raw_query") or "").strip() or "travel"
    if vectorizer is None or dest_mat is None:
        for r in rule_recs:
            r["ml_tfidf_similarity"] = 0.0
            r["ranker_notes"] = "rules_only"
        return rule_recs

    qv = vectorizer.transform([q])
    qv = normalize(qv, axis=1)
    sims = cosine_similarity(qv, dest_mat).flatten()
    by_slug = {destinations[i]["slug"]: float(sims[i]) for i in range(len(destinations))}

    for rec in rule_recs:
        sim = by_slug.get(rec.get("slug"), 0.0)
        rec["ml_tfidf_similarity"] = round(sim, 4)
        base = float(rec.get("score", 0))
        # Keep exact destination match dominant
        if rec.get("slug") == parsed.get("destination"):
          rec["score"] = round(base * 2.0 + sim * 2.0 + 20.0, 3)
        else:
          rec["score"] = round(base * 2.0 + sim * 2.0, 3)
        rec["ranker_notes"] = "sklearn_tfidf_cosine+rules"

    rule_recs.sort(key=lambda x: x.get("score", 0), reverse=True)
    return rule_recs


def clear_tfidf_cache():
    """Call in tests if DESTINATIONS list is swapped at runtime."""
    _tfidf_matrix.cache_clear()

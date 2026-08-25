"""Optional TensorFlow neural ranker (small MLP), trained once on synthetic query–destination pairs."""

import threading

_model = None
_model_lock = threading.Lock()
_unavailable = False


def _rule_score_single(parsed, dest, all_destinations):
    from .nlp import recommend_destinations

    recs = recommend_destinations(parsed, all_destinations, user_profile={})
    for r in recs:
        if r.get("slug") == dest.get("slug"):
            return float(r.get("score", 0))
    return 0.0


def _features(parsed, dest):
    import numpy as np

    dur = float(parsed.get("duration_days") or 0) / 14.0
    bud = float(parsed.get("budget_pkr") or 0) / 100000.0
    reg = parsed.get("region")
    q = np.array(
        [
            dur,
            bud,
            1.0 if reg == "north" else 0.0,
            1.0 if reg == "city" else 0.0,
            1.0 if reg == "coast" else 0.0,
            1.0 if parsed.get("activity_type") == "adventure" else 0.0,
            1.0 if parsed.get("activity_type") == "culture" else 0.0,
            1.0 if parsed.get("activity_type") == "relaxation" else 0.0,
        ],
        dtype=np.float32,
    )
    dr = dest.get("region")
    d = np.array(
        [
            1.0 if dr == "north" else 0.0,
            1.0 if dr == "city" else 0.0,
            1.0 if dr == "coast" else 0.0,
            min(len(dest.get("styles", [])), 5) / 5.0,
            1.0 if "economy" in dest.get("budgets", []) else 0.0,
            1.0 if "premium" in dest.get("budgets", []) else 0.0,
            1.0 if "standard" in dest.get("budgets", []) else 0.0,
            min(len(dest.get("budgets", [])), 3) / 3.0,
        ],
        dtype=np.float32,
    )
    return np.concatenate([q, d])


def _ensure_model(destinations, parse_query_fn):
    global _model, _unavailable
    if _unavailable:
        return None
    with _model_lock:
        if _model is not None:
            return _model
        try:
            import numpy as np
            import tensorflow as tf
        except Exception:
            _unavailable = True
            return None

        templates = [
            "Plan a weekend northern Pakistan adventure under 30k",
            "Family trip lakeside north budget friendly",
            "Karachi food city culture 3 days",
            "Relax beach honeymoon coast",
            "Hiking trekking Hunza 7 days premium budget",
            "Cheap student trip lahore city",
            "Culture museums heritage 5 days",
            "Best places recommend northern areas",
        ]
        X_list, y_list = [], []
        for t in templates:
            p = parse_query_fn(t)
            for dest in destinations:
                X_list.append(_features(p, dest))
                y_list.append(_rule_score_single(p, dest, destinations))
        X = np.asarray(X_list, dtype=np.float32)
        y = np.asarray(y_list, dtype=np.float32)

        tf.random.set_seed(42)
        model = tf.keras.Sequential(
            [
                tf.keras.layers.Input(shape=(X.shape[1],)),
                tf.keras.layers.Dense(32, activation="relu"),
                tf.keras.layers.Dense(16, activation="relu"),
                tf.keras.layers.Dense(1),
            ]
        )
        model.compile(optimizer=tf.keras.optimizers.Adam(0.02), loss="mse")
        try:
            model.fit(X, y, epochs=60, verbose=0, batch_size=16)
        except Exception:
            _unavailable = True
            return None
        _model = model
        return _model


def tf_score_bonus(parsed, destinations, parse_query_fn):
    """
    Returns dict slug -> small bonus (0–2) to add on top of sklearn+rules scores.
    If TensorFlow is not installed, returns {}.
    """
    model = _ensure_model(destinations, parse_query_fn)
    if model is None:
        return {}

    import numpy as np

    out = {}
    rows = [_features(parsed, d) for d in destinations]
    X = np.asarray(rows, dtype=np.float32)
    pred = model.predict(X, verbose=0).flatten()
    pred = np.maximum(pred, 0)
    mx = float(np.max(pred)) if len(pred) else 1.0
    if mx <= 0:
        mx = 1.0
    for i, d in enumerate(destinations):
        out[d["slug"]] = float(2.0 * pred[i] / mx)
    return out


def apply_tf_bonus(recs, bonus_by_slug):
    if not bonus_by_slug:
        return
    for r in recs:
        b = bonus_by_slug.get(r.get("slug"), 0.0)
        r["tensorflow_bonus"] = round(b, 4)
        r["score"] = round(float(r.get("score", 0)) + b, 3)
        prev = (r.get("ranker_notes") or "").strip()
        r["ranker_notes"] = f"{prev}+tensorflow_mlp" if prev else "tensorflow_mlp"

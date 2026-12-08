"""Offline reader for the existing AstraMix grouped-v1 booster.

Desktop adaptation by OpenAI Codex. Model, feature order and traversal reference
are identified in README.md. This reader is specific to the bundled model.
"""

import hashlib
import json
from array import array
from functools import cache
from pathlib import Path

MODEL_VERSION = "grouped-v1"
MODEL_SHA256 = "e0643550122f028653e2b15fe54af58fc24e8b514ace4fb401924afc721bd729"
MODEL_PATH = Path(__file__).resolve().parent / "model" / "grouped-v1.json"


@cache
def load_model():
    try:
        raw = MODEL_PATH.read_bytes()
    except OSError as error:
        raise ValueError("The model could not be opened. Extract the entire ZIP into one folder.") from error
    if hashlib.sha256(raw).hexdigest() != MODEL_SHA256:
        raise ValueError("The model differs from the supplied grouped-v1 file. Extract a fresh copy.")

    learner = json.loads(raw)["learner"]
    trees = learner["gradient_booster"]["model"]["trees"]
    for tree in trees:
        # XGBoost compares single-precision features with single-precision thresholds.
        tree["split_conditions"] = array("f", tree["split_conditions"])
    return learner["feature_names"], float(learner["learner_model_param"]["base_score"]), trees


def predict_strength(quantities, age_days):
    names, score, trees = load_model()
    inputs = dict(quantities, age=age_days)
    features = array("f", (inputs[name] for name in names))
    for tree in trees:
        node = 0
        while tree["left_children"][node] != -1:
            feature = tree["split_indices"][node]
            threshold = tree["split_conditions"][node]
            if features[feature] < threshold:
                node = tree["left_children"][node]
            else:
                node = tree["right_children"][node]
        score += tree["base_weights"][node]
    return max(0.0, score)

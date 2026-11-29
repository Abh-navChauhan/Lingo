"""
STATISTICAL MACHINE LEARNING (SML) CORE ALGORITHMS - HANDWRITTEN, PURE PYTHON
----------------------------------------------------------------------------
Subject : BTech CSE 2nd Year - Statistical Machine Learning Lab
Project : Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Everything in this file uses only the Python standard library (math, random,
collections). scikit-learn is NEVER imported here.

Contents
  1. Data splitting     : stratified train / validation / test split
  2. Preprocessing      : missing-value imputation, Z-score scaling, one-hot encoding
  3. Baseline           : majority-class classifier (reference point)
  4. Logistic Regression: multinomial softmax + cross-entropy + L2 (bias not regularized)
  5. Decision Tree      : CART with Gini impurity, exhaustive threshold search
  6. Random Forest      : bootstrap + fresh random feature subset at EVERY split + soft voting
  7. K-Means            : K-Means++ init, Lloyd iterations, empty-cluster re-seeding,
                          multiple restarts, inertia, silhouette
  8. Cluster profiling  : inspect centroids in original units BEFORE naming clusters
  9. Metrics            : accuracy, balanced accuracy, precision, recall, F1, confusion matrix
 10. SVG chart helpers
"""

import math
import random
from collections import Counter


# ==============================================================================
# 0. SMALL HELPERS
# ==============================================================================

def is_missing(value):
    """True for None, empty strings, 'nan'/'none'/'null' strings, and float NaN."""
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    if isinstance(value, str) and value.strip().lower() in ("", "nan", "none", "null"):
        return True
    return False


def _dist_sq(a, b):
    """Squared Euclidean distance: sum_j (a_j - b_j)^2."""
    return sum((x - y) ** 2 for x, y in zip(a, b))


def euclidean_distance(a, b):
    """Euclidean distance: sqrt(sum_j (a_j - b_j)^2)."""
    return math.sqrt(_dist_sq(a, b))


# ==============================================================================
# 1. STRATIFIED TRAIN / VALIDATION / TEST SPLIT
# ==============================================================================

def stratified_train_val_test_split(
    rows,
    target_col,
    train_ratio=0.70,
    val_ratio=0.15,
    test_ratio=0.15,
    seed=42,
    min_per_class_per_split=1,
):
    """
    Split rows into three disjoint sets while keeping the class proportions
    roughly the same in each set (stratification).

    - Train      : used to fit preprocessing + model parameters.
    - Validation : used to compare models and choose hyperparameters.
    - Test       : touched ONCE, after model selection, for the final report.

    Raises ValueError if any class is too small to appear in every split.
    """
    if abs((train_ratio + val_ratio + test_ratio) - 1.0) > 1e-9:
        raise ValueError("train_ratio + val_ratio + test_ratio must sum to 1.0")

    rng = random.Random(seed)
    by_class = {}
    for row in rows:
        by_class.setdefault(row[target_col], []).append(row)

    train_rows, val_rows, test_rows = [], [], []
    for label in sorted(by_class.keys()):
        bucket = list(by_class[label])
        rng.shuffle(bucket)
        n = len(bucket)
        n_val = int(round(n * val_ratio))
        n_test = int(round(n * test_ratio))
        n_train = n - n_val - n_test
        if min(n_train, n_val, n_test) < min_per_class_per_split:
            raise ValueError(
                f"Class '{label}' has only {n} samples; cannot place at least "
                f"{min_per_class_per_split} sample(s) in each of train/val/test."
            )
        train_rows.extend(bucket[:n_train])
        val_rows.extend(bucket[n_train:n_train + n_val])
        test_rows.extend(bucket[n_train + n_val:])

    rng.shuffle(train_rows)
    rng.shuffle(val_rows)
    rng.shuffle(test_rows)
    return train_rows, val_rows, test_rows


# ==============================================================================
# 2. PREPROCESSING (FIT ON TRAINING DATA ONLY)
# ==============================================================================

class SMLStandardScaler:
    """Z-score standardization: z = (x - mean_train) / std_train (sample std, n-1)."""

    def __init__(self):
        self.means = []
        self.stds = []

    def fit(self, X):
        n = len(X)
        if n == 0:
            raise ValueError("Cannot fit SMLStandardScaler on an empty dataset.")
        n_features = len(X[0])
        self.means, self.stds = [], []
        for j in range(n_features):
            col = [row[j] for row in X]
            mean = sum(col) / n
            var = sum((v - mean) ** 2 for v in col) / max(1, n - 1)
            # Constant column -> std 1.0 so the scaled value is simply 0 (no division by zero)
            std = math.sqrt(var) if var > 1e-12 else 1.0
            self.means.append(mean)
            self.stds.append(std)
        return self

    def transform(self, X):
        return [[(row[j] - self.means[j]) / self.stds[j] for j in range(len(self.means))] for row in X]

    def inverse_transform(self, X_scaled):
        return [[row[j] * self.stds[j] + self.means[j] for j in range(len(self.means))] for row in X_scaled]

    def fit_transform(self, X):
        return self.fit(X).transform(X)


class SMLOneHotEncoder:
    """
    One-hot encoding with a stable, sorted category order per column.
    Categories never seen during training are encoded as an all-zero block.
    """

    def __init__(self):
        self.categories = {}

    def fit(self, cat_data):
        if not cat_data:
            self.categories = {}
            return self
        n_features = len(cat_data[0])
        self.categories = {j: sorted(set(row[j] for row in cat_data)) for j in range(n_features)}
        return self

    def transform(self, cat_data):
        encoded = []
        for row in cat_data:
            vec = []
            for j, val in enumerate(row):
                for c in self.categories.get(j, []):
                    vec.append(1.0 if val == c else 0.0)
            encoded.append(vec)
        return encoded


class SMLPipeline:
    """
    Complete preprocessing pipeline, fitted on TRAINING rows only:
      1. Missing numeric values  -> training median
      2. Missing categorical     -> training mode (most frequent, ties broken alphabetically)
      3. Numeric features        -> Z-score standardization
      4. Categorical features    -> one-hot encoding (unknown category -> all zeros)

    Final feature order is fixed and saved: numeric columns (given order) followed by
    one block per categorical column with categories in sorted order.
    """

    def __init__(self, num_cols, cat_cols):
        self.num_cols = list(num_cols)
        self.cat_cols = list(cat_cols)
        self.scaler = SMLStandardScaler()
        self.encoder = SMLOneHotEncoder()
        self.num_medians = {}
        self.cat_modes = {}
        self.feature_names = []
        self.is_fitted_ = False

    @staticmethod
    def _median(values):
        s = sorted(values)
        n = len(s)
        mid = n // 2
        return s[mid] if n % 2 == 1 else (s[mid - 1] + s[mid]) / 2.0

    def fit(self, rows):
        if not rows:
            raise ValueError("Cannot fit SMLPipeline on an empty dataset.")

        for col in self.num_cols:
            vals = [float(r.get(col)) for r in rows if not is_missing(r.get(col))]
            if not vals:
                raise ValueError(f"Numeric column '{col}' has no non-missing training values.")
            self.num_medians[col] = self._median(vals)

        for col in self.cat_cols:
            vals = [str(r.get(col)) for r in rows if not is_missing(r.get(col))]
            if not vals:
                raise ValueError(f"Categorical column '{col}' has no non-missing training values.")
            counts = Counter(vals)
            self.cat_modes[col] = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]

        filled = [self._fill(r)[0] for r in rows]
        self.scaler.fit([[f[c] for c in self.num_cols] for f in filled])
        self.encoder.fit([[f[c] for c in self.cat_cols] for f in filled])

        self.feature_names = list(self.num_cols)
        for j, col in enumerate(self.cat_cols):
            for c in self.encoder.categories.get(j, []):
                self.feature_names.append(f"{col}_{c}")
        self.is_fitted_ = True
        return self

    def _fill(self, row):
        """Return (filled_row, list_of_imputed_columns) using training medians/modes."""
        filled, imputed = {}, []
        for col in self.num_cols:
            v = row.get(col)
            if is_missing(v):
                filled[col] = self.num_medians[col]
                imputed.append(col)
            else:
                filled[col] = float(v)
        for col in self.cat_cols:
            v = row.get(col)
            if is_missing(v):
                filled[col] = self.cat_modes[col]
                imputed.append(col)
            else:
                filled[col] = str(v)
        return filled, imputed

    def transform_with_report(self, rows):
        """Transform rows and also report imputed columns and unknown categories per row."""
        if not self.is_fitted_:
            raise RuntimeError("SMLPipeline must be fitted before transform().")
        X, reports = [], []
        for r in rows:
            filled, imputed = self._fill(r)
            nums = self.scaler.transform([[filled[c] for c in self.num_cols]])[0]
            cats_raw = [filled[c] for c in self.cat_cols]
            cats = self.encoder.transform([cats_raw])[0]
            unknown = [
                col for j, col in enumerate(self.cat_cols)
                if cats_raw[j] not in self.encoder.categories.get(j, [])
            ]
            X.append(nums + cats)
            reports.append({"filled_row": filled, "imputed_features": imputed, "unknown_categories": unknown})
        return X, reports

    def transform(self, rows):
        return self.transform_with_report(rows)[0]

    def fit_transform(self, rows):
        return self.fit(rows).transform(rows)

    def get_feature_schema(self):
        """JSON-serializable description of exactly what the models expect."""
        return {
            "numeric_features": list(self.num_cols),
            "categorical_features": list(self.cat_cols),
            "categories": {col: list(self.encoder.categories.get(j, [])) for j, col in enumerate(self.cat_cols)},
            "feature_names": list(self.feature_names),
            "n_features": len(self.feature_names),
            "numeric_medians": {k: round(v, 6) for k, v in self.num_medians.items()},
            "categorical_modes": dict(self.cat_modes),
            "scaler_means": {c: round(m, 6) for c, m in zip(self.num_cols, self.scaler.means)},
            "scaler_stds": {c: round(s, 6) for c, s in zip(self.num_cols, self.scaler.stds)},
            "unknown_category_policy": "all-zero one-hot block",
            "missing_value_policy": "numeric -> training median, categorical -> training mode",
        }


# ==============================================================================
# 3. MAJORITY-CLASS BASELINE
# ==============================================================================

class SMLMajorityClassBaseline:
    """Always predicts the most frequent training class. Any real model must beat this."""

    def __init__(self):
        self.classes = []
        self.majority_class_ = None
        self.class_priors_ = {}

    def fit(self, X, y):
        counts = Counter(y)
        n = len(y)
        self.classes = sorted(counts)
        self.class_priors_ = {c: counts[c] / n for c in self.classes}
        self.majority_class_ = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        return self

    def predict_proba(self, X):
        return [[self.class_priors_[c] for c in self.classes] for _ in X]

    def predict(self, X):
        return [self.majority_class_ for _ in X]


# ==============================================================================
# 4. MULTINOMIAL LOGISTIC REGRESSION (PRIMARY CLASSIFIER)
# ==============================================================================

class SMLLogisticRegression:
    """
    Multinomial (softmax) Logistic Regression trained with full-batch gradient descent.

    Each sample x gets a bias term prepended: x_b = [1, x_1, ..., x_d].
    Weight matrix W has shape (K classes, d + 1); column 0 is the bias b_k.

      z_k      = w_k . x_b
      p_k      = exp(z_k - max(z)) / sum_j exp(z_j - max(z))        (stable softmax)
      Loss J   = -(1/N) sum_i log p_{i, y_i}  +  (lambda / 2) * sum_k sum_{j>=1} W[k][j]^2
      dJ/dW[k][j] = (1/N) sum_i (p_ik - 1[y_i = k]) * x_ij  +  lambda * W[k][j]   (j >= 1)
      dJ/dW[k][0] = (1/N) sum_i (p_ik - 1[y_i = k])                            (bias: no L2)
      Update   : W <- W - learning_rate * dJ/dW
    """

    def __init__(self, lr=0.1, n_iters=300, l2_reg=0.001, random_state=42):
        self.lr = lr
        self.n_iters = n_iters
        self.l2_reg = l2_reg
        self.random_state = random_state  # kept for API symmetry; zero init is deterministic
        self.classes = []
        self.weights = []
        self.loss_history_ = []

    # ---- softmax --------------------------------------------------------
    @staticmethod
    def softmax(z):
        m = max(z)
        exps = [math.exp(v - m) for v in z]
        s = sum(exps)
        return [e / s for e in exps]

    _softmax = softmax  # backward-compatible alias

    # ---- loss and gradient ---------------------------------------------
    def compute_loss_and_gradient(self, Xb, y_idx, W, l2_reg=None):
        """
        Regularized cross-entropy loss and its exact gradient.
        Xb    : rows that already include the leading 1.0 bias term
        y_idx : integer class index per row
        """
        lam = self.l2_reg if l2_reg is None else l2_reg
        n = len(Xb)
        k = len(W)
        d = len(W[0])
        grad = [[0.0] * d for _ in range(k)]
        data_loss = 0.0

        for xi, yi in zip(Xb, y_idx):
            logits = [sum(w * x for w, x in zip(Wc, xi)) for Wc in W]
            m = max(logits)
            exps = [math.exp(z - m) for z in logits]
            s = sum(exps)
            # -log p_y computed with log-sum-exp for numerical stability
            data_loss += -(logits[yi] - m - math.log(s))
            for c in range(k):
                err = exps[c] / s - (1.0 if c == yi else 0.0)
                if err != 0.0:
                    grad[c] = [g + err * x for g, x in zip(grad[c], xi)]

        data_loss /= n
        l2_sum = 0.0
        for c in range(k):
            grad[c][0] /= n  # bias: no regularization
            for j in range(1, d):
                grad[c][j] = grad[c][j] / n + lam * W[c][j]
                l2_sum += W[c][j] ** 2
        return data_loss + 0.5 * lam * l2_sum, grad

    # ---- training -------------------------------------------------------
    def fit(self, X, y):
        self.classes = sorted(set(y))
        if len(self.classes) < 2:
            raise ValueError("Logistic Regression needs at least two classes.")
        idx = {c: i for i, c in enumerate(self.classes)}
        y_idx = [idx[v] for v in y]
        Xb = [[1.0] + list(row) for row in X]
        k, d = len(self.classes), len(Xb[0])

        # Softmax cross-entropy with L2 is convex, so zero initialization is valid and reproducible.
        W = [[0.0] * d for _ in range(k)]
        history = []
        for _ in range(self.n_iters):
            loss, grad = self.compute_loss_and_gradient(Xb, y_idx, W)
            history.append(loss)
            for c in range(k):
                W[c] = [w - self.lr * g for w, g in zip(W[c], grad[c])]
        final_loss, _ = self.compute_loss_and_gradient(Xb, y_idx, W)
        history.append(final_loss)

        self.weights = W
        self.loss_history_ = history  # length n_iters + 1 (loss before each update + final loss)
        return self

    # ---- inference ------------------------------------------------------
    def predict_proba(self, X):
        out = []
        for row in X:
            xb = [1.0] + list(row)
            out.append(self.softmax([sum(w * x for w, x in zip(Wc, xb)) for Wc in self.weights]))
        return out

    def predict(self, X):
        return [self.classes[p.index(max(p))] for p in self.predict_proba(X)]

    # ---- explainability -------------------------------------------------
    def get_feature_weights(self, feature_names):
        return {
            cls: {
                "bias": round(self.weights[ci][0], 6),
                "weights": {f: round(self.weights[ci][j + 1], 6) for j, f in enumerate(feature_names)},
            }
            for ci, cls in enumerate(self.classes)
        }

    def explain_prediction(self, x_row, feature_names, top_k=5):
        """Per-feature contribution weight_j * x_j to the predicted class logit."""
        probs = self.predict_proba([x_row])[0]
        ci = probs.index(max(probs))
        w = self.weights[ci]
        contribs = [
            {
                "feature": f,
                "weight": round(w[j + 1], 4),
                "scaled_value": round(x_row[j], 4),
                "contribution": round(w[j + 1] * x_row[j], 4),
            }
            for j, f in enumerate(feature_names)
        ]
        contribs.sort(key=lambda c: abs(c["contribution"]), reverse=True)
        return contribs[:top_k]


# ==============================================================================
# 5. DECISION TREE (CART, GINI IMPURITY)
# ==============================================================================

def gini_impurity(class_counts):
    """Gini(S) = 1 - sum_c p_c^2 where p_c = count_c / |S|. Empty set -> 0."""
    n = sum(class_counts)
    if n == 0:
        return 0.0
    return 1.0 - sum((c / n) ** 2 for c in class_counts)


def weighted_child_impurity(left_counts, right_counts):
    """(|L| / |S|) * Gini(L) + (|R| / |S|) * Gini(R)."""
    n_l, n_r = sum(left_counts), sum(right_counts)
    n = n_l + n_r
    if n == 0:
        return 0.0
    return (n_l / n) * gini_impurity(left_counts) + (n_r / n) * gini_impurity(right_counts)


class SMLDecisionNode:
    def __init__(self, feature=None, threshold=None, left=None, right=None,
                 probs=None, value=None, samples=0, gini=0.0, class_counts=None):
        self.feature = feature
        self.threshold = threshold
        self.left = left
        self.right = right
        self.probs = probs
        self.value = value
        self.samples = samples
        self.gini = gini
        self.class_counts = class_counts

    @property
    def is_leaf(self):
        return self.value is not None


class SMLDecisionTreeClassifier:
    """
    CART classification tree.

    At every node, for each candidate feature, samples are sorted by that feature and
    EVERY boundary between two different consecutive values is evaluated as a threshold
    (midpoint). Duplicate values are never split apart, and constant features are skipped.

      gain = Gini(parent) - [ |L|/|S| Gini(L) + |R|/|S| Gini(R) ]

    The split with the largest gain is chosen. A node becomes a leaf when:
      depth == max_depth, samples < min_samples_split, node is pure,
      or no split leaves at least min_samples_leaf samples on both sides with gain > 0.

    Feature importance = Mean Decrease in Impurity (MDI):
      importance_f = sum over nodes split on f of (n_node / n_root) * gain, normalized to sum 1.

    max_features (int or None) = number of features randomly sampled at EACH split
    (used by Random Forest). None means all features are considered.
    """

    def __init__(self, max_depth=5, min_samples_split=2, min_samples_leaf=1,
                 max_features=None, random_state=42):
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.min_samples_leaf = min_samples_leaf
        self.max_features = max_features
        self.random_state = random_state
        self.root = None
        self.classes = []
        self.feature_importances_ = []
        self.n_nodes_ = 0
        self.depth_ = 0

    def _gini(self, y_sub):
        """Gini impurity of a list of labels (convenience wrapper)."""
        return gini_impurity(list(Counter(y_sub).values()))

    # ---- training -------------------------------------------------------
    def fit(self, X, y):
        classes = sorted(set(y))
        idx = {c: i for i, c in enumerate(classes)}
        self._fit_indices(X, [idx[v] for v in y], classes)
        return self

    def _fit_indices(self, X, y_idx, classes):
        if not X:
            raise ValueError("Cannot fit a tree on an empty dataset.")
        self.classes = list(classes)
        self.n_features_ = len(X[0])
        self._rng = random.Random(self.random_state)
        self._importance_raw = [0.0] * self.n_features_
        self.n_nodes_ = 0
        self.depth_ = 0
        self.root = self._build(X, y_idx, 0, len(y_idx))
        total = sum(self._importance_raw)
        self.feature_importances_ = (
            [v / total for v in self._importance_raw] if total > 0 else [0.0] * self.n_features_
        )
        self._rng = None
        self._importance_raw = None
        return self

    def _class_counts(self, y_idx):
        counts = [0] * len(self.classes)
        for v in y_idx:
            counts[v] += 1
        return counts

    def _build(self, X, y_idx, depth, n_root):
        n = len(y_idx)
        counts = self._class_counts(y_idx)
        probs = [c / n for c in counts]
        majority = counts.index(max(counts))  # ties -> lowest class index (deterministic)
        node_gini = gini_impurity(counts)
        self.n_nodes_ += 1
        self.depth_ = max(self.depth_, depth)

        def leaf():
            return SMLDecisionNode(probs=probs, value=self.classes[majority], samples=n,
                                   gini=node_gini, class_counts=counts)

        if ((self.max_depth is not None and depth >= self.max_depth)
                or n < self.min_samples_split
                or n < 2 * self.min_samples_leaf
                or node_gini == 0.0):
            return leaf()

        n_feat = self.n_features_
        m = self.max_features
        if m is not None and m < n_feat:
            feat_indices = self._rng.sample(range(n_feat), m)  # fresh subset at every split
        else:
            feat_indices = range(n_feat)

        feat, thr, gain = self._best_split(X, y_idx, feat_indices, counts, node_gini)
        if feat is None or gain <= 1e-12:
            return leaf()

        self._importance_raw[feat] += (n / n_root) * gain

        left_X, left_y, right_X, right_y = [], [], [], []
        for row, label in zip(X, y_idx):
            if row[feat] <= thr:
                left_X.append(row)
                left_y.append(label)
            else:
                right_X.append(row)
                right_y.append(label)

        return SMLDecisionNode(
            feature=feat, threshold=thr,
            left=self._build(left_X, left_y, depth + 1, n_root),
            right=self._build(right_X, right_y, depth + 1, n_root),
            probs=probs, samples=n, gini=node_gini, class_counts=counts,
        )

    def _best_split(self, X, y_idx, feat_indices, parent_counts, parent_gini):
        n = len(y_idx)
        msl = self.min_samples_leaf
        best_gain, best_feat, best_thr = 0.0, None, None

        for f in feat_indices:
            order = sorted(range(n), key=lambda i: X[i][f])
            if X[order[0]][f] == X[order[-1]][f]:
                continue  # constant feature at this node
            left = [0] * len(parent_counts)
            right = list(parent_counts)
            for pos in range(n - 1):
                i = order[pos]
                c = y_idx[i]
                left[c] += 1
                right[c] -= 1
                v, v_next = X[i][f], X[order[pos + 1]][f]
                if v == v_next:
                    continue  # never separate duplicate values
                n_l = pos + 1
                if n_l < msl or (n - n_l) < msl:
                    continue
                gain = parent_gini - weighted_child_impurity(left, right)
                if gain > best_gain + 1e-12:
                    best_gain, best_feat, best_thr = gain, f, (v + v_next) / 2.0
        return best_feat, best_thr, best_gain

    # ---- inference ------------------------------------------------------
    def _predict_row(self, node, row):
        while not node.is_leaf:
            node = node.left if row[node.feature] <= node.threshold else node.right
        return node.probs

    def predict_proba(self, X):
        return [list(self._predict_row(self.root, row)) for row in X]

    def predict(self, X):
        return [self.classes[p.index(max(p))] for p in self.predict_proba(X)]

    def export_rules(self, feature_names, max_rules=10):
        """Human-readable IF-THEN rules (one per leaf), sorted by number of training samples."""
        rules = []

        def walk(node, conds):
            if node.is_leaf:
                conf = round(max(node.probs) * 100, 1)
                body = " AND ".join(conds) if conds else "(root)"
                rules.append({
                    "conditions": list(conds),
                    "predicted_class": node.value,
                    "confidence_pct": conf,
                    "samples": node.samples,
                    "rule_text": f"IF {body} THEN {node.value} (conf: {conf}%, n={node.samples})",
                })
                return
            name = feature_names[node.feature]
            t = round(node.threshold, 3)
            walk(node.left, conds + [f"{name} <= {t}"])
            walk(node.right, conds + [f"{name} > {t}"])

        if self.root is not None:
            walk(self.root, [])
        rules.sort(key=lambda r: r["samples"], reverse=True)
        return rules[:max_rules]


# ==============================================================================
# 6. RANDOM FOREST (BAGGING + PER-SPLIT FEATURE SAMPLING + SOFT VOTING)
# ==============================================================================

class SMLRandomForestClassifier:
    """
    Random Forest:
      1. For each tree b = 1..B draw a bootstrap sample of size N (sampling WITH replacement).
      2. Grow a CART tree on it; at EVERY split only `max_features` randomly chosen
         features are considered (default floor(sqrt(d))).
      3. Soft voting: P(y = k | x) = (1/B) * sum_b P_b(y = k | x).
    All randomness comes from one random.Random(random_state), so results are reproducible.
    Aggregate feature importance = average of each tree's normalized MDI importance.
    """

    def __init__(self, n_estimators=50, max_depth=8, min_samples_split=2,
                 min_samples_leaf=1, max_features="sqrt", bootstrap=True, random_state=42):
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.min_samples_leaf = min_samples_leaf
        self.max_features = max_features
        self.bootstrap = bootstrap
        self.random_state = random_state
        self.trees = []
        self.classes = []
        self.feature_importances_ = []
        self.max_features_ = None

    def _resolve_max_features(self, n_features):
        mf = self.max_features
        if mf is None:
            return n_features
        if mf == "sqrt":
            return max(1, int(math.sqrt(n_features)))
        if mf == "log2":
            return max(1, int(math.log2(n_features)))
        if isinstance(mf, float):
            return max(1, int(mf * n_features))
        return max(1, min(int(mf), n_features))

    def fit(self, X, y):
        rng = random.Random(self.random_state)
        self.classes = sorted(set(y))
        idx = {c: i for i, c in enumerate(self.classes)}
        y_idx = [idx[v] for v in y]
        n, n_features = len(X), len(X[0])
        self.max_features_ = self._resolve_max_features(n_features)
        self.trees = []
        importance_sum = [0.0] * n_features

        for _ in range(self.n_estimators):
            if self.bootstrap:
                sample = [rng.randrange(n) for _ in range(n)]
            else:
                sample = list(range(n))
            tree = SMLDecisionTreeClassifier(
                max_depth=self.max_depth,
                min_samples_split=self.min_samples_split,
                min_samples_leaf=self.min_samples_leaf,
                max_features=self.max_features_,
                random_state=rng.randrange(2 ** 31 - 1),
            )
            tree._fit_indices([X[i] for i in sample], [y_idx[i] for i in sample], self.classes)
            self.trees.append(tree)
            importance_sum = [a + b for a, b in zip(importance_sum, tree.feature_importances_)]

        total = sum(importance_sum)
        self.feature_importances_ = (
            [v / total for v in importance_sum] if total > 0 else [0.0] * n_features
        )
        return self

    def predict_proba(self, X):
        k = len(self.classes)
        b = len(self.trees)
        out = []
        for row in X:
            acc = [0.0] * k
            for tree in self.trees:
                p = tree._predict_row(tree.root, row)
                for c in range(k):
                    acc[c] += p[c]
            out.append([a / b for a in acc])
        return out

    def predict(self, X):
        return [self.classes[p.index(max(p))] for p in self.predict_proba(X)]


# ==============================================================================
# 7. K-MEANS CLUSTERING
# ==============================================================================

def silhouette_score(X, labels, sample_size=None, random_state=42):
    """
    Mean silhouette coefficient.
      a(i) = mean distance from i to the other points of its own cluster
      b(i) = smallest mean distance from i to the points of any other cluster
      s(i) = (b(i) - a(i)) / max(a(i), b(i)),   s(i) = 0 for singleton clusters
    Returns 0.0 if fewer than two clusters are present.
    If sample_size < n, a reproducible random subset is used (O(n^2) cost).
    """
    n = len(X)
    idx = list(range(n))
    if sample_size is not None and sample_size < n:
        idx = random.Random(random_state).sample(idx, sample_size)
    pts = [X[i] for i in idx]
    labs = [labels[i] for i in idx]
    m = len(pts)
    if len(set(labs)) < 2:
        return 0.0

    dist = [[0.0] * m for _ in range(m)]
    for i in range(m):
        for j in range(i + 1, m):
            d = euclidean_distance(pts[i], pts[j])
            dist[i][j] = d
            dist[j][i] = d

    clusters = sorted(set(labs))
    scores = []
    for i in range(m):
        sums = {c: 0.0 for c in clusters}
        counts = {c: 0 for c in clusters}
        for j in range(m):
            if j != i:
                sums[labs[j]] += dist[i][j]
                counts[labs[j]] += 1
        own = labs[i]
        if counts[own] == 0:
            scores.append(0.0)
            continue
        a = sums[own] / counts[own]
        b = min(sums[c] / counts[c] for c in clusters if c != own and counts[c] > 0)
        denom = max(a, b)
        scores.append((b - a) / denom if denom > 0 else 0.0)
    return sum(scores) / m


class SMLKMeans:
    """
    K-Means clustering (Lloyd's algorithm).

      Objective (inertia / WCSS): J = sum_k sum_{x in C_k} ||x - mu_k||^2
      Init      : K-Means++ (next centroid chosen with probability proportional to D(x)^2)
                  or an explicit list of starting centroids.
      Assign    : each point -> nearest centroid (squared Euclidean distance)
      Update    : mu_k = mean of points assigned to cluster k
      Empty     : an empty cluster is re-seeded at the point farthest from its current centroid
      Converge  : stop when max centroid movement^2 <= tol AND assignments stop changing,
                  or after max_iter iterations
      Restarts  : n_init independent K-Means++ runs; the lowest-inertia run is kept

    Cluster IDs are arbitrary numbers. Descriptive names are only assigned later by
    `name_clusters_from_profiles`, after centroids are inspected in original units.
    """

    def __init__(self, k=3, max_iter=300, tol=1e-6, n_init=5, init="k-means++", random_state=42):
        self.k = k
        self.max_iter = max_iter
        self.tol = tol
        self.n_init = n_init
        self.init = init
        self.random_state = random_state
        self.centroids = []
        self.labels_ = []
        self.inertia_ = 0.0
        self.n_iter_ = 0
        self.converged_ = False
        self.empty_cluster_reseeds_ = 0
        self.run_inertias_ = []
        self.cluster_names_ = {}
        self.cluster_descriptions_ = {}

    _dist_sq = staticmethod(_dist_sq)

    def _kmeanspp_init(self, X, rng):
        n = len(X)
        first = rng.randrange(n)
        centroids = [list(X[first])]
        chosen = {first}
        while len(centroids) < self.k:
            d2 = [min(_dist_sq(x, c) for c in centroids) for x in X]
            total = sum(d2)
            if total <= 0:
                remaining = [i for i in range(n) if i not in chosen]
                pick = rng.choice(remaining)
            else:
                r = rng.random() * total
                cum, pick = 0.0, None
                for i, d in enumerate(d2):
                    cum += d
                    if cum >= r and d > 0:
                        pick = i
                        break
                if pick is None:
                    pick = max(range(n), key=lambda i: d2[i])
            chosen.add(pick)
            centroids.append(list(X[pick]))
        return centroids

    def assign_labels(self, X, centroids):
        return [min(range(len(centroids)), key=lambda c, x=x: _dist_sq(x, centroids[c])) for x in X]

    def compute_centroids(self, X, labels, previous_centroids):
        """Mean of the points in each cluster. Returns (centroids, empty_cluster_ids)."""
        n_features = len(X[0])
        sums = [[0.0] * n_features for _ in range(self.k)]
        counts = [0] * self.k
        for x, lab in zip(X, labels):
            counts[lab] += 1
            sums[lab] = [s + v for s, v in zip(sums[lab], x)]
        new, empty = [], []
        for c in range(self.k):
            if counts[c] == 0:
                new.append(list(previous_centroids[c]))
                empty.append(c)
            else:
                new.append([s / counts[c] for s in sums[c]])
        return new, empty

    def _reseed_empty(self, X, labels, centroids, empty):
        """
        Move each empty centroid onto a farthest observation, preferring points
        from clusters with count > 1 so reseeding never empties a singleton cluster.
        """
        labels = list(labels)
        counts = Counter(labels)
        used = set()
        for c in empty:
            best_i, best_d = None, -1.0
            # First pass: only consider points from non-singleton clusters (count > 1)
            for i, x in enumerate(X):
                if i in used or counts[labels[i]] <= 1:
                    continue
                d = _dist_sq(x, centroids[labels[i]])
                if d > best_d:
                    best_i, best_d = i, d
            # Fallback only if no cluster has > 1 observation
            if best_i is None:
                for i, x in enumerate(X):
                    if i in used:
                        continue
                    d = _dist_sq(x, centroids[labels[i]])
                    if d > best_d:
                        best_i, best_d = i, d
            used.add(best_i)
            old_c = labels[best_i]
            counts[old_c] -= 1
            counts[c] += 1
            centroids[c] = list(X[best_i])
            labels[best_i] = c
        return centroids, labels

    def _single_run(self, X, rng, init_centroids=None):
        centroids = [list(c) for c in init_centroids] if init_centroids else self._kmeanspp_init(X, rng)
        labels = self.assign_labels(X, centroids)
        reseeds, converged, n_iter = 0, False, 0
        for it in range(1, self.max_iter + 1):
            n_iter = it
            new, empty = self.compute_centroids(X, labels, centroids)
            if empty:
                new, labels = self._reseed_empty(X, labels, new, empty)
                reseeds += len(empty)
                new, _ = self.compute_centroids(X, labels, new)
            shift = max(_dist_sq(a, b) for a, b in zip(centroids, new))
            centroids = new
            new_labels = self.assign_labels(X, centroids)
            if shift <= self.tol and new_labels == labels and not empty:
                converged = True
                labels = new_labels
                break
            labels = new_labels
        inertia = sum(_dist_sq(x, centroids[lab]) for x, lab in zip(X, labels))
        return {"centroids": centroids, "labels": labels, "inertia": inertia,
                "n_iter": n_iter, "converged": converged, "reseeds": reseeds}

    def fit(self, X):
        if len(X) < self.k:
            raise ValueError(f"Need at least k={self.k} samples, got {len(X)}.")
        rng = random.Random(self.random_state)
        explicit = None if isinstance(self.init, str) else self.init
        runs = 1 if explicit is not None else max(1, self.n_init)
        best, inertias = None, []
        for _ in range(runs):
            result = self._single_run(X, random.Random(rng.randrange(2 ** 31 - 1)), explicit)
            inertias.append(result["inertia"])
            if best is None or result["inertia"] < best["inertia"] - 1e-12:
                best = result
        self.centroids = best["centroids"]
        self.labels_ = best["labels"]
        self.inertia_ = best["inertia"]
        self.n_iter_ = best["n_iter"]
        self.converged_ = best["converged"]
        self.empty_cluster_reseeds_ = best["reseeds"]
        self.run_inertias_ = inertias
        self.cluster_names_ = {c: f"Cluster {c}" for c in range(self.k)}
        self.cluster_descriptions_ = {}
        return self

    def predict(self, X):
        return self.assign_labels(X, self.centroids)

    def silhouette_score(self, X, labels, sample_size=None, random_state=42):
        return silhouette_score(X, labels, sample_size=sample_size, random_state=random_state)


def compute_kmeans_elbow(X, k_values=(2, 3, 4, 5), n_init=5, max_iter=300,
                         random_state=42, silhouette_sample_size=None):
    """Inertia and silhouette for several K values (elbow + silhouette analysis)."""
    results = []
    for k in k_values:
        km = SMLKMeans(k=k, max_iter=max_iter, n_init=n_init, random_state=random_state).fit(X)
        sil = silhouette_score(X, km.labels_, sample_size=silhouette_sample_size, random_state=random_state)
        results.append({"k": k, "inertia": round(km.inertia_, 4), "silhouette_score": round(sil, 4),
                        "converged": km.converged_, "n_iter": km.n_iter_})
    return results


# ==============================================================================
# 8. CLUSTER PROFILING -> NAMING (NAMES ONLY AFTER INSPECTING CENTROIDS)
# ==============================================================================

def profile_kmeans_clusters(kmeans, scaler, feature_names, X_cluster):
    """Describe every centroid in ORIGINAL units (inverse Z-score) plus cluster sizes."""
    original = scaler.inverse_transform(kmeans.centroids)
    labels = kmeans.predict(X_cluster)
    counts = Counter(labels)
    total = max(1, len(labels))
    profiles = []
    for c in range(kmeans.k):
        profiles.append({
            "cluster_id": c,
            "train_count": counts.get(c, 0),
            "train_share_pct": round(100.0 * counts.get(c, 0) / total, 1),
            "centroid_standardized": {f: round(v, 4) for f, v in zip(feature_names, kmeans.centroids[c])},
            "centroid_original_scale": {f: round(v, 4) for f, v in zip(feature_names, original[c])},
        })
    return profiles


def name_clusters_from_profiles(profiles, min_accuracy_gap=0.05):
    """
    Assign descriptive names from INSPECTED centroid values using a transparent rule:
      1. Rank clusters by mean centroid accuracy = (previous_accuracy + topic_accuracy) / 2.
      2. If any two neighbouring clusters differ by < min_accuracy_gap, the clusters are not
         clearly separated -> fall back to neutral names ("Learner Segment A", ...).
      3. Otherwise: top cluster -> "Rapid Fluent Achievers" if it also has the fastest mean
         response time, else "High-Accuracy Deliberate Learners"; bottom cluster ->
         "Foundation-Building Learners"; middle cluster(s) -> "Steady Methodical Learners".
    Returns (names: {id: name}, descriptions: {id: text}, rule_info: dict).
    """
    def acc(p):
        c = p["centroid_original_scale"]
        return (c.get("previous_accuracy", 0.0) + c.get("topic_accuracy", 0.0)) / 2.0

    ranked = sorted(profiles, key=acc, reverse=True)
    gaps = [acc(ranked[i]) - acc(ranked[i + 1]) for i in range(len(ranked) - 1)]
    separated = all(g >= min_accuracy_gap for g in gaps)

    names, descriptions = {}, {}
    for rank, p in enumerate(ranked):
        c = p["centroid_original_scale"]
        cid = p["cluster_id"]
        if not separated:
            name = f"Learner Segment {chr(ord('A') + rank)}"
        elif rank == 0:
            fastest = min(profiles, key=lambda q: q["centroid_original_scale"].get("avg_response_time", 0.0))
            name = ("Rapid Fluent Achievers" if fastest["cluster_id"] == cid
                    else "High-Accuracy Deliberate Learners")
        elif rank == len(ranked) - 1:
            name = "Foundation-Building Learners"
        else:
            name = "Steady Methodical Learners" if len(ranked) == 3 else f"Developing Learners (Tier {rank})"
        names[cid] = name
        descriptions[cid] = (
            f"Exploratory centroid profile: mean accuracy {acc(p):.2f}, response time "
            f"{c.get('avg_response_time', 0.0):.1f}s, attempts {c.get('num_attempts', 0.0):.1f}, "
            f"consistency {c.get('learning_consistency', 0.0):.2f}."
        )
    rule_info = {
        "rule": "rank by mean centroid accuracy; descriptive names only if neighbouring gap >= "
                f"{min_accuracy_gap}",
        "accuracy_gaps": [round(g, 4) for g in gaps],
        "centroid_accuracy_gap_met": separated,
        "caveat": (
            "Descriptive names summarize centroid ordering only; check silhouette score before "
            "treating clusters as discrete natural learner categories."
        ),
    }
    return names, descriptions, rule_info


# ==============================================================================
# 9. EVALUATION METRICS
# ==============================================================================

def accuracy_score(y_true, y_pred):
    if not y_true:
        return 0.0
    return round(sum(1 for a, b in zip(y_true, y_pred) if a == b) / len(y_true), 4)


def confusion_matrix(y_true, y_pred, labels):
    """cm[i][j] = number of samples with true class labels[i] predicted as labels[j]."""
    idx = {l: i for i, l in enumerate(labels)}
    cm = [[0] * len(labels) for _ in labels]
    for t, p in zip(y_true, y_pred):
        if t in idx and p in idx:
            cm[idx[t]][idx[p]] += 1
    return cm


def balanced_accuracy_score(y_true, y_pred, labels=None):
    """Mean of per-class recall over classes present in y_true."""
    labels = labels or sorted(set(y_true))
    recalls = []
    for c in labels:
        support = sum(1 for t in y_true if t == c)
        if support == 0:
            continue
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == c and p == c)
        recalls.append(tp / support)
    return round(sum(recalls) / len(recalls), 4) if recalls else 0.0


def classification_report(y_true, y_pred, labels):
    cm = confusion_matrix(y_true, y_pred, labels)
    k = len(labels)
    total = max(1, len(y_true))
    report = {}
    mp = mr = mf = wp = wr = wf = 0.0
    for i, lbl in enumerate(labels):
        tp = cm[i][i]
        fp = sum(cm[r][i] for r in range(k) if r != i)
        fn = sum(cm[i][c] for c in range(k) if c != i)
        support = sum(cm[i])
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        report[lbl] = {"precision": round(prec, 4), "recall": round(rec, 4),
                       "f1-score": round(f1, 4), "support": support}
        mp, mr, mf = mp + prec, mr + rec, mf + f1
        wp, wr, wf = wp + prec * support, wr + rec * support, wf + f1 * support
    report["accuracy"] = accuracy_score(y_true, y_pred)
    report["balanced_accuracy"] = balanced_accuracy_score(y_true, y_pred, labels)
    report["macro avg"] = {"precision": round(mp / k, 4), "recall": round(mr / k, 4),
                           "f1-score": round(mf / k, 4), "support": len(y_true)}
    report["weighted avg"] = {"precision": round(wp / total, 4), "recall": round(wr / total, 4),
                              "f1-score": round(wf / total, 4), "support": len(y_true)}
    return report


def evaluate_classifier(y_true, y_pred, labels):
    """All metrics used in the project for one set of predictions."""
    rep = classification_report(y_true, y_pred, labels)
    return {
        "accuracy": rep["accuracy"],
        "balanced_accuracy": rep["balanced_accuracy"],
        "macro_f1": rep["macro avg"]["f1-score"],
        "weighted_f1": rep["weighted avg"]["f1-score"],
        "macro_precision": rep["macro avg"]["precision"],
        "macro_recall": rep["macro avg"]["recall"],
        "per_class": {l: rep[l] for l in labels},
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels),
        "confusion_matrix_labels": list(labels),
        "classification_report": rep,
        "n_samples": len(y_true),
    }


# ==============================================================================
# 10. SVG CHART HELPERS
# ==============================================================================

def generate_confusion_matrix_svg(cm, labels, title="Confusion Matrix"):
    n = len(labels)
    cell, pad = 80, 100
    w = h = pad * 2 + n * cell
    max_val = max(max(r) for r in cm) or 1
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" style="background:#0f172a; font-family:sans-serif;">',
           f'<text x="{w/2}" y="40" text-anchor="middle" fill="#f8fafc" font-size="16" font-weight="bold">{title}</text>',
           f'<text x="{w/2}" y="65" text-anchor="middle" fill="#94a3b8" font-size="12">Predicted Class &rarr;</text>']
    for i in range(n):
        svg.append(f'<text x="{pad - 15}" y="{pad + i*cell + cell/2 + 5}" text-anchor="end" fill="#cbd5e1" font-size="13">{labels[i]}</text>')
        svg.append(f'<text x="{pad + i*cell + cell/2}" y="{pad - 10}" text-anchor="middle" fill="#cbd5e1" font-size="13">{labels[i]}</text>')
        for j in range(n):
            val = cm[i][j]
            alpha = max(0.12, val / max_val)
            color = f"rgba(59,130,246,{alpha:.3f})" if i == j else f"rgba(239,68,68,{alpha*0.8:.3f})"
            x, y = pad + j * cell, pad + i * cell
            svg.append(f'<rect x="{x}" y="{y}" width="{cell}" height="{cell}" fill="{color}" stroke="#334155" rx="4"/>')
            svg.append(f'<text x="{x + cell/2}" y="{y + cell/2 + 6}" text-anchor="middle" fill="#fff" font-size="16" font-weight="bold">{val}</text>')
    svg.append(f'<text x="25" y="{h/2}" transform="rotate(-90 25 {h/2})" text-anchor="middle" fill="#94a3b8" font-size="12">True Class</text>')
    svg.append("</svg>")
    return "\n".join(svg)


def generate_model_comparison_svg(comparison_data):
    w, h = 820, 400
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" style="background:#0f172a; font-family:sans-serif;">',
           f'<text x="{w/2}" y="35" text-anchor="middle" fill="#f8fafc" font-size="18" font-weight="bold">Model Comparison on Final Test Set (SYNTHETIC data)</text>',
           f'<text x="{w/2}" y="58" text-anchor="middle" fill="#94a3b8" font-size="12">Macro-F1, Balanced Accuracy, Accuracy - not real-world learner performance</text>']
    models = list(comparison_data.keys())
    metrics = ["macro_f1", "balanced_accuracy", "accuracy"]
    colors = ["#10b981", "#8b5cf6", "#3b82f6"]
    pad_l, pad_t, chart_w, chart_h = 80, 80, 700, 240
    group_w = chart_w / max(1, len(models))
    for v in (0.2, 0.4, 0.6, 0.8, 1.0):
        y = pad_t + chart_h - v * chart_h
        svg.append(f'<line x1="{pad_l}" y1="{y}" x2="{pad_l + chart_w}" y2="{y}" stroke="#334155" stroke-dasharray="3,3"/>')
        svg.append(f'<text x="{pad_l - 8}" y="{y + 4}" text-anchor="end" fill="#64748b" font-size="11">{int(v*100)}%</text>')
    bar_w = 24
    for mi, name in enumerate(models):
        tm = comparison_data[name].get("test_metrics", comparison_data[name])
        gx = pad_l + mi * group_w + (group_w - 3 * (bar_w + 4)) / 2
        for bi, met in enumerate(metrics):
            val = tm.get(met, 0.0)
            bh = val * chart_h
            bx, by = gx + bi * (bar_w + 4), pad_t + chart_h - bh
            svg.append(f'<rect x="{bx}" y="{by}" width="{bar_w}" height="{bh}" fill="{colors[bi]}" rx="3"/>')
            svg.append(f'<text x="{bx + bar_w/2}" y="{by - 5}" text-anchor="middle" fill="#e2e8f0" font-size="9">{val:.2f}</text>')
        svg.append(f'<text x="{gx + 1.5*(bar_w+4)}" y="{pad_t + chart_h + 22}" text-anchor="middle" fill="#cbd5e1" font-size="11">{name.replace("Multinomial ", "")}</text>')
    for li, (col, lbl) in enumerate(zip(colors, ["Macro F1", "Balanced Acc.", "Accuracy"])):
        lx = pad_l + li * 160 + 120
        svg.append(f'<rect x="{lx}" y="{h - 30}" width="14" height="14" fill="{col}" rx="3"/>')
        svg.append(f'<text x="{lx + 20}" y="{h - 18}" fill="#cbd5e1" font-size="12">{lbl}</text>')
    svg.append("</svg>")
    return "\n".join(svg)

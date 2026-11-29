"""
STATISTICAL MACHINE LEARNING (SML) CORE ALGORITHMS IMPLEMENTED FROM SCRATCH
----------------------------------------------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Pure Python implementations of all four core SML algorithms (zero scikit-learn
dependency in production):
1. Multinomial Logistic Regression (Softmax + Cross-Entropy + L2 Regularization)
2. Decision Tree Classifier (CART Recursive Binary Splitting + Gini Impurity)
3. Random Forest Classifier (Bootstrap Aggregating + Per-Split Random Subspace)
4. K-Means Clustering (K-Means++ Init + Lloyd's Algorithm + Dynamic Profiling)
5. Statistical Preprocessing (Z-Score StandardScaler + OneHotEncoder)
6. Stratified Train / Validation / Test Splitting & Evaluation Metrics
"""

import math
import random
from collections import Counter


# ==============================================================================
# 1. STRATIFIED DATA SPLITTING (PREVENTS DATA LEAKAGE)
# ==============================================================================

def stratified_train_val_test_split(
    rows,
    target_col,
    train_ratio=0.60,
    val_ratio=0.20,
    test_ratio=0.20,
    seed=42,
):
    """
    Splits rows into disjoint, class-stratified (train, val, test) sets.
    Validation set is used for hyperparameter tuning & model comparison.
    Test set is strictly held out for final unbiased reporting.
    """
    if abs((train_ratio + val_ratio + test_ratio) - 1.0) > 1e-6:
        raise ValueError("train_ratio + val_ratio + test_ratio must sum to 1.0")

    rng = random.Random(seed)
    by_class = {}
    for row in rows:
        label = row[target_col]
        by_class.setdefault(label, []).append(row)

    train_rows, val_rows, test_rows = [], [], []
    for label in sorted(by_class.keys()):
        bucket = list(by_class[label])
        rng.shuffle(bucket)
        n = len(bucket)
        n_test = int(round(n * test_ratio))
        n_val = int(round(n * val_ratio))
        n_train = n - n_val - n_test

        train_rows.extend(bucket[:n_train])
        val_rows.extend(bucket[n_train : n_train + n_val])
        test_rows.extend(bucket[n_train + n_val :])

    rng.shuffle(train_rows)
    rng.shuffle(val_rows)
    rng.shuffle(test_rows)
    return train_rows, val_rows, test_rows


# ==============================================================================
# 2. STATISTICAL PREPROCESSING (FIT STRICTLY ON TRAINING SET)
# ==============================================================================

class SMLStandardScaler:
    """Standardize numerical features via Z-score: z = (x - mu) / sigma."""

    def __init__(self):
        self.means = []
        self.stds = []

    def fit(self, X):
        n_samples = len(X)
        if n_samples == 0:
            raise ValueError("Cannot fit SMLStandardScaler on empty dataset.")
        n_features = len(X[0])
        self.means = [0.0] * n_features
        self.stds = [1.0] * n_features

        for j in range(n_features):
            col_vals = [X[i][j] for i in range(n_samples)]
            m = sum(col_vals) / n_samples
            var = sum((v - m) ** 2 for v in col_vals) / max(1, n_samples - 1)
            std = math.sqrt(var) if var > 1e-9 else 1.0
            self.means[j] = m
            self.stds[j] = std
        return self

    def transform(self, X):
        X_scaled = []
        for row in X:
            scaled_row = [
                (row[j] - self.means[j]) / self.stds[j]
                for j in range(len(self.means))
            ]
            X_scaled.append(scaled_row)
        return X_scaled

    def inverse_transform(self, X_scaled):
        """Map standardized Z-scores back to original feature units."""
        X_orig = []
        for row in X_scaled:
            orig_row = [
                row[j] * self.stds[j] + self.means[j]
                for j in range(len(self.means))
            ]
            X_orig.append(orig_row)
        return X_orig

    def fit_transform(self, X):
        return self.fit(X).transform(X)


class SMLOneHotEncoder:
    """Encode categorical features as binary one-hot vectors (unknowns -> 0)."""

    def __init__(self):
        self.categories = {}

    def fit(self, cat_data):
        if not cat_data:
            self.categories = {}
            return self
        n_features = len(cat_data[0])
        self.categories = {
            j: sorted(list(set(row[j] for row in cat_data)))
            for j in range(n_features)
        }
        return self

    def transform(self, cat_data):
        encoded = []
        for row in cat_data:
            enc_row = []
            for j, val in enumerate(row):
                cats = self.categories.get(j, [])
                for c in cats:
                    enc_row.append(1.0 if val == c else 0.0)
            encoded.append(enc_row)
        return encoded


class SMLPipeline:
    """Combines numerical Z-score standardization and categorical one-hot encoding."""

    def __init__(self, num_cols, cat_cols):
        self.num_cols = list(num_cols)
        self.cat_cols = list(cat_cols)
        self.scaler = SMLStandardScaler()
        self.encoder = SMLOneHotEncoder()
        self.feature_names = []

    def fit(self, rows):
        num_data = [[float(r[col]) for col in self.num_cols] for r in rows]
        cat_data = [[str(r[col]) for col in self.cat_cols] for r in rows]

        self.scaler.fit(num_data)
        self.encoder.fit(cat_data)

        self.feature_names = list(self.num_cols)
        for j, col_name in enumerate(self.cat_cols):
            for c in self.encoder.categories.get(j, []):
                self.feature_names.append(f"{col_name}_{c}")
        return self

    def transform(self, rows):
        num_data = [[float(r[col]) for col in self.num_cols] for r in rows]
        cat_data = [[str(r[col]) for col in self.cat_cols] for r in rows]

        scaled_num = self.scaler.transform(num_data)
        encoded_cat = self.encoder.transform(cat_data)

        return [scaled_num[i] + encoded_cat[i] for i in range(len(rows))]

    def fit_transform(self, rows):
        return self.fit(rows).transform(rows)


# ==============================================================================
# 3. MULTINOMIAL LOGISTIC REGRESSION (PRIMARY SUPERVISED CLASSIFIER)
# ==============================================================================

class SMLLogisticRegression:
    """
    Multinomial Logistic Regression using Softmax + Cross-Entropy + L2 Penalty.
    Mathematical formulation:
        P(Y = k | X) = exp(w_k^T X + b_k) / sum_j exp(w_j^T X + b_j)
        J(W) = -(1/N) * sum_i log(P(Y = y_i | X_i)) + (lambda / 2) * ||W||_2^2
    """

    def __init__(self, lr=0.10, n_iters=500, l2_reg=0.002, random_state=42):
        self.lr = lr
        self.n_iters = n_iters
        self.l2_reg = l2_reg
        self.random_state = random_state
        self.classes = []
        self.weights = []  # Shape: (n_classes, n_features + 1) with bias at index 0
        self.loss_history_ = []

    def _softmax(self, z):
        max_z = max(z)
        exp_z = [math.exp(val - max_z) for val in z]
        sum_exp = sum(exp_z)
        denom = max(sum_exp, 1e-12)
        return [val / denom for val in exp_z]

    def fit(self, X, y):
        self.classes = sorted(list(set(y)))
        n_samples = len(X)
        n_features = len(X[0])
        n_classes = len(self.classes)

        class_to_idx = {c: i for i, c in enumerate(self.classes)}
        rng = random.Random(self.random_state)
        self.weights = [
            [(rng.random() - 0.5) * 0.05 for _ in range(n_features + 1)]
            for _ in range(n_classes)
        ]
        self.loss_history_ = []

        for it in range(self.n_iters):
            grad = [[0.0] * (n_features + 1) for _ in range(n_classes)]
            total_loss = 0.0

            for i in range(n_samples):
                xi = [1.0] + X[i]
                yi = class_to_idx[y[i]]

                logits = [
                    sum(self.weights[c][f] * xi[f] for f in range(n_features + 1))
                    for c in range(n_classes)
                ]
                probs = self._softmax(logits)
                total_loss += -math.log(max(probs[yi], 1e-12))

                for c in range(n_classes):
                    target = 1.0 if c == yi else 0.0
                    err = probs[c] - target
                    for f in range(n_features + 1):
                        grad[c][f] += err * xi[f]

            # Record regularized cross-entropy loss periodically
            if it % 25 == 0 or it == self.n_iters - 1:
                l2_term = 0.5 * self.l2_reg * sum(
                    self.weights[c][f] ** 2
                    for c in range(n_classes)
                    for f in range(1, n_features + 1)
                )
                self.loss_history_.append(
                    {"iteration": it + 1, "loss": round(total_loss / n_samples + l2_term, 4)}
                )

            # Gradient descent update (bias index 0 is unregularized)
            for c in range(n_classes):
                for f in range(n_features + 1):
                    reg = self.l2_reg * self.weights[c][f] if f > 0 else 0.0
                    self.weights[c][f] -= self.lr * (grad[c][f] / n_samples + reg)

        return self

    def predict_proba(self, X):
        probas = []
        n_classes = len(self.classes)
        for row in X:
            xi = [1.0] + row
            logits = [
                sum(self.weights[c][f] * xi[f] for f in range(len(xi)))
                for c in range(n_classes)
            ]
            probas.append(self._softmax(logits))
        return probas

    def predict(self, X):
        probas = self.predict_proba(X)
        return [self.classes[p.index(max(p))] for p in probas]

    def get_feature_weights(self, feature_names):
        """Returns learned bias and feature weights per class for explainability."""
        result = {}
        for c_idx, cls_name in enumerate(self.classes):
            w = self.weights[c_idx]
            result[cls_name] = {
                "bias": round(w[0], 4),
                "weights": {
                    fname: round(w[f_idx + 1], 4)
                    for f_idx, fname in enumerate(feature_names)
                },
            }
        return result

    def explain_prediction(self, x_row, feature_names, top_k=5):
        """
        Computes per-feature linear contributions (weight_j * x_j) for the
        predicted class so students and professors can see *why* a prediction was made.
        """
        probs = self.predict_proba([x_row])[0]
        pred_idx = probs.index(max(probs))
        w = self.weights[pred_idx]

        contributions = []
        for f_idx, fname in enumerate(feature_names):
            contrib = w[f_idx + 1] * x_row[f_idx]
            contributions.append(
                {
                    "feature": fname,
                    "weight": round(w[f_idx + 1], 4),
                    "scaled_value": round(x_row[f_idx], 4),
                    "contribution": round(contrib, 4),
                }
            )
        contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)
        return contributions[:top_k]


# ==============================================================================
# 4. DECISION TREE CLASSIFIER (COMPARISON & RULE EXPLAINABILITY)
# ==============================================================================

class SMLDecisionNode:
    def __init__(
        self,
        feature=None,
        threshold=None,
        left=None,
        right=None,
        probs=None,
        value=None,
        samples=0,
        gini=0.0,
    ):
        self.feature = feature
        self.threshold = threshold
        self.left = left
        self.right = right
        self.probs = probs
        self.value = value
        self.samples = samples
        self.gini = gini

    @property
    def is_leaf(self):
        return self.value is not None


class SMLDecisionTreeClassifier:
    """
    Classification Tree using Gini Impurity reduction:
        Gini(S) = 1 - sum_c p_c^2
        Gain = Gini(parent) - (N_L/N * Gini(L) + N_R/N * Gini(R))
    Supports per-split random feature subsampling via `max_features` for Random Forest.
    """

    def __init__(self, max_depth=5, min_samples_split=6, max_features=None, random_state=42):
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.max_features = max_features
        self.random_state = random_state
        self.root = None
        self.classes = []
        self.feature_importances_ = []

    def _gini(self, y_sub):
        n = len(y_sub)
        if n == 0:
            return 0.0
        counts = Counter(y_sub)
        return 1.0 - sum((count / n) ** 2 for count in counts.values())

    def _best_split(self, X, y, feat_indices):
        best_gain = -1.0
        best_feat = None
        best_thresh = None
        current_gini = self._gini(y)
        n = len(y)

        for feat in feat_indices:
            vals = [X[i][feat] for i in range(n)]
            unique_vals = sorted(set(vals))
            if len(unique_vals) <= 1:
                continue

            step = max(1, len(unique_vals) // 10)
            thresholds = [
                (unique_vals[k] + unique_vals[k + 1]) / 2.0
                for k in range(0, len(unique_vals) - 1, step)
            ]

            for thresh in thresholds:
                left_y = [y[i] for i in range(n) if X[i][feat] <= thresh]
                right_y = [y[i] for i in range(n) if X[i][feat] > thresh]

                if not left_y or not right_y:
                    continue

                gain = current_gini - (
                    (len(left_y) / n) * self._gini(left_y)
                    + (len(right_y) / n) * self._gini(right_y)
                )
                if gain > best_gain:
                    best_gain = gain
                    best_feat = feat
                    best_thresh = thresh

        return best_feat, best_thresh, best_gain

    def _build_tree(self, X, y, depth=0, rng=None):
        n_samples = len(y)
        counts = {c: 0 for c in self.classes}
        for label in y:
            counts[label] += 1
        probs = [counts[c] / n_samples for c in self.classes]
        majority_val = max(self.classes, key=lambda c: counts[c])
        node_gini = self._gini(y)

        if (
            depth >= self.max_depth
            or n_samples < self.min_samples_split
            or len(set(y)) == 1
        ):
            return SMLDecisionNode(
                probs=probs, value=majority_val, samples=n_samples, gini=round(node_gini, 4)
            )

        n_total_features = len(X[0])
        if self.max_features is not None and self.max_features < n_total_features:
            feat_idx = rng.sample(range(n_total_features), self.max_features)
        else:
            feat_idx = list(range(n_total_features))

        best_feat, best_thresh, best_gain = self._best_split(X, y, feat_idx)

        if best_feat is None or best_gain <= 1e-6:
            return SMLDecisionNode(
                probs=probs, value=majority_val, samples=n_samples, gini=round(node_gini, 4)
            )

        self.feature_importances_[best_feat] += best_gain * n_samples

        left_idx = [i for i in range(n_samples) if X[i][best_feat] <= best_thresh]
        right_idx = [i for i in range(n_samples) if X[i][best_feat] > best_thresh]

        left_child = self._build_tree(
            [X[i] for i in left_idx], [y[i] for i in left_idx], depth + 1, rng
        )
        right_child = self._build_tree(
            [X[i] for i in right_idx], [y[i] for i in right_idx], depth + 1, rng
        )

        return SMLDecisionNode(
            feature=best_feat,
            threshold=best_thresh,
            left=left_child,
            right=right_child,
            probs=probs,
            samples=n_samples,
            gini=round(node_gini, 4),
        )

    def fit(self, X, y):
        rng = random.Random(self.random_state)
        self.classes = sorted(list(set(y)))
        self.feature_importances_ = [0.0] * len(X[0])
        self.root = self._build_tree(X, y, depth=0, rng=rng)

        tot = sum(self.feature_importances_)
        if tot > 0:
            self.feature_importances_ = [round(fi / tot, 4) for fi in self.feature_importances_]
        return self

    def _predict_row(self, node, row):
        if node.is_leaf:
            return node.probs
        if row[node.feature] <= node.threshold:
            return self._predict_row(node.left, row)
        return self._predict_row(node.right, row)

    def predict_proba(self, X):
        return [self._predict_row(self.root, row) for row in X]

    def predict(self, X):
        probas = self.predict_proba(X)
        return [self.classes[p.index(max(p))] for p in probas]

    def export_rules(self, feature_names, max_rules=10):
        """Export human-readable IF-THEN decision paths sorted by leaf support."""
        rules = []

        def traverse(node, conditions):
            if node.is_leaf:
                conf = round(max(node.probs) * 100, 1) if node.probs else 0.0
                rules.append(
                    {
                        "conditions": list(conditions),
                        "predicted_class": node.value,
                        "confidence_pct": conf,
                        "samples": node.samples,
                        "rule_text": (
                            f"IF {' AND '.join(conditions)} "
                            f"THEN {node.value} (conf: {conf}%, n={node.samples})"
                            if conditions
                            else f"THEN {node.value} (conf: {conf}%, n={node.samples})"
                        ),
                    }
                )
                return
            fname = feature_names[node.feature]
            thresh = round(node.threshold, 3)
            traverse(node.left, conditions + [f"{fname} <= {thresh}"])
            traverse(node.right, conditions + [f"{fname} > {thresh}"])

        if self.root is not None:
            traverse(self.root, [])

        rules.sort(key=lambda r: r["samples"], reverse=True)
        return rules[:max_rules]


# ==============================================================================
# 5. RANDOM FOREST CLASSIFIER (BAGGING + PER-SPLIT RANDOM SUBSPACE)
# ==============================================================================

class SMLRandomForestClassifier:
    """
    Random Forest ensemble combining:
    1. Bootstrap aggregating (sampling with replacement)
    2. Per-split random feature subspace selection (sqrt(n_features))
    3. Soft-voting probability averaging across trees
    """

    def __init__(self, n_estimators=20, max_depth=6, min_samples_split=5, random_state=42):
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.random_state = random_state
        self.trees = []
        self.classes = []
        self.feature_importances_ = []

    def fit(self, X, y):
        rng = random.Random(self.random_state)
        self.classes = sorted(list(set(y)))
        n_samples = len(X)
        n_features = len(X[0])
        self.trees = []
        self.feature_importances_ = [0.0] * n_features

        subspace_size = max(1, int(math.sqrt(n_features)))

        for i in range(self.n_estimators):
            boot_idx = [rng.randint(0, n_samples - 1) for _ in range(n_samples)]
            X_boot = [X[idx] for idx in boot_idx]
            y_boot = [y[idx] for idx in boot_idx]

            tree = SMLDecisionTreeClassifier(
                max_depth=self.max_depth,
                min_samples_split=self.min_samples_split,
                max_features=subspace_size,
                random_state=self.random_state + i + 1,
            )
            tree.classes = self.classes
            tree.feature_importances_ = [0.0] * n_features
            tree.root = tree._build_tree(
                X_boot, y_boot, depth=0, rng=random.Random(self.random_state + i + 100)
            )

            tree_tot = sum(tree.feature_importances_)
            if tree_tot > 0:
                tree.feature_importances_ = [fi / tree_tot for fi in tree.feature_importances_]

            self.trees.append(tree)
            for f in range(n_features):
                self.feature_importances_[f] += tree.feature_importances_[f]

        tot = sum(self.feature_importances_)
        if tot > 0:
            self.feature_importances_ = [round(fi / tot, 4) for fi in self.feature_importances_]
        return self

    def predict_proba(self, X):
        n_classes = len(self.classes)
        avg_probs = []
        for row in X:
            tree_probs = [tree._predict_row(tree.root, row) for tree in self.trees]
            prob_sum = [0.0] * n_classes
            for p in tree_probs:
                for c in range(n_classes):
                    prob_sum[c] += p[c]
            avg_probs.append([round(ps / self.n_estimators, 4) for ps in prob_sum])
        return avg_probs

    def predict(self, X):
        probas = self.predict_proba(X)
        return [self.classes[p.index(max(p))] for p in probas]


# ==============================================================================
# 6. K-MEANS CLUSTERING (K-MEANS++ & DYNAMIC CENTROID PROFILING)
# ==============================================================================

class SMLKMeans:
    """
    K-Means clustering algorithm using K-Means++ initialization and Lloyd's updates.
    Minimizes Within-Cluster Sum of Squares (WCSS / Inertia):
        J = sum_{k=1}^K sum_{x in S_k} ||x - mu_k||^2
    """

    def __init__(self, k=3, max_iter=100, random_state=42):
        self.k = k
        self.max_iter = max_iter
        self.random_state = random_state
        self.centroids = []
        self.inertia_ = 0.0
        self.n_iter_ = 0
        self.cluster_names_ = {}
        self.cluster_descriptions_ = {}
        self.cluster_profiles_ = {}

    def _dist_sq(self, a, b):
        return sum((a[i] - b[i]) ** 2 for i in range(len(a)))

    def fit(self, X):
        rng = random.Random(self.random_state)
        n_samples = len(X)
        n_features = len(X[0])

        # K-Means++ initialization
        self.centroids = [list(X[rng.randint(0, n_samples - 1)])]
        while len(self.centroids) < self.k:
            distances = [min(self._dist_sq(row, c) for c in self.centroids) for row in X]
            total_dist = sum(distances)
            r = rng.uniform(0, max(total_dist, 1e-6))
            cum = 0.0
            chosen = X[-1]
            for row, d in zip(X, distances):
                cum += d
                if cum >= r:
                    chosen = row
                    break
            self.centroids.append(list(chosen))

        self.n_iter_ = 0
        for it in range(self.max_iter):
            self.n_iter_ = it + 1
            clusters = [[] for _ in range(self.k)]
            for row in X:
                nearest = min(range(self.k), key=lambda c: self._dist_sq(row, self.centroids[c]))
                clusters[nearest].append(row)

            new_centroids = []
            for c in range(self.k):
                if not clusters[c]:
                    new_centroids.append(self.centroids[c])
                else:
                    new_mean = [
                        sum(row[f] for row in clusters[c]) / len(clusters[c])
                        for f in range(n_features)
                    ]
                    new_centroids.append(new_mean)

            shift = sum(self._dist_sq(self.centroids[c], new_centroids[c]) for c in range(self.k))
            self.centroids = new_centroids
            if shift < 1e-6:
                break

        self.inertia_ = round(
            sum(min(self._dist_sq(row, c) for c in self.centroids) for row in X), 2
        )
        # Default fallback labels before dynamic semantic profiling
        if not self.cluster_names_:
            self.cluster_names_ = {c: f"Cluster {c}" for c in range(self.k)}
        return self

    def assign_semantic_profiles(self, scaler, feature_names, X_train_cluster):
        """
        Dynamically maps arbitrary K-Means cluster IDs to meaningful learner
        archetypes by inspecting each centroid's original-scale behavioral values
        (accuracy, response speed, consistency, completion rate).
        """
        orig_centroids = scaler.inverse_transform(self.centroids)
        labels = self.predict(X_train_cluster)
        counts = Counter(labels)
        total = max(1, len(labels))

        # Score each centroid on composite behavioral fluency
        # feature_names expected: [previous_accuracy, topic_accuracy, num_attempts,
        #                          avg_response_time, completion_rate,
        #                          learning_consistency, recent_improvement]
        idx_map = {name: i for i, name in enumerate(feature_names)}
        scored = []
        for c_id, orig in enumerate(orig_centroids):
            prev_acc = orig[idx_map.get("previous_accuracy", 0)]
            topic_acc = orig[idx_map.get("topic_accuracy", 1)]
            resp_time = orig[idx_map.get("avg_response_time", 3)]
            consistency = orig[idx_map.get("learning_consistency", 5)]
            # Higher accuracy, higher consistency, lower response time => higher fluency
            fluency_score = (
                0.40 * prev_acc
                + 0.35 * topic_acc
                + 0.15 * consistency
                - 0.10 * (resp_time / 45.0)
            )
            scored.append((c_id, fluency_score, orig))

        # Rank descending: highest fluency first
        scored.sort(key=lambda item: item[1], reverse=True)

        archetypes = [
            (
                "Rapid Fluent Achievers",
                "High accuracy, fast response times, and strong consistency across Spanish topics.",
            ),
            (
                "Steady Methodical Learners",
                "Solid accuracy with moderate pacing and consistent steady progress.",
            ),
            (
                "Foundation-Building Learners",
                "Lower accuracy or slower response times; benefit most from structured review.",
            ),
        ]

        self.cluster_names_ = {}
        self.cluster_descriptions_ = {}
        self.cluster_profiles_ = {}

        for rank, (c_id, fluency_score, orig) in enumerate(scored):
            if rank < len(archetypes):
                name, desc = archetypes[rank]
            else:
                name = f"Learner Segment {rank + 1}"
                desc = "Behavioral cluster derived from K-Means centroid distance."
            self.cluster_names_[c_id] = name
            self.cluster_descriptions_[c_id] = desc
            self.cluster_profiles_[c_id] = {
                "cluster_id": c_id,
                "name": name,
                "description": desc,
                "train_count": counts.get(c_id, 0),
                "train_share_pct": round((counts.get(c_id, 0) / total) * 100, 1),
                "fluency_index": round(fluency_score, 4),
                "centroid_original_scale": {
                    fname: round(orig[i], 3) for i, fname in enumerate(feature_names)
                },
            }
        return self.cluster_profiles_

    def predict(self, X):
        return [
            min(range(self.k), key=lambda c: self._dist_sq(row, self.centroids[c]))
            for row in X
        ]

    def silhouette_score(self, X, labels):
        """Calculates mean silhouette coefficient in [-1, 1] for cluster validation."""
        n = len(X)
        if n > 400:
            rng = random.Random(42)
            sub_idx = rng.sample(range(n), 400)
            X = [X[i] for i in sub_idx]
            labels = [labels[i] for i in sub_idx]
            n = len(X)

        s_scores = []
        for i in range(n):
            same_cluster = [X[j] for j in range(n) if j != i and labels[j] == labels[i]]
            if not same_cluster:
                s_scores.append(0.0)
                continue
            a_i = sum(math.sqrt(self._dist_sq(X[i], pt)) for pt in same_cluster) / len(same_cluster)

            other_clusters = set(labels) - {labels[i]}
            b_i = float("inf")
            for oc in other_clusters:
                pts = [X[j] for j in range(n) if labels[j] == oc]
                if pts:
                    avg_d = sum(math.sqrt(self._dist_sq(X[i], pt)) for pt in pts) / len(pts)
                    if avg_d < b_i:
                        b_i = avg_d

            denom = max(a_i, b_i)
            s_i = (b_i - a_i) / denom if denom > 0 and b_i != float("inf") else 0.0
            s_scores.append(s_i)

        return round(sum(s_scores) / max(1, len(s_scores)), 4)


def compute_kmeans_elbow(X, k_values=(2, 3, 4, 5), max_iter=80, random_state=42):
    """Evaluate WCSS (inertia) and silhouette score across K values for elbow analysis."""
    results = []
    for k in k_values:
        km = SMLKMeans(k=k, max_iter=max_iter, random_state=random_state)
        km.fit(X)
        labels = km.predict(X)
        sil = km.silhouette_score(X, labels)
        results.append(
            {
                "k": k,
                "inertia": km.inertia_,
                "silhouette_score": sil,
            }
        )
    return results


# ==============================================================================
# 7. SML EVALUATION METRICS
# ==============================================================================

def accuracy_score(y_true, y_pred):
    if not y_true:
        return 0.0
    correct = sum(1 for yt, yp in zip(y_true, y_pred) if yt == yp)
    return round(correct / len(y_true), 4)


def confusion_matrix(y_true, y_pred, labels):
    idx_map = {l: i for i, l in enumerate(labels)}
    k = len(labels)
    cm = [[0] * k for _ in range(k)]
    for yt, yp in zip(y_true, y_pred):
        if yt in idx_map and yp in idx_map:
            cm[idx_map[yt]][idx_map[yp]] += 1
    return cm


def classification_report(y_true, y_pred, labels):
    cm = confusion_matrix(y_true, y_pred, labels)
    k = len(labels)
    report = {}

    tot_support = max(1, len(y_true))
    weighted_p, weighted_r, weighted_f1 = 0.0, 0.0, 0.0
    macro_p, macro_r, macro_f1 = 0.0, 0.0, 0.0

    for i, lbl in enumerate(labels):
        tp = cm[i][i]
        fp = sum(cm[row][i] for row in range(k) if row != i)
        fn = sum(cm[i][col] for col in range(k) if col != i)
        supp = sum(cm[i])

        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0

        report[lbl] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1-score": round(f1, 4),
            "support": supp,
        }

        macro_p += prec
        macro_r += rec
        macro_f1 += f1

        weighted_p += prec * supp
        weighted_r += rec * supp
        weighted_f1 += f1 * supp

    report["accuracy"] = accuracy_score(y_true, y_pred)
    report["macro avg"] = {
        "precision": round(macro_p / k, 4),
        "recall": round(macro_r / k, 4),
        "f1-score": round(macro_f1 / k, 4),
        "support": len(y_true),
    }
    report["weighted avg"] = {
        "precision": round(weighted_p / tot_support, 4),
        "recall": round(weighted_r / tot_support, 4),
        "f1-score": round(weighted_f1 / tot_support, 4),
        "support": len(y_true),
    }
    return report


# ==============================================================================
# 8. VECTOR VISUALIZATION GENERATORS (SVG)
# ==============================================================================

def generate_confusion_matrix_svg(cm, labels, title="Confusion Matrix"):
    n = len(labels)
    cell_size = 80
    pad = 100
    w = pad * 2 + n * cell_size
    h = pad * 2 + n * cell_size
    max_val = max(max(row) for row in cm) or 1

    svg = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" style="background:#0f172a; font-family:sans-serif;">'
    ]
    svg.append(
        f'<text x="{w/2}" y="40" text-anchor="middle" fill="#f8fafc" font-size="18" font-weight="bold">{title}</text>'
    )
    svg.append(
        f'<text x="{w/2}" y="65" text-anchor="middle" fill="#94a3b8" font-size="12">Predicted Class &rarr;</text>'
    )

    for i in range(n):
        svg.append(
            f'<text x="{pad - 15}" y="{pad + i*cell_size + cell_size/2 + 5}" text-anchor="end" fill="#cbd5e1" font-size="13" font-weight="600">{labels[i]}</text>'
        )
        svg.append(
            f'<text x="{pad + i*cell_size + cell_size/2}" y="{pad - 10}" text-anchor="middle" fill="#cbd5e1" font-size="13" font-weight="600">{labels[i]}</text>'
        )

        for j in range(n):
            val = cm[i][j]
            alpha = max(0.12, val / max_val)
            color = (
                f"rgba(59, 130, 246, {alpha:.3f})"
                if i == j
                else f"rgba(239, 68, 68, {alpha*0.8:.3f})"
            )
            x = pad + j * cell_size
            y = pad + i * cell_size

            svg.append(
                f'<rect x="{x}" y="{y}" width="{cell_size}" height="{cell_size}" fill="{color}" stroke="#334155" stroke-width="1.5" rx="4"/>'
            )
            svg.append(
                f'<text x="{x + cell_size/2}" y="{y + cell_size/2 + 6}" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="bold">{val}</text>'
            )

    svg.append(
        f'<text x="25" y="{h/2}" transform="rotate(-90 25 {h/2})" text-anchor="middle" fill="#94a3b8" font-size="12">True Class</text>'
    )
    svg.append("</svg>")
    return "\n".join(svg)


def generate_model_comparison_svg(comparison_data):
    w, h = 750, 400
    svg = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" style="background:#0f172a; font-family:sans-serif;">'
    ]
    svg.append(
        f'<text x="{w/2}" y="35" text-anchor="middle" fill="#f8fafc" font-size="20" font-weight="bold">Supervised Algorithm Performance Comparison (Holdout Test Set)</text>'
    )
    svg.append(
        f'<text x="{w/2}" y="60" text-anchor="middle" fill="#94a3b8" font-size="12">Synthetic Bootstrap Dataset - Accuracy, Macro-F1 &amp; Weighted-F1</text>'
    )

    models = list(comparison_data.keys())
    metrics = ["accuracy", "macro_f1", "weighted_f1"]
    colors = ["#3b82f6", "#10b981", "#8b5cf6"]

    pad_l, pad_b = 140, 80
    chart_w, chart_h = 560, 240
    group_w = chart_w / max(1, len(models))

    for v in [0.2, 0.4, 0.6, 0.8, 1.0]:
        y = pad_b + chart_h - (v * chart_h)
        svg.append(
            f'<line x1="{pad_l}" y1="{y}" x2="{pad_l + chart_w}" y2="{y}" stroke="#334155" stroke-dasharray="3,3" />'
        )
        svg.append(
            f'<text x="{pad_l - 10}" y="{y + 4}" text-anchor="end" fill="#64748b" font-size="11">{int(v*100)}%</text>'
        )

    bar_w = 26
    for m_idx, m_name in enumerate(models):
        group_x = pad_l + m_idx * group_w + 30
        test_metrics = comparison_data[m_name].get("test_metrics", comparison_data[m_name])
        for b_idx, met in enumerate(metrics):
            val = test_metrics[met]
            bar_h = val * chart_h
            bx = group_x + b_idx * (bar_w + 4)
            by = pad_b + chart_h - bar_h

            svg.append(
                f'<rect x="{bx}" y="{by}" width="{bar_w}" height="{bar_h}" fill="{colors[b_idx]}" rx="4" />'
            )
            svg.append(
                f'<text x="{bx + bar_w/2}" y="{by - 6}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-weight="bold">{val:.1%}</text>'
            )

        svg.append(
            f'<text x="{group_x + bar_w*1.5}" y="{pad_b + chart_h + 25}" text-anchor="middle" fill="#cbd5e1" font-size="12" font-weight="600">{m_name}</text>'
        )

    legend_labels = ["Accuracy", "Macro F1", "Weighted F1"]
    for l_idx, (col, lbl) in enumerate(zip(colors, legend_labels)):
        lx = pad_l + l_idx * 150 + 60
        ly = h - 20
        svg.append(
            f'<rect x="{lx}" y="{ly - 10}" width="14" height="14" fill="{col}" rx="3"/>'
        )
        svg.append(
            f'<text x="{lx + 20}" y="{ly + 2}" fill="#cbd5e1" font-size="12">{lbl}</text>'
        )

    svg.append("</svg>")
    return "\n".join(svg)

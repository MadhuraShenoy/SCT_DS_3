import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix, roc_curve, auc
import json
import os

# Set paths
DATA_PATH = r"C:\Users\user\Downloads\bank+marketing\bank-additional\bank-additional\bank-additional-full.csv"
OUTPUT_DIR = r"C:\Users\user\.gemini\antigravity\scratch\bank-marketing-classifier"
OUTPUT_JS = os.path.join(OUTPUT_DIR, "model_data.js")

# Create output directories if they don't exist
os.makedirs(OUTPUT_DIR, exist_ok=True)

print(f"Loading data from {DATA_PATH}...")
# Read dataset (semicolon delimited)
df = pd.read_csv(DATA_PATH, sep=';')

# Exclude duration for realistic predictive model
df_clean = df.drop(columns=['duration'])

# Target column
target_col = 'y'

# Define numeric and categorical columns
numeric_cols = ['age', 'campaign', 'pdays', 'previous', 'emp.var.rate', 'cons.price.idx', 'cons.conf.idx', 'euribor3m', 'nr.employed']
categorical_cols = ['job', 'marital', 'education', 'default', 'housing', 'loan', 'contact', 'month', 'day_of_week', 'poutcome']

# Get metadata: unique categories for each categorical column for UI form building
metadata = {}
for col in categorical_cols:
    metadata[col] = list(df_clean[col].unique())

# Numeric feature ranges for form validation
numeric_ranges = {}
for col in numeric_cols:
    numeric_ranges[col] = {
        'min': float(df_clean[col].min()),
        'max': float(df_clean[col].max()),
        'mean': float(df_clean[col].mean()),
        'default': float(df_clean[col].median())
    }

# Create a copy of the dataset before encoding to export raw samples
df_raw_samples = df_clean.sample(n=1000, random_state=42).copy()

# One-hot encode the categorical variables
df_encoded = pd.get_dummies(df_clean, columns=categorical_cols, drop_first=False)

# Re-identify target and feature columns
X = df_encoded.drop(columns=[target_col])
# Ensure all column values are numeric/bool (for sklearn)
X = X.astype(float)
y = df_encoded[target_col].map({'yes': 1, 'no': 0})

feature_names = list(X.columns)

# Split dataset into training and test sets
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

print("Training Decision Tree Classifier...")
# We set max_depth=4 to prevent overfitting and make it highly visualizable
clf = DecisionTreeClassifier(max_depth=4, random_state=42, class_weight='balanced')
clf.fit(X_train, y_train)

# Predict on test set
y_pred = clf.predict(X_test)
y_pred_proba = clf.predict_proba(X_test)[:, 1]

# Calculate metrics
accuracy = accuracy_score(y_test, y_pred)
precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average='binary')
tn, fp, fn, tp = confusion_matrix(y_test, y_pred).ravel()

# ROC Curve
fpr, tpr, thresholds = roc_curve(y_test, y_pred_proba)
roc_auc = auc(fpr, tpr)

# Subsample ROC points to keep JS payload light (max 100 points)
subsample_idx = np.linspace(0, len(fpr) - 1, min(100, len(fpr)), dtype=int)
fpr_sub = fpr[subsample_idx].tolist()
tpr_sub = tpr[subsample_idx].tolist()

metrics = {
    'accuracy': float(accuracy),
    'precision': float(precision),
    'recall': float(recall),
    'f1': float(f1),
    'confusion_matrix': {
        'tn': int(tn),
        'fp': int(fp),
        'fn': int(fn),
        'tp': int(tp)
    },
    'roc': {
        'fpr': fpr_sub,
        'tpr': tpr_sub,
        'auc': float(roc_auc)
    }
}

# Feature importances
importances = clf.feature_importances_
feature_importances = []
for name, imp in zip(feature_names, importances):
    if imp > 0:
        feature_importances.append({'feature': name, 'importance': float(imp)})
# Sort by importance descending
feature_importances = sorted(feature_importances, key=lambda x: x['importance'], reverse=True)

# Helper function to serialize tree recursively
def serialize_tree(tree_model, feature_names, node_id=0):
    tree = tree_model.tree_
    if tree.feature[node_id] != -2: # Non-leaf node
        feature_idx = tree.feature[node_id]
        feature_name = feature_names[feature_idx]
        threshold = float(tree.threshold[node_id])
        
        left_child = serialize_tree(tree_model, feature_names, tree.children_left[node_id])
        right_child = serialize_tree(tree_model, feature_names, tree.children_right[node_id])
        
        # Determine the visual question
        # For one-hot encoded variables (which are 0 or 1), the threshold is 0.5.
        # So "feature_name <= 0.5" means "No" (False), and "> 0.5" means "Yes" (True).
        is_categorical = "_" in feature_name
        if is_categorical:
            # e.g., job_retired -> split by job == retired
            parts = feature_name.split('_')
            orig_col = parts[0]
            val = "_".join(parts[1:])
            question = f"Is {orig_col} = '{val}'?"
        else:
            question = f"Is {feature_name} ≤ {threshold:.2f}?"

        return {
            'node_id': int(node_id),
            'type': 'split',
            'feature': feature_name,
            'threshold': threshold,
            'question': question,
            'left': left_child,
            'right': right_child,
            'n_samples': int(tree.n_node_samples[node_id])
        }
    else: # Leaf node
        value = tree.value[node_id][0]
        n_samples = int(tree.n_node_samples[node_id])
        prediction = 'yes' if value[1] > value[0] else 'no'
        probability = float(value[1] / sum(value))
        return {
            'node_id': int(node_id),
            'type': 'leaf',
            'value': [int(v) for v in value],
            'n_samples': n_samples,
            'prediction': prediction,
            'probability': probability
        }

serialized_tree = serialize_tree(clf, feature_names)

# Export sample data for tables and explorer (500 rows)
# Merge df_raw_samples with their predicted y and probability
raw_sample_indices = df_raw_samples.index
X_sample_encoded = X.loc[raw_sample_indices]
pred_y_sample = clf.predict(X_sample_encoded)
pred_prob_sample = clf.predict_proba(X_sample_encoded)[:, 1]

df_raw_samples['predicted_y'] = ['yes' if p == 1 else 'no' for p in pred_y_sample]
df_raw_samples['prediction_probability'] = pred_prob_sample.tolist()
sample_records = df_raw_samples.to_dict(orient='records')

print("Writing model data to model_data.js...")
# Output as a JS file that creates window.modelData
model_data = {
    'tree': serialized_tree,
    'metrics': metrics,
    'feature_importances': feature_importances,
    'feature_names': feature_names,
    'metadata': {
        'categorical': metadata,
        'numeric': numeric_ranges
    },
    'samples': sample_records
}

with open(OUTPUT_JS, 'w', encoding='utf-8') as f:
    f.write("// Automatically generated by train_model.py. Do not edit.\n")
    f.write("window.modelData = ")
    json.dump(model_data, f, ensure_ascii=False, indent=2)
    f.write(";\n")

print(f"Successfully wrote model and sample data to {OUTPUT_JS}")

"""Transfer-learning training pipeline for PlantVillage/PlantDoc leaf disease classification.
Uses MobileNetV2 / EfficientNetB0 with rotation, flip, brightness, and zoom augmentation,
train/validation/test splits, and reports Accuracy, Precision, Recall, and F1-score.
"""

from pathlib import Path
import json
import numpy as np
from sklearn.metrics import classification_report, accuracy_score, precision_recall_fscore_support
import tensorflow as tf  # type: ignore

DATASET_DIR = Path("data/plantvillage")  # Expected: data/plantvillage/<class_name>/*.jpg
MODEL_OUT = Path(__file__).parent / "models" / "plant_disease_model.keras"
LABELS_OUT = Path(__file__).parent / "models" / "disease_labels.json"
IMG_SIZE = (224, 224)
BATCH_SIZE = 32


def build_datasets():
    full_ds = tf.keras.utils.image_dataset_from_directory(
        DATASET_DIR,
        image_size=IMG_SIZE,
        batch_size=BATCH_SIZE,
        shuffle=True,
        seed=42,
    )
    class_names = full_ds.class_names
    total_batches = tf.data.experimental.cardinality(full_ds).numpy()
    train_b = int(total_batches * 0.70)
    val_b = int(total_batches * 0.15)

    train_ds = full_ds.take(train_b).prefetch(tf.data.AUTOTUNE)
    val_ds = full_ds.skip(train_b).take(val_b).prefetch(tf.data.AUTOTUNE)
    test_ds = full_ds.skip(train_b + val_b).prefetch(tf.data.AUTOTUNE)
    return train_ds, val_ds, test_ds, class_names


def build_model(num_classes: int):
    data_augmentation = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal_and_vertical"),
        tf.keras.layers.RandomRotation(0.2),
        tf.keras.layers.RandomZoom(0.15),
        tf.keras.layers.RandomBrightness(0.15),
    ])

    base_model = tf.keras.applications.MobileNetV2(
        input_shape=(224, 224, 3),
        include_top=False,
        weights="imagenet",
    )
    base_model.trainable = False

    inputs = tf.keras.Input(shape=(224, 224, 3))
    x = data_augmentation(inputs)
    x = tf.keras.applications.mobilenet_v2.preprocess_input(x)
    x = base_model(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax")(x)

    model = tf.keras.Model(inputs, outputs)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model, base_model


def train_and_evaluate():
    if not DATASET_DIR.exists():
        raise FileNotFoundError(f"Place PlantVillage/PlantDoc folders under {DATASET_DIR.resolve()}")

    train_ds, val_ds, test_ds, class_names = build_datasets()
    model, base_model = build_model(len(class_names))

    # Phase 1: Train classification head
    model.fit(train_ds, validation_data=val_ds, epochs=8)

    # Phase 2: Fine-tune top MobileNetV2 layers
    base_model.trainable = True
    for layer in base_model.layers[:-30]:
        layer.trainable = False
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-5),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    model.fit(train_ds, validation_data=val_ds, epochs=5)

    # Evaluate on held-out test set
    y_true, y_pred = [], []
    for images, labels in test_ds:
        probs = model.predict(images, verbose=0)
        y_true.extend(labels.numpy().tolist())
        y_pred.extend(np.argmax(probs, axis=1).tolist())

    acc = accuracy_score(y_true, y_pred)
    prec, rec, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="weighted")
    print(f"Test Accuracy: {acc:.4f} | Precision: {prec:.4f} | Recall: {rec:.4f} | F1: {f1:.4f}")
    print(classification_report(y_true, y_pred, target_names=class_names))

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    model.save(MODEL_OUT)
    LABELS_OUT.write_text(json.dumps(class_names, indent=2))


if __name__ == "__main__":
    train_and_evaluate()

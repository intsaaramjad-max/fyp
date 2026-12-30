# Vehicle and face models

The included vehicle_fault.tflite receives a 224 by 224 RGB image scaled to
0–1. The application maps its four outputs to flat tire, battery failure,
overheating and engine knocking, in that order. This is the existing label
mapping. Training records, an independent label manifest, evaluation data and
a vehicle-model license were not provided. Confirm them before distribution.
Audio and symptom matching use separate rules.

## Mechanic face verification

The biometric endpoint uses CPU inference with OpenCV Zoo YuNet for face
detection and the quantized SFace ONNX model for face embeddings. The model
files and their Apache 2.0 license are included in this directory; no runtime
model downloads are required.

Sources:

- [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)
- [SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface)

The returned `matchScore` is a normalized cosine-similarity score, not a
calibrated probability of identity.

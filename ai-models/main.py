import hmac
import io
import os
from pathlib import Path
from threading import Lock
from typing import Optional
import re

import av

import cv2
import numpy as np
from PIL import Image
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware


class InputSecurityGuard:
    """Centralized request authentication, upload size bounds, and input sanitization."""

    MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MiB

    @staticmethod
    def verify_api_key(x_ai_service_key: Optional[str] = Header(default=None)) -> None:
        expected = os.getenv("AI_SERVICE_API_KEY", "").strip()
        if not expected:
            return
        if not x_ai_service_key or not hmac.compare_digest(x_ai_service_key.strip(), expected):
            raise HTTPException(status_code=401, detail="Unauthorized AI service request.")

    @classmethod
    async def read_bounded(cls, upload: Optional[UploadFile], label: str) -> Optional[bytes]:
        if upload is None:
            return None
        raw = await upload.read(cls.MAX_UPLOAD_BYTES + 1)
        if len(raw) > cls.MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail=f"{label} exceeds the 10 MB size limit.")
        return raw

    @staticmethod
    def sanitize_symptoms(text: Optional[str]) -> str:
        if not text:
            return ""
        cleaned = "".join(ch for ch in str(text) if ch.isprintable() or ch in "\n\t ")
        return cleaned.strip()[:1000]


class VehicleFaultModel:
    """Encapsulates TFLite vehicle fault classification and symptom/audio heuristics."""

    LABELS = ["FLAT_TIRE", "BATTERY_FAILURE", "ENGINE_OVERHEATING", "ENGINE_KNOCKING"]
    MIN_CONFIDENCE_THRESHOLD = 0.35

    KNOWLEDGE_BASE = {
        "FLAT_TIRE": {
            "issue": "Tire Puncture / Low Tire Pressure",
            "recommendedService": "Flat Tire",
            "symptoms": "Visible sidewall deflation, tread puncture, or low tire pressure warning indicator.",
            "severity": "Medium",
            "estimatedCost": "PKR 800 - 2,000",
            "action": "Pull over onto a flat, safe shoulder away from traffic. Engage hazard lights and avoid driving on a flat rim.",
            "mechanic": "Dispatch a roadside tire technician for spare wheel replacement or tubeless puncture repair.",
            "summary": "AI visual inspection indicates tire deflation or structural tire damage requiring roadside tire service.",
            "speech": {
                "en": "AI diagnosis detected a possible tire puncture or severe low pressure. Pull over safely, turn on hazard lights, and request a flat tire mechanic.",
                "ur": "اے آئی تشخیص کے مطابق ٹائر پنکچر یا ہوا کا دباؤ بہت کم ہے۔ گاڑی محفوظ جگہ پر روکیں، ہیزرڈ لائٹس آن کریں، اور ٹائر مکینک کو بلائیں۔",
            },
        },
        "BATTERY_FAILURE": {
            "issue": "Dead Battery / Alternator Charging Fault",
            "recommendedService": "Battery",
            "symptoms": "Battery warning light, terminal corrosion, dim headlights, or rapid clicking during ignition.",
            "severity": "Medium",
            "estimatedCost": "PKR 1,500 - 3,500",
            "action": "Turn off AC, headlights, and infotainment to conserve remaining voltage. Do not repeatedly crank the starter.",
            "mechanic": "Request a mobile technician for 12V jump-start service and alternator voltage check.",
            "summary": "AI analysis points to insufficient battery cranking voltage or charging system fault.",
            "speech": {
                "en": "AI diagnosis indicates a weak or discharged battery or alternator fault. Turn off electrical accessories and request battery jump-start assistance.",
                "ur": "اے آئی تشخیص کے مطابق گاڑی کی بیٹری کمزور ہے یا چارجنگ سسٹم میں خرابی ہے۔ تمام برقی آلات بند کریں اور بیٹری جمپ اسٹارٹ کے لیے مکینک بلائیں۔",
            },
        },
        "ENGINE_OVERHEATING": {
            "issue": "Engine Overheating / Coolant System Leak",
            "recommendedService": "Tow Truck",
            "symptoms": "High coolant temperature gauge, steam from hood, or radiator/hose fluid leak.",
            "severity": "High",
            "estimatedCost": "PKR 3,000 - 8,500",
            "action": "Turn off the engine immediately to prevent head-gasket damage. Never open a hot radiator cap.",
            "mechanic": "High severity fault—request a flatbed tow truck or cooling-system specialist immediately.",
            "summary": "AI thermal/visual markers indicate critical engine overheating or coolant loss.",
            "speech": {
                "en": "High severity alert. AI diagnosis detected engine overheating or coolant loss. Turn off the engine immediately and do not open the radiator cap.",
                "ur": "انتباہ: انجن زیادہ گرم ہو رہا ہے یا کولنٹ لیک ہو رہا ہے۔ انجن فوراً بند کر دیں، گرم ریڈی ایٹر کا ڈھکن ہرگز نہ کھولیں، اور فوری مدد طلب کریں۔",
            },
        },
        "ENGINE_KNOCKING": {
            "issue": "Belt Slippage / Engine Mechanical Knock",
            "recommendedService": "Tow Truck",
            "symptoms": "High-pitched belt squeal, metallic knocking, or irregular idle vibration in engine acoustics.",
            "severity": "High",
            "estimatedCost": "PKR 2,500 - 9,000",
            "action": "Avoid high RPM acceleration and park safely. Check engine oil level once cooled.",
            "mechanic": "Request an on-site engine mechanic or tow service before driving further.",
            "summary": "Acoustic frequency analysis detected abnormal belt friction or internal engine knocking.",
            "speech": {
                "en": "Acoustic analysis detected abnormal engine knocking or belt slippage. Park safely and request an engine mechanic inspection.",
                "ur": "انجن کی آواز کے تجزیے میں غیر معمولی کھٹکھٹاہٹ یا بیلٹ سلپ ہونے کی نشاندہی ہوئی ہے۔ گاڑی محفوظ جگہ روکیں اور مکینک سے معائنہ کروائیں۔",
            },
        },
    }

    def __init__(self, model_path: Path):
        self.model_path = model_path
        self.interpreter = None
        self._lock = Lock()
        self._load_model()

    def _load_model(self) -> None:
        if not self.model_path.exists():
            return
        try:
            from ai_edge_litert.interpreter import Interpreter

            model = Interpreter(model_path=str(self.model_path))
            model.allocate_tensors()
            if tuple(model.get_output_details()[0]["shape"]) != (1, len(self.LABELS)):
                raise ValueError("Fault model label count mismatch")
            self.interpreter = model
        except Exception as exc:
            print(f"TFLite load failed: {exc}")

    @property
    def is_loaded(self) -> bool:
        return self.interpreter is not None

    def classify_image(self, raw_bytes: bytes) -> tuple[str, float]:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as source:
                if source.width * source.height > 20_000_000:
                    raise ValueError("Image too large")
                img = source.convert("RGB").resize((224, 224))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid or corrupted vehicle image.") from exc

        arr = np.asarray(img, dtype=np.float32) / 255.0

        if not self.is_loaded:
            raise HTTPException(status_code=503, detail="Vehicle model is unavailable.")
        with self._lock:
            input_details = self.interpreter.get_input_details()
            output_details = self.interpreter.get_output_details()
            tensor = np.expand_dims(arr, axis=0).astype(input_details[0]["dtype"])
            self.interpreter.set_tensor(input_details[0]["index"], tensor)
            self.interpreter.invoke()
            probs = self.interpreter.get_tensor(output_details[0]["index"])[0]
            if not np.isfinite(probs).all():
                raise HTTPException(status_code=503, detail="Invalid prediction.")
            return self.LABELS[int(np.argmax(probs))], float(np.max(probs))

    @staticmethod
    def classify_audio(raw_bytes: bytes) -> str:
        # Decode browser WebM, phone M4A and WAV before measuring the waveform.
        try:
            with av.open(io.BytesIO(raw_bytes), options={"protocol_whitelist": "pipe"}) as recording:
                if not recording.streams.audio or not set(recording.format.name.split(",")) & {
                    "wav", "mp4", "mov", "webm", "matroska", "ogg", "mp3", "aac",
                }:
                    raise ValueError("Unsupported recording")
                resampler = av.AudioResampler(format="flt", layout="mono", rate=8000)
                samples = []
                length = 0
                for frame in recording.decode(audio=0):
                    for chunk in resampler.resample(frame):
                        length += chunk.samples
                        if length > 8000 * 60:
                            raise ValueError("Recording too long")
                        samples.append(chunk.to_ndarray().flatten())
                if length < 800:
                    raise ValueError("Recording too short")
                pcm = np.concatenate(samples)
        except (av.FFmpegError, ValueError, EOFError) as exc:
            raise HTTPException(400, "Upload a valid audio recording of up to 60 seconds.") from exc

        rms = float(np.sqrt(np.mean(pcm ** 2)))
        zcr = float(np.mean(np.diff(np.signbit(pcm))))
        if not np.isfinite(rms) or rms < 0.005 or (rms <= 0.08 and zcr <= 0.14):
            raise HTTPException(422, "Audio is inconclusive. Describe the symptoms or record again.")
        return "ENGINE_KNOCKING"

    @staticmethod
    def match_symptom_keywords(text: str) -> Optional[str]:
        patterns = [
            (r"overheat\w*|heating|heat|steam|coolant|radiator|smoke|temperature", "ENGINE_OVERHEATING"),
            (r"tires?|tyres?|puncture\w*|flat|wheels?", "FLAT_TIRE"),
            (r"battery|start(?:ing|er)?|crank\w*|jump|alternator|dead", "BATTERY_FAILURE"),
            (r"knock\w*|noises?|belt|squeal\w*", "ENGINE_KNOCKING"),
        ]
        for pattern, key in patterns:
            if re.search(rf"\b(?:{pattern})\b", text, re.IGNORECASE):
                return key
        return None

    def diagnose(self, mode, symptoms, image_bytes=None, audio_bytes=None) -> dict:
        if mode not in ("image", "sound") or (image_bytes is not None and mode != "image") \
                or (audio_bytes is not None and mode != "sound"):
            raise HTTPException(400, "Invalid diagnosis mode or file combination.")
        confidence = None
        if image_bytes is not None:
            fault_key, confidence = self.classify_image(image_bytes)
            engine = "TFLite-MobileNetV2"
        elif audio_bytes is not None:
            fault_key = self.classify_audio(audio_bytes)
            engine = "Audio heuristic"
        else:
            fault_key = self.match_symptom_keywords(symptoms)
            engine = "Symptom keywords"
            if not fault_key:
                raise HTTPException(422, "Describe a specific problem or attach a photo or recording.")

        result = dict(self.KNOWLEDGE_BASE[fault_key])
        result["modelEngine"] = engine
        if confidence is not None:
            result["confidence"] = round(confidence * 100, 1)
            if confidence < self.MIN_CONFIDENCE_THRESHOLD:
                raise HTTPException(422, "Image is inconclusive. Try a clearer photo or describe the symptoms.")
        else:
            result["summary"] = f"Preliminary suggestion based on {engine.lower()}. Ask a mechanic to confirm."
            result["speech"] = {}
        if symptoms:
            result["symptoms"] = symptoms
        return {"success": True, "diagnosis": result}


class FaceBiometricEngine:
    """Encapsulates YuNet face detection, SFace embeddings, and 3-angle liveness verification."""

    def __init__(self, model_dir: Path):
        self.detector_path = model_dir / "face_detection_yunet_2023mar.onnx"
        self.recognizer_path = model_dir / "face_recognition_sface_2021dec_int8.onnx"
        self._detector = None
        self._recognizer = None
        self._lock = Lock()

    def _get_models(self):
        if not self.detector_path.is_file() or not self.recognizer_path.is_file():
            raise RuntimeError("The YuNet and SFace face models are not installed.")
        if self._detector is None:
            self._detector = cv2.FaceDetectorYN.create(
                str(self.detector_path), "", (320, 320), 0.6, 0.3, 5000,
            )
        if self._recognizer is None:
            self._recognizer = cv2.FaceRecognizerSF.create(str(self.recognizer_path), "")
        return self._detector, self._recognizer

    @staticmethod
    def analyze_face_frame(raw_bytes: bytes) -> tuple[bool, float, float, str]:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as source:
                if source.width * source.height > 20_000_000:
                    raise ValueError("Image too large")
                img = source.convert("RGB")
        except Exception:
            return False, 0.0, 0.5, "Invalid or corrupted image file."

        width, height = img.size
        if width < 120 or height < 120:
            return False, 0.0, 0.5, "Image resolution too low for biometric verification."

        resized = img.resize((160, 160))
        arr = np.asarray(resized, dtype=np.float32)

        gray = np.mean(arr, axis=2)
        mean_brightness = float(np.mean(gray))
        contrast = float(np.std(gray))
        if mean_brightness < 25.0 or mean_brightness > 245.0 or contrast < 12.0:
            return False, 0.0, 0.5, "Poor lighting or occluded camera detected. Ensure your face is clearly lit."

        roi = arr[24:136, 32:128, :]
        r, g, b = roi[:, :, 0], roi[:, :, 1], roi[:, :, 2]
        cb = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b
        cr = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b
        rgb_skin = (r > 60) & (g > 35) & (b > 20) & (r > g) & (r > b) & (np.abs(r - g) > 10)
        ycbcr_skin = (cr >= 130) & (cr <= 178) & (cb >= 75) & (cb <= 130)
        skin_mask = rgb_skin & ycbcr_skin

        skin_ratio = float(np.mean(skin_mask))
        if skin_ratio < 0.08:
            return False, skin_ratio, 0.5, "No clear face detected in frame. Center your face inside the guide."

        col_weights = np.sum(skin_mask, axis=0)
        total_weight = float(np.sum(col_weights))
        if total_weight > 0:
            cols = np.arange(col_weights.size, dtype=np.float32)
            centroid_x = float(np.sum(cols * col_weights) / total_weight) / float(col_weights.size)
        else:
            centroid_x = 0.5
        return True, skin_ratio, centroid_x, "OK"

    @staticmethod
    def _face_embedding(raw_bytes: bytes, detector, recognizer) -> np.ndarray:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as source:
                if source.width * source.height > 20_000_000:
                    raise ValueError("Image too large")
        except (OSError, Image.DecompressionBombError) as exc:
            raise ValueError("Invalid face image.") from exc
        image = cv2.imdecode(np.frombuffer(raw_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("An uploaded image is invalid or could not be decoded.")
        height, width = image.shape[:2]
        detector.setInputSize((width, height))
        _, faces = detector.detect(image)
        if faces is None or len(faces) == 0:
            raise ValueError("A clear face was not detected in one of the submitted images.")
        if len(faces) != 1:
            raise ValueError("Only one face should be visible.")
        face = faces[0]
        embedding = recognizer.feature(recognizer.alignCrop(image, face)).flatten().astype(np.float32)
        norm = float(np.linalg.norm(embedding))
        if not norm:
            raise ValueError("The face embedding could not be calculated.")
        return embedding / norm

    def verify_liveness(self, front_bytes: bytes, right_bytes: bytes, left_bytes: bytes) -> dict:
        frames = {"front": front_bytes, "right": right_bytes, "left": left_bytes}
        metrics = {}
        for angle, raw in frames.items():
            ok, skin_ratio, centroid_x, reason = self.analyze_face_frame(raw)
            if not ok:
                return {
                    "verified": False,
                    "livenessScore": 0.0,
                    "message": f"{angle.capitalize()} scan failed: {reason}",
                }
            metrics[angle] = {"skin_ratio": skin_ratio, "centroid_x": centroid_x}

        if len(set(frames.values())) != 3:
            return {
                "verified": False,
                "livenessScore": 0.0,
                "message": "Duplicate frames detected. Please capture distinct front, right, and left head angles.",
            }

        avg_skin = (
            metrics["front"]["skin_ratio"]
            + metrics["right"]["skin_ratio"]
            + metrics["left"]["skin_ratio"]
        ) / 3.0
        pose_spread = abs(metrics["right"]["centroid_x"] - metrics["left"]["centroid_x"])
        if pose_spread < 0.015:
            return {"verified": False, "livenessScore": 0.0, "message": "Turn your head for each angle."}
        with self._lock:
            detector, recognizer = self._get_models()
            try:
                front, right, left = [
                    self._face_embedding(frame, detector, recognizer) for frame in frames.values()
                ]
            except ValueError as exc:
                return {"verified": False, "livenessScore": 0.0, "message": str(exc)}
            if min(np.dot(front, right), np.dot(front, left)) < 0.363:
                return {"verified": False, "livenessScore": 0.0, "message": "Face scans do not match."}
        clarity_score = min(1.0, avg_skin / 0.28) * 0.65
        movement_score = min(1.0, pose_spread / 0.12) * 0.35
        liveness_score = round(100 * (clarity_score + movement_score), 1)

        return {
            "verified": True,
            "livenessScore": liveness_score,
            "anglesVerified": 3,
            "message": "Multi-angle biometric liveness verified.",
        }

    def compare_mechanic_biometric(
        self,
        cnic_bytes: bytes,
        front_bytes: bytes,
        right_bytes: bytes,
        left_bytes: bytes,
    ) -> dict:
        live_frames = [front_bytes, right_bytes, left_bytes]
        if len({cnic_bytes, *live_frames}) < 4:
            return {
                "isMatch": False,
                "matchScore": 0.0,
                "livenessVerified": False,
                "anglesVerified": 0,
                "message": "Duplicate images detected. Capture the CNIC and each live angle separately.",
            }

        liveness = [self.analyze_face_frame(frame) for frame in live_frames]
        if not all(result[0] for result in liveness):
            failed = next(result for result in liveness if not result[0])
            return {
                "isMatch": False,
                "matchScore": 0.0,
                "livenessVerified": False,
                "anglesVerified": 0,
                "message": failed[3],
            }

        pose_spread = abs(liveness[1][2] - liveness[2][2])
        if pose_spread < 0.015:
            return {
                "isMatch": False,
                "matchScore": 0.0,
                "livenessVerified": False,
                "anglesVerified": 0,
                "message": "The right and left scans do not show enough head movement. Please retake all three angles.",
            }

        with self._lock:
            detector, recognizer = self._get_models()
            cnic_embedding = self._face_embedding(cnic_bytes, detector, recognizer)
            scores = [
                float(np.dot(cnic_embedding, self._face_embedding(frame, detector, recognizer)))
                for frame in live_frames
            ]

        mean_similarity = float(np.mean(scores))
        match_score = round(max(0.0, min(100.0, (mean_similarity + 1.0) * 50.0)), 1)
        is_match = mean_similarity >= 0.363 and sum(score >= 0.363 for score in scores) >= 2
        liveness_score = (
            0.65 * min(1.0, sum(x[1] for x in liveness) / 0.84)
            + 0.35 * min(1.0, pose_spread / 0.12)
        )

        return {
            "isMatch": is_match,
            "matchScore": match_score,
            "livenessVerified": True,
            "livenessScore": round(liveness_score * 100, 1),
            "anglesVerified": 3,
            "message": (
                "CNIC face matches the live scan."
                if is_match
                else "The live face did not match the CNIC photo. Please retake the scans or contact support."
            ),
        }


MODEL_DIRECTORY = Path(__file__).parent / "models"
fault_model = VehicleFaultModel(MODEL_DIRECTORY / "vehicle_fault.tflite")
biometric_engine = FaceBiometricEngine(MODEL_DIRECTORY)

app = FastAPI(title="RoadRescue AI Diagnosis Microservice", version="1.0.0")
allowed_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://127.0.0.1:5000,http://localhost:5000").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-AI-Service-Key"],
)


@app.get("/")
def health():
    return {
        "status": "running",
        "service": "RoadRescue AI ML Service",
        "tfliteLoaded": fault_model.is_loaded,
    }


@app.post("/verify-mechanic-biometric", dependencies=[Depends(InputSecurityGuard.verify_api_key)])
async def verify_mechanic_biometric(
    cnicFront: UploadFile = File(...),
    front: UploadFile = File(...),
    right: UploadFile = File(...),
    left: UploadFile = File(...),
):
    try:
        return biometric_engine.compare_mechanic_biometric(
            await InputSecurityGuard.read_bounded(cnicFront, "CNIC front"),
            await InputSecurityGuard.read_bounded(front, "Front scan"),
            await InputSecurityGuard.read_bounded(right, "Right scan"),
            await InputSecurityGuard.read_bounded(left, "Left scan"),
        )
    except ValueError as exc:
        return {
            "isMatch": False,
            "matchScore": 0.0,
            "livenessVerified": False,
            "anglesVerified": 0,
            "message": str(exc),
        }


@app.post("/verify-face", dependencies=[Depends(InputSecurityGuard.verify_api_key)])
async def verify_face(
    front: UploadFile = File(...),
    right: UploadFile = File(...),
    left: UploadFile = File(...),
):
    return biometric_engine.verify_liveness(
        await InputSecurityGuard.read_bounded(front, "Front scan"),
        await InputSecurityGuard.read_bounded(right, "Right scan"),
        await InputSecurityGuard.read_bounded(left, "Left scan"),
    )


@app.post("/predict", dependencies=[Depends(InputSecurityGuard.verify_api_key)])
async def predict_fault(
    mode: str = Form("image"),
    symptoms: str = Form(""),
    image: Optional[UploadFile] = File(None),
    audio: Optional[UploadFile] = File(None),
):
    safe_symptoms = InputSecurityGuard.sanitize_symptoms(symptoms)
    image_bytes = await InputSecurityGuard.read_bounded(image, "Vehicle image")
    audio_bytes = await InputSecurityGuard.read_bounded(audio, "Engine audio")
    return fault_model.diagnose(mode, safe_symptoms, image_bytes=image_bytes, audio_bytes=audio_bytes)

import io
import math
import os
import struct
import unittest
import wave

from fastapi.testclient import TestClient
from PIL import Image

import main


def make_jpeg_bytes(color=(200, 40, 40), size=(224, 224)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def make_wav_bytes(amplitude=16000, freq=600, frames_count=1600) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        pcm = b"".join(
            struct.pack("<h", int(amplitude * math.sin(2 * math.pi * freq * i / 8000)))
            for i in range(frames_count)
        )
        wf.writeframes(pcm)
    return buf.getvalue()


class AiServiceTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        self._prev_key = os.environ.get("AI_SERVICE_API_KEY")
        os.environ.pop("AI_SERVICE_API_KEY", None)

    def tearDown(self):
        if self._prev_key is not None:
            os.environ["AI_SERVICE_API_KEY"] = self._prev_key
        else:
            os.environ.pop("AI_SERVICE_API_KEY", None)

    def test_health_endpoint_reports_loaded_tflite_model(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "running")
        self.assertTrue(body["tfliteLoaded"])

    def test_predict_api_key_guard_enforces_header_when_configured(self):
        os.environ["AI_SERVICE_API_KEY"] = "secret-ai-key"
        unauth = self.client.post("/predict", data={"mode": "image", "symptoms": "flat tire"})
        self.assertEqual(unauth.status_code, 401)

        auth = self.client.post(
            "/predict",
            data={"mode": "image", "symptoms": "flat tire"},
            headers={"X-AI-Service-Key": "secret-ai-key"},
        )
        self.assertEqual(auth.status_code, 200)
        self.assertEqual(auth.json()["diagnosis"]["recommendedService"], "Flat Tire")

    def test_predict_image_and_wav_audio_diagnosis(self):
        img_bytes = make_jpeg_bytes((20, 20, 20))
        img_resp = self.client.post(
            "/predict",
            data={"mode": "image", "symptoms": ""},
            files={"image": ("car.jpg", img_bytes, "image/jpeg")},
        )
        self.assertEqual(img_resp.status_code, 200)
        self.assertEqual(img_resp.json()["diagnosis"]["modelEngine"], "TFLite-MobileNetV2")

        wav_bytes = make_wav_bytes()
        wav_resp = self.client.post(
            "/predict",
            data={"mode": "sound", "symptoms": ""},
            files={"audio": ("engine.wav", wav_bytes, "audio/wav")},
        )
        self.assertEqual(wav_resp.status_code, 200)
        self.assertEqual(wav_resp.json()["diagnosis"]["recommendedService"], "Tow Truck")

    def test_verify_face_rejects_duplicate_or_dark_frames(self):
        dark_img = make_jpeg_bytes((5, 5, 5), size=(160, 160))
        resp = self.client.post(
            "/verify-face",
            files={
                "front": ("f.jpg", dark_img, "image/jpeg"),
                "right": ("r.jpg", dark_img, "image/jpeg"),
                "left": ("l.jpg", dark_img, "image/jpeg"),
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.json()["verified"])

    def test_empty_unknown_and_mismatched_inputs_never_return_a_diagnosis(self):
        for data in ({}, {"symptoms": "tired"}, {"mode": "bad", "symptoms": "battery"}):
            with self.subTest(data=data):
                response = self.client.post("/predict", data=data)
                self.assertIn(response.status_code, [400, 422])
                self.assertNotIn("diagnosis", response.json())

    def test_corrupt_image_cannot_be_masked_by_symptoms(self):
        response = self.client.post("/predict", data={"symptoms": "flat tire"},
                                    files={"image": ("x.jpg", b"broken", "image/jpeg")})
        self.assertEqual(response.status_code, 400)

    def test_audio_rejects_corruption_and_silence(self):
        for raw, expected in [(b"bad", 400), (make_wav_bytes(amplitude=0), 422)]:
            response = self.client.post("/predict", data={"mode": "sound"},
                                        files={"audio": ("x.wav", raw, "audio/wav")})
            self.assertEqual(response.status_code, expected)

    def test_browser_and_phone_audio_are_decoded(self):
        import av
        for container, codec in [("webm", "libopus"), ("mp4", "aac")]:
            with self.subTest(container=container):
                out = io.BytesIO()
                with av.open(io.BytesIO(make_wav_bytes(frames_count=8000))) as wav:
                    with av.open(out, "w", format=container) as recording:
                        stream = recording.add_stream(codec, rate=48000)
                        stream.cctx.layout = "mono"
                        for frame in wav.decode(audio=0):
                            for packet in stream.encode(frame):
                                recording.mux(packet)
                        for packet in stream.encode():
                            recording.mux(packet)
                result = self.client.post("/predict", data={"mode": "sound"},
                                          files={"audio": ("test." + container, out.getvalue(), "audio/" + container)})
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(result.json()["diagnosis"]["modelEngine"], "Audio heuristic")
                self.assertNotIn("confidence", result.json()["diagnosis"])

    def test_missing_model_fails_without_guessing_from_image_color(self):
        from pathlib import Path
        model = main.VehicleFaultModel(Path("absent.tflite"))
        with self.assertRaises(main.HTTPException) as error:
            model.classify_image(make_jpeg_bytes())
        self.assertEqual(error.exception.status_code, 503)

    def test_duplicate_mechanic_scans_are_not_verified(self):
        raw = make_jpeg_bytes()
        files = {name: (name + ".jpg", raw, "image/jpeg") for name in ["front", "left", "right", "cnicFront"]}
        result = self.client.post("/verify-mechanic-biometric", files=files).json()
        self.assertFalse(result["isMatch"])
        self.assertFalse(result["livenessVerified"])

    def test_face_models_load_on_cpu(self):
        det, rec = main.biometric_engine._get_models()
        self.assertIsNotNone(det)
        self.assertIsNotNone(rec)


if __name__ == "__main__":
    unittest.main()

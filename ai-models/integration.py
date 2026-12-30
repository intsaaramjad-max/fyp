"""Run the cross-service suite on loopback with a disposable test API key."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import threading
import time

import uvicorn


def main():
    os.environ["AI_SERVICE_API_KEY"] = secrets.token_hex(32)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        config = uvicorn.Config("main:app", log_level="warning")
        server = uvicorn.Server(config)
        thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                if not thread.is_alive():
                    raise RuntimeError("AI server failed to start")
                time.sleep(0.1)
            else:
                raise TimeoutError("AI server startup timed out")
            env = {**os.environ, "TEST_AI_PORT": str(listener.getsockname()[1]),
                   "TEST_AI_KEY": os.environ["AI_SERVICE_API_KEY"]}
            return subprocess.run(
                ["node", "--test", "--test-reporter=spec", "test/integration.cjs"],
                cwd=Path(__file__).resolve().parent.parent / "backend", env=env,
            ).returncode
        finally:
            server.should_exit = True
            thread.join(timeout=5)


if __name__ == "__main__":
    raise SystemExit(main())

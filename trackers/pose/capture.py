"""Doc webcam mot lan, chia hinh cho hai bo bam:

  - facetracker.py cua OpenSeeFace (khong sua), nhan hinh qua stdin (--raw-rgb)
  - MediaPipe Pose o day, gui 16 diem vai/khuyu/co tay/hong/chan qua UDP 11574

Khong luu hay gui hinh di dau.
"""
import argparse
import json
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision

ROOT = Path(__file__).resolve().parents[2]
TRACKER_DIR = ROOT / "vendor" / "OpenSeeFace"
TRACKER_PYTHON = TRACKER_DIR / ".venv" / "Scripts" / "python.exe"
MODEL = ROOT / "vendor" / "pose_landmarker_full.task"
HAND_MODEL = ROOT / "vendor" / "hand_landmarker.task"
HAND_NEAR = 0.2  # ban tay cach co tay cua pose xa hon the (tinh theo chieu cao hinh) thi bo
WIDTH, HEIGHT, FPS = 640, 360, 30
POSE_INTERVAL = 1 / 20  # chay du 30 lan/giay tung lam bam mat tut fps
REPORT_SECONDS = 5
# vai, khuyu, co tay, hong, goi, co chan, got, mui chan: trai roi phai cua nguoi that
POINTS = tuple(range(11, 17)) + tuple(range(23, 33))


class Latest:
    """Chi giu khung moi nhat, de khong bao gio xep hang hinh cu."""

    def __init__(self):
        self.cond = threading.Condition()
        self.frame = None
        self.seq = 0
        self.closed = False

    def put(self, frame):
        with self.cond:
            self.frame = frame
            self.seq += 1
            self.cond.notify_all()

    def close(self):
        with self.cond:
            self.closed = True
            self.cond.notify_all()

    def wait(self, after):
        with self.cond:
            self.cond.wait_for(lambda: self.closed or self.seq > after)
            return (None, after) if self.closed else (self.frame, self.seq)


def feed_face_tracker(latest, process):
    seen = 0
    while True:
        frame, seen = latest.wait(seen)
        if frame is None:
            return
        try:
            process.stdin.write(frame.tobytes())
            process.stdin.flush()
        except OSError:
            latest.close()
            return


def match_hands(result, points, aspect):
    """Ghep ban tay vao tay trai/phai theo co tay cua pose, khong dua vao nhan Left/Right."""
    pairs = []
    for h, marks in enumerate(result.hand_landmarks):
        for side in (0, 1):
            wrist = points[4 + side]
            distance = ((marks[0].x * aspect - wrist[0]) ** 2 + (marks[0].y - wrist[1]) ** 2) ** 0.5
            if distance < HAND_NEAR:
                pairs.append((distance, h, side))
    hands, used = [None, None], set()
    for _, h, side in sorted(pairs):
        if h not in used and hands[side] is None:
            used.add(h)
            hands[side] = [[p.x, p.y, p.z] for p in result.hand_world_landmarks[h]]
    return hands


def track_pose(latest, counts):
    hand_options = vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(HAND_MODEL)),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
    )
    options = vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODEL)),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
    )
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    aspect = WIDTH / HEIGHT
    seen = 0
    last_ms = 0
    with vision.PoseLandmarker.create_from_options(options) as landmarker, \
            vision.HandLandmarker.create_from_options(hand_options) as hand_landmarker:
        while True:
            time.sleep(max(0.0, last_ms / 1000 + POSE_INTERVAL - time.monotonic()))
            frame, seen = latest.wait(seen)
            if frame is None:
                return
            rgb =cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            last_ms = max(last_ms + 1, int(time.monotonic() * 1000))
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = landmarker.detect_for_video(image, last_ms)
            counts["pose"] += 1
            if not result.pose_landmarks:
                continue
            marks = result.pose_landmarks[0]
            # x va z nhan voi ti le khung hinh de goc khong bi bop meo.
            points = [
                [marks[i].x * aspect, marks[i].y, marks[i].z * aspect, marks[i].visibility] for i in POINTS
            ]
            world = [[p.x, p.y, p.z] for p in (result.pose_world_landmarks[0][i] for i in POINTS)]
            hands = match_hands(hand_landmarker.detect_for_video(image, last_ms), points, aspect)
            sock.sendto(json.dumps({"lm": points, "w": world, "h": hands}).encode(), ("127.0.0.1", 11574))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("-c", "--camera", type=int, default=0)
    args = parser.parse_args()

    for path in (TRACKER_PYTHON, MODEL, HAND_MODEL):
        if not path.exists():
            sys.exit(f"Thieu {path}. Xem README.")

    camera = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW)
    camera.set(cv2.CAP_PROP_FRAME_WIDTH, WIDTH)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, HEIGHT)
    camera.set(cv2.CAP_PROP_FPS, FPS)
    if not camera.isOpened():
        sys.exit(f"Khong mo duoc camera {args.camera}. App khac dang dung?")

    face = subprocess.Popen(
        [str(TRACKER_PYTHON), "facetracker.py", "--raw-rgb", "1", "-W", str(WIDTH), "-H", str(HEIGHT),
         "-F", str(FPS), "-m", "1", "--model", "3", "-s", "1"],
        cwd=TRACKER_DIR,
        stdin=subprocess.PIPE,
    )
    latest = Latest()
    counts = {"camera": 0, "pose": 0}
    threads = [
        threading.Thread(target=feed_face_tracker, args=(latest, face), daemon=True),
        threading.Thread(target=track_pose, args=(latest, counts), daemon=True),
    ]
    for thread in threads:
        thread.start()
    print(f"Camera {args.camera}: bam mat, tay va chan. Dong cua so de dung.", flush=True)

    failures = 0
    report_at = time.monotonic()
    try:
        while not latest.closed and face.poll() is None and all(t.is_alive() for t in threads):
            ok, frame = camera.read()
            if not ok:
                failures += 1
                if failures > 100:
                    print("Camera ngung gui hinh.", flush=True)
                    break
                time.sleep(0.02)
                continue
            failures = 0
            if frame.shape[1] != WIDTH or frame.shape[0] != HEIGHT:
                frame = cv2.resize(frame, (WIDTH, HEIGHT))
            latest.put(frame)
            counts["camera"] += 1
            elapsed = time.monotonic() - report_at
            if elapsed >= REPORT_SECONDS:
                print(f"webcam {counts['camera'] / elapsed:.0f} fps, tay chan {counts['pose'] / elapsed:.0f} lan/giay", flush=True)
                counts.update(camera=0, pose=0)
                report_at = time.monotonic()
    except KeyboardInterrupt:
        pass
    finally:
        # Phai tat tracker mat: het du lieu o stdin thi no lap vo tan.
        face.kill()
        latest.close()
        camera.release()


if __name__ == "__main__":
    main()

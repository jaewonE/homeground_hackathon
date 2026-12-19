"""RapidOCR(PP-OCRv5 한국어) 래퍼. 완전 로컬 실행, 외부 API 없음."""
from __future__ import annotations

import threading
from dataclasses import dataclass

import cv2
import numpy as np
from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

_engine: RapidOCR | None = None
_lock = threading.Lock()


def engine() -> RapidOCR:
    global _engine
    if _engine is None:
        _engine = RapidOCR(
            params={
                "Rec.lang_type": LangRec.KOREAN,
                "Rec.ocr_version": OCRVersion.PPOCRV5,
                "Rec.model_type": ModelType.MOBILE,
                # 영수증은 글자가 작고 줄 간격이 좁아 기본값보다 느슨하게
                "Det.box_thresh": 0.4,
                "Det.thresh": 0.2,
                "Det.unclip_ratio": 1.8,
            }
        )
    return _engine


@dataclass
class Box:
    text: str
    score: float
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def yc(self) -> float:
        return (self.y0 + self.y1) / 2

    @property
    def h(self) -> float:
        return self.y1 - self.y0


def _prep(img: np.ndarray) -> np.ndarray:
    """너무 작은 이미지는 키우고, 너무 큰 이미지는 줄인다."""
    h, w = img.shape[:2]
    longest = max(h, w)
    if longest < 1000:
        s = 1000 / longest
        img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    elif longest > 2400:
        s = 2400 / longest
        img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return img


def _run(img: np.ndarray, dx: float = 0, dy: float = 0, scale: float = 1.0) -> list[Box]:
    with _lock:  # onnxruntime 세션 동시 호출 방지
        res = engine()(img)
    if res.boxes is None or res.txts is None:
        return []
    out: list[Box] = []
    for pts, t, sc in zip(res.boxes, res.txts, res.scores):
        p = np.asarray(pts, dtype=float)
        out.append(
            Box(
                t,
                float(sc),
                float(p[:, 0].min()) / scale + dx,
                float(p[:, 1].min()) / scale + dy,
                float(p[:, 0].max()) / scale + dx,
                float(p[:, 1].max()) / scale + dy,
            )
        )
    return out


def _reocr_band(img: np.ndarray, x0: int, y0: int, x1: int, y1: int, factor: float = 2.0) -> list[Box]:
    """한 구간을 잘라 키우고 흰 여백을 붙여 다시 읽는다."""
    h, w = img.shape[:2]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    if x1 - x0 < 8 or y1 - y0 < 8:
        return []
    crop = img[y0:y1, x0:x1]
    crop = cv2.resize(crop, None, fx=factor, fy=factor, interpolation=cv2.INTER_CUBIC)
    pad = 30
    crop = cv2.copyMakeBorder(crop, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(255, 255, 255))
    boxes = _run(crop)
    return [
        Box(b.text, b.score, (b.x0 - pad) / factor + x0, (b.y0 - pad) / factor + y0, (b.x1 - pad) / factor + x0, (b.y1 - pad) / factor + y0)
        for b in boxes
    ]


LOW_SCORE = 0.75


def _recover(img: np.ndarray, boxes: list[Box]) -> list[Box]:
    """1차에서 놓친 줄(큰 상호 글자, 긴 주소 등)을 다시 읽는다."""
    if not boxes:
        return boxes
    h, w = img.shape[:2]
    pitch = float(np.median([b.h for b in boxes])) * 1.45  # 대략적인 줄 간격
    out = list(boxes)

    # 1) 점수가 낮은 박스는 확대해서 재인식하고 더 나은 쪽을 쓴다
    for b in list(out):
        if b.score >= LOW_SCORE:
            continue
        m = int(b.h * 0.4)
        redo = _reocr_band(img, int(b.x0) - m, int(b.y0) - m, int(b.x1) + m, int(b.y1) + m)
        if redo and np.mean([r.score for r in redo]) > b.score:
            out.remove(b)
            out.extend(redo)

    # 2) 줄 사이/맨 위 큰 빈틈은 글자가 있었는데 못 찾았을 가능성이 높다
    rows = group_lines(out)
    ys = [(min(b.y0 for b in r), max(b.y1 for b in r)) for r in rows]
    bands: list[tuple[float, float]] = []
    if ys and ys[0][0] > pitch * 1.3:
        bands.append((0, ys[0][0]))
    for (_, a1), (b0, _) in zip(ys, ys[1:]):
        if b0 - a1 > pitch * 1.0:
            bands.append((a1, b0))
    for y0, y1 in bands:
        redo = _reocr_band(img, 0, int(y0) - 4, w, int(y1) + 4)
        out.extend(r for r in redo if r.score >= LOW_SCORE and len(r.text.strip()) >= 2)
    return out


def read_boxes(data: bytes) -> list[Box]:
    arr = np.frombuffer(data, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("이미지를 읽을 수 없습니다")
    img = _prep(img)
    return _recover(img, _run(img))


def group_lines(boxes: list[Box]) -> list[list[Box]]:
    """y 중심이 가까운 박스를 한 줄로 묶는다(기울어진 영수증도 어느 정도 허용)."""
    if not boxes:
        return []
    med_h = float(np.median([b.h for b in boxes])) or 1.0
    rows: list[list[Box]] = []
    for b in sorted(boxes, key=lambda b: b.yc):
        for row in rows:
            ref = float(np.mean([x.yc for x in row]))
            if abs(b.yc - ref) < med_h * 0.6:
                row.append(b)
                break
        else:
            rows.append([b])
    for row in rows:
        row.sort(key=lambda b: b.x0)
    rows.sort(key=lambda r: float(np.mean([x.yc for x in r])))
    return rows

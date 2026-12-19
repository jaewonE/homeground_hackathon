"""계기판 사진에서 누적 주행거리(ODO, km)를 찾는다.

속도(km/h), 주행 가능 거리, 구간 거리(TRIP), 연비와 구분하는 것이 핵심이다.
계기판 형식마다 숫자 위치가 달라 좌표를 쓰지 않고, OCR 글자와 주변 단서(Total/ODO 라벨, km 단위,
소수점 유무, 크기)만으로 후보를 점수화한다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .ocr import Box

LABEL = re.compile(r"(total|tota1|t0tal|odo|0do|odometer|누적|총\s*주행|주행\s*거리|합계)", re.I)
TRIP = re.compile(r"(trip|tr1p|구간|a\s*:|b\s*:|→|➔|▶|\|→|→\|)", re.I)
RANGE = re.compile(r"(range|주행\s*가능|남은|잔여|avail|배터리|battery)", re.I)
# 숫자 + km (km/h 는 제외). OCR이 km를 'Km','KM','㎞','krn','knn' 으로 읽는 경우도 허용
NUM_KM = re.compile(
    r"(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:km|㎞|krn|kin|knn)(?!\s*/\s*[hlL])(?![a-z])", re.I
)
NUM_ONLY = re.compile(r"(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{4,7})(?![\d.,])")


@dataclass
class Candidate:
    value: float
    text: str
    score: float
    ocr_conf: float
    reasons: list[str] = field(default_factory=list)


def _to_float(s: str) -> float | None:
    s = s.replace(",", "").replace(" ", "")
    try:
        return float(s)
    except ValueError:
        return None


def find_odo(rows: list[list[Box]]) -> dict:
    cands: list[Candidate] = []
    lines = [" ".join(b.text for b in r) for r in rows]
    confs = [sum(b.score for b in r) / len(r) for r in rows]
    heights = [max(b.h for b in r) for r in rows]
    max_h = max(heights) if heights else 1.0

    for i, line in enumerate(lines):
        # 라벨이 앞 줄에 있고 숫자만 아래 줄에 있는 계기판도 있어 앞뒤 한 줄까지 라벨로 본다
        ctx_prev = lines[i - 1] if i > 0 else ""
        pos = 0
        for m in NUM_KM.finditer(line):
            raw = m.group(1)
            val = _to_float(raw)
            if val is None or val < 1 or val > 2_000_000:
                continue
            before = line[pos : m.start()]
            pos = m.end()
            score = 1.0
            reasons: list[str] = []
            if LABEL.search(before) or (LABEL.search(ctx_prev) and not before.strip()):
                score += 4
                reasons.append("Total/ODO 라벨")
            if TRIP.search(before):
                score -= 3
                reasons.append("구간(TRIP) 표시")
            if RANGE.search(before) or RANGE.search(ctx_prev):
                score -= 3
                reasons.append("주행가능거리 표시")
            if "." in raw:
                score -= 2.5  # 누적거리는 대부분 정수, 소수점은 구간거리일 가능성이 높다
                reasons.append("소수점")
            else:
                score += 1
            digits = len(re.sub(r"\D", "", raw.split(".")[0]))
            score += min(3.0, max(0, digits - 3) * 0.7)  # 누적거리는 보통 가장 큰 숫자
            if val >= 1000:
                score += 1
            if val < 500:
                score -= 1  # 누적거리로는 너무 작음(주행가능거리일 가능성)
            score += 0.5 * (heights[i] / max_h)
            cands.append(Candidate(val, m.group(0).strip(), score, confs[i], reasons))

        if not NUM_KM.search(line):
            # km 가 없고 라벨만 있는 경우: "ODO 123456", "Total 30357"
            lm = LABEL.search(line)
            if lm:
                nm = NUM_ONLY.search(line[lm.end() :])
                if nm:
                    val = _to_float(nm.group(1))
                    if val:
                        cands.append(Candidate(val, nm.group(0), 4.0, confs[i], ["Total/ODO 라벨"]))

    if not cands:
        return {"odo": None, "confidence": 0.0, "candidates": [], "lines": lines, "reason": "누적 주행거리를 찾지 못했습니다"}

    cands.sort(key=lambda c: (c.score, c.value), reverse=True)
    best = cands[0]
    # 1위와 2위 점수 차가 작으면 신뢰도를 낮춘다(오인식 가능성)
    margin = best.score - cands[1].score if len(cands) > 1 else 3.0
    conf = max(0.0, min(0.99, best.ocr_conf * (0.55 + min(margin, 3.0) / 3.0 * 0.45)))
    if best.score < 2.0:
        conf = min(conf, 0.5)
    return {
        "odo": int(round(best.value)),
        "raw": best.text,
        "confidence": round(conf, 3),
        "candidates": [
            {"value": c.value, "text": c.text, "score": round(c.score, 2), "reasons": c.reasons} for c in cands[:6]
        ],
        "lines": lines,
        "reason": None if conf >= 0.6 else "인식 신뢰도가 낮습니다. 값을 확인해 주세요",
    }


def read_odo(data: bytes) -> dict:
    """1차 인식 후 실패/저신뢰면 하단·모서리를 확대해 다시 읽는다."""
    import cv2
    import numpy as np

    from .ocr import _prep, _reocr_band, _run, group_lines, read_boxes

    boxes = read_boxes(data)
    res = find_odo(group_lines(boxes))
    if res["odo"] is not None and res["confidence"] >= 0.6:
        return res

    img = _prep(cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR))
    h, w = img.shape[:2]
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    g = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(g)
    enh = cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
    extra: list[Box] = []
    for (x0, y0, x1, y1) in [
        (0, int(h * 0.62), w, h),
        (int(w * 0.5), int(h * 0.62), w, h),
        (0, int(h * 0.62), int(w * 0.5), h),
        (int(w * 0.25), int(h * 0.3), int(w * 0.75), int(h * 0.75)),
    ]:
        for src in (img, enh):
            extra += _reocr_band(src, x0, y0, x1, y1, factor=2.5)
    res2 = find_odo(group_lines(boxes + extra))
    if res2["odo"] is not None and (res["odo"] is None or res2["confidence"] > res["confidence"]):
        res2["reason"] = res2["reason"] or None
        return res2
    return res

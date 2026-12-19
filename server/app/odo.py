"""계기판 사진에서 누적 주행거리(ODO, km)를 찾는다.

속도(km/h), 주행 가능 거리, 구간 거리(TRIP), 연비와 구분하는 것이 핵심이다.
계기판 형식마다 숫자 위치가 달라 고정 좌표를 쓰지 않고, 다중 스케일·전처리 뷰와
주변 단서(Total/ODO 라벨, km 단위, 소수점 유무, 자릿수, 회전 복원)로 후보를 점수화한다.
"""
from __future__ import annotations

import re
import threading
from dataclasses import dataclass, field

import cv2
import numpy as np
from rapidocr import RapidOCR

from .ocr import Box, _lock as _kr_lock, engine as kr_engine, group_lines

_odo_engine: RapidOCR | None = None
_odo_lock = threading.Lock()


def odo_engine() -> RapidOCR:
    """숫자·7세그먼트·영문 라벨 인식에 강한 PP-OCRv6 엔진 (180° 오반전 방지를 위해 use_cls=False)."""
    global _odo_engine
    if _odo_engine is None:
        _odo_engine = RapidOCR(
            params={
                "Global.use_cls": False,
                "Det.box_thresh": 0.28,
                "Det.thresh": 0.16,
                "Det.unclip_ratio": 1.9,
            }
        )
    return _odo_engine


# ODO/TRIP 리셋 버튼 문구('ODO/TRIP', 'ODO/TRIP.DISP')는 주행거리 라벨이 아니므로 제외
LABEL = re.compile(
    r"(total|tota1|t0tal|(?:odo|0do|od0|0d0)(?!\s*/\s*tr)|odometer|누적|총\s*주행|주행\s*거리|합계)",
    re.I,
)
# 소형 LCD에서 'ODO'가 '000' 또는 'o00'으로 읽히는 패턴 (단, 000rpm 제외)
ODO_WEAK = re.compile(r"(?<![\dA-Za-z])(?:000|o00)(?!\s*r?\s*(?:pm|/min|min))(?![\dA-Za-z])", re.I)
TRIP = re.compile(r"(trip|tr1p|구간|(?<!총\s)(?<!누적\s)(?<!주행)거리|시간|h\s*:\s*m|a\s*:|b\s*:|→|➔|▶|\|→|→\|)", re.I)
RANGE = re.compile(r"(range|주행\s*가능|남은|잔여|avail|배터리|battery)", re.I)
BAD_UNIT_AFTER = re.compile(r"^\s*(?:/\s*[a-z0-9]|r?\s*pm|r/min|psi|%|℃|°|h\b|l\b|kwh)", re.I)
KM_WORD = re.compile(r"(?<![a-z])(?:km|㎞)(?!\s*/)(?![a-z])", re.I)
# 속도계 원형 눈금의 인접 숫자 2개가 붙어 읽힌 오탐 패턴 (예: '100 120' -> '100120', '120 140' -> '120140')
_DIAL_MERGED = {
    "4060", "6080", "80100", "100120", "120140", "140160", "160180", "180200", "200220", "220240", "240260",
    "021001", "041021", "061041", "081061",
}

# 숫자 + km (km/h, km/L, km/n 등 슬래시 단위는 모두 제외)
NUM_KM = re.compile(
    r"(?<![A-Za-z\d.])(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*"
    r"(?:km|㎞|krn|kin|knn|kom)(?!\s*/\s*[a-z0-9])(?![a-z])",
    re.I,
)
# '50008m' 처럼 4~7자리 숫자 뒤 k가 붙어 m만 남은 케이스
NUM_MERGED_M = re.compile(r"(?<![A-Za-z\d.])(\d{4,7})m(?![a-z0-9/])", re.I)
# 라벨 동반 숫자 ('ODO 2 15965' 같은 1자리+공백+5자리 분할 및 일반 3~7자리 허용)
NUM_AFTER_LABEL = re.compile(r"(?<![\d.,])(\d\s\d{4,5}|\d{1,3}(?:,\d{3})+|\d{3,7})(?![\d.,])")
# 라벨·단위 없는 단독 LCD 정수: 앞자리 0 패딩(007444, 092382) 또는 5~6자리 정수(10000~999999)
NUM_STANDALONE = re.compile(r"(?<![A-Za-z\d.,:-])(0\d{3,5}|[1-9]\d{4,5})(?![A-Za-z\d.,:/%-])")
HANGUL_WORD = re.compile(r"[가-힣]{2,}")


@dataclass
class Candidate:
    value: float
    text: str
    score: float
    ocr_conf: float
    reasons: list[str] = field(default_factory=list)
    box: tuple[float, float, float, float] | None = None
    from_v6_unlabelled: bool = False


def _to_float(s: str) -> float | None:
    s = s.replace(",", "").replace(" ", "")
    try:
        return float(s)
    except ValueError:
        return None


def _resize_max(img: np.ndarray, target_longest: int) -> tuple[np.ndarray, float]:
    h, w = img.shape[:2]
    longest = max(h, w)
    if longest == 0:
        return img, 1.0
    scale = target_longest / longest
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    return cv2.resize(img, None, fx=scale, fy=scale, interpolation=interp), scale


def _run_v6(img: np.ndarray, dx: float = 0.0, dy: float = 0.0, sx: float = 1.0, sy: float = 1.0) -> list[Box]:
    with _odo_lock:
        res = odo_engine()(img)
    if res.boxes is None or res.txts is None:
        return []
    out: list[Box] = []
    for pts, t, sc in zip(res.boxes, res.txts, res.scores):
        p = np.asarray(pts, dtype=float)
        out.append(
            Box(
                t,
                float(sc),
                float(p[:, 0].min()) / sx + dx,
                float(p[:, 1].min()) / sy + dy,
                float(p[:, 0].max()) / sx + dx,
                float(p[:, 1].max()) / sy + dy,
            )
        )
    return out


def _run_kr(img: np.ndarray, dx: float = 0.0, dy: float = 0.0, sx: float = 1.0, sy: float = 1.0) -> list[Box]:
    with _kr_lock:
        res = kr_engine()(img, use_cls=False)
    if res.boxes is None or res.txts is None:
        return []
    out: list[Box] = []
    for pts, t, sc in zip(res.boxes, res.txts, res.scores):
        p = np.asarray(pts, dtype=float)
        out.append(
            Box(
                t,
                float(sc),
                float(p[:, 0].min()) / sx + dx,
                float(p[:, 1].min()) / sy + dy,
                float(p[:, 0].max()) / sx + dx,
                float(p[:, 1].max()) / sy + dy,
            )
        )
    return out


def _iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ix0, iy0 = max(a[0], b[0]), max(a[1], b[1])
    ix1, iy1 = min(a[2], b[2]), min(a[3], b[3])
    iw, ih = max(0.0, ix1 - ix0), max(0.0, iy1 - iy0)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    area_a = max(1.0, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1.0, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / min(area_a, area_b)


def _row_bbox(row: list[Box]) -> tuple[float, float, float, float]:
    return (min(b.x0 for b in row), min(b.y0 for b in row), max(b.x1 for b in row), max(b.y1 for b in row))


def _extract_from_rows(rows: list[list[Box]], is_v6: bool = False) -> tuple[list[Candidate], list[str]]:
    cands: list[Candidate] = []
    if not rows:
        return cands, []

    lines = [" ".join(b.text for b in r) for r in rows]
    confs = [sum(b.score for b in r) / len(r) for r in rows]
    heights = [max(b.h for b in r) for r in rows]
    bboxes = [_row_bbox(r) for r in rows]
    max_h = max(heights) if heights else 1.0

    for i, line in enumerate(lines):
        ctx_prev = lines[i - 1] if i > 0 else ""
        ctx_next = lines[i + 1] if i + 1 < len(lines) else ""
        matched_spans: list[tuple[int, int]] = []

        # 1) 숫자 + km 단위 (가장 신뢰도 높은 기본 패턴)
        pos = 0
        km_matches = list(NUM_KM.finditer(line)) + list(NUM_MERGED_M.finditer(line))
        km_matches.sort(key=lambda m: m.start())
        for m in km_matches:
            if any(not (m.end() <= s0 or m.start() >= s1) for s0, s1 in matched_spans):
                continue
            after = line[m.end() : m.end() + 10]
            if BAD_UNIT_AFTER.search(after):
                continue
            raw = m.group(1)
            compact_digits = re.sub(r"\D", "", raw.split(".")[0])
            val = _to_float(raw)
            if val is None or val < 1 or val > 2_000_000:
                continue
            before = line[pos : m.start()]
            has_lbl_here = bool(LABEL.search(before)) or (bool(LABEL.search(ctx_prev)) and not before.strip())
            if compact_digits in _DIAL_MERGED and not has_lbl_here:
                continue
            matched_spans.append((m.start(), m.end()))
            pos = m.end()

            is_merged_m = m.re is NUM_MERGED_M
            score = 1.6 if is_merged_m else 2.2
            reasons: list[str] = ["km 단위(병합)" if is_merged_m else "km 단위"]

            if LABEL.search(before) or (LABEL.search(ctx_prev) and not before.strip()):
                score += 4.0
                reasons.append("Total/ODO 라벨")
            elif ODO_WEAK.search(before):
                score += 2.2
                reasons.append("ODO 추정 라벨")

            if TRIP.search(before) or (TRIP.search(ctx_prev) and len(ctx_prev.strip()) <= 10):
                score -= 3.5
                reasons.append("구간(TRIP) 표시")
            if RANGE.search(before) or RANGE.search(ctx_prev):
                score -= 3.5
                reasons.append("주행가능거리 표시")

            if "." in raw:
                score -= 3.0
                reasons.append("소수점")
            else:
                score += 1.0

            digits = len(re.sub(r"\D", "", raw.split(".")[0]))
            score += min(3.0, max(0, digits - 3) * 0.75)
            if val >= 1000:
                score += 1.0
            if val < 500 and "Total/ODO 라벨" not in reasons:
                score -= 1.2
            score += 0.4 * (heights[i] / max_h)
            cands.append(Candidate(val, m.group(0).strip(), score, confs[i], reasons, bboxes[i], False))

        # 2) 명시적 라벨(ODO / Total / 누적 / '000') 동반 숫자 (km 생략형 계기판)
        lm_line = LABEL.search(line)
        lm_prev = LABEL.search(ctx_prev)
        wm_line = ODO_WEAK.search(line) if not lm_line else None
        if lm_line or lm_prev or wm_line:
            for nm in NUM_AFTER_LABEL.finditer(line):
                if any(not (nm.end() <= s0 or nm.start() >= s1) for s0, s1 in matched_spans):
                    continue
                raw_n = nm.group(1)
                clean_n = re.sub(r"\D", "", raw_n)
                if raw_n.strip() in ("000",) or clean_n in _DIAL_MERGED:
                    continue
                after_n = line[nm.end() : nm.end() + 10]
                if BAD_UNIT_AFTER.search(after_n):
                    continue
                val = _to_float(raw_n)
                if val is None or val < 1 or val > 2_000_000:
                    continue
                digits = len(clean_n)
                if digits < 3:
                    continue
                # 같은 줄에서 라벨이 숫자보다 뒤에 있는 경우('215965 ODO')는 4자리 이상일 때만 인정 (속도계 '200 ... ODO' 배제)
                if lm_line:
                    if nm.start() < lm_line.start() and digits < 4:
                        continue
                    has_strong_label = True
                elif lm_prev:
                    if digits < 4 and len(line.strip()) > 8:
                        continue
                    has_strong_label = True
                else:
                    if wm_line and nm.start() < wm_line.start() and digits < 4:
                        continue
                    has_strong_label = False
                matched_spans.append((nm.start(), nm.end()))
                base = 5.2 if has_strong_label else 3.6
                rs = ["Total/ODO 라벨" if has_strong_label else "ODO 추정 라벨"]
                base += min(2.5, max(0, digits - 3) * 0.7)
                if val >= 1000:
                    base += 0.8
                cands.append(Candidate(val, raw_n.strip(), base, confs[i], rs, bboxes[i], False))

        # 3) 라벨·km가 모두 누락/분리된 단독 5~6자리 정수 또는 0-패딩 LCD 정수(007444, 092382, 30252 등)
        for sm in NUM_STANDALONE.finditer(line):
            if any(not (sm.end() <= s0 or sm.start() >= s1) for s0, s1 in matched_spans):
                continue
            raw_s = sm.group(1)
            if raw_s in _DIAL_MERGED:
                continue
            after_s = line[sm.end() : sm.end() + 10]
            before_s = line[: sm.start()]
            if BAD_UNIT_AFTER.search(after_s):
                continue
            val = _to_float(raw_s)
            if val is None or val < 100 or val > 1_500_000:
                continue
            # v6 엔진 극저신뢰 노이즈 배제 (한글 오독은 Stage 2B hangul_boxes IoU로 별도 제거)
            if is_v6 and confs[i] < 0.54:
                continue
            if not is_v6 and confs[i] < 0.58:
                continue

            digits = len(raw_s)
            score = 2.8 + min(2.4, max(0, digits - 3) * 0.7)
            rs = ["LCD 단독 정수"]
            if raw_s.startswith("0"):
                score += 0.7
                rs.append("앞자리 0 패딩")
            if KM_WORD.search(line) or (ctx_next.strip().lower() in ("km", "㎞")):
                score += 1.5
                rs.append("인접 km 표기")
            if TRIP.search(before_s):
                score -= 3.5
                rs.append("구간(TRIP) 표시")
            if RANGE.search(before_s) or RANGE.search(ctx_prev):
                score -= 3.0
                rs.append("주행가능거리 표시")
            cands.append(Candidate(val, raw_s, score, confs[i], rs, bboxes[i], is_v6))

    return cands, lines


def find_odo(rows: list[list[Box]]) -> dict:
    """하위 호환용 단일 패스 인터페이스."""
    cands, lines = _extract_from_rows(rows, is_v6=False)
    return _finalize(cands, lines)


def _finalize(cands: list[Candidate], lines: list[str]) -> dict:
    if not cands:
        return {
            "odo": None,
            "confidence": 0.0,
            "candidates": [],
            "lines": lines,
            "reason": "누적 주행거리를 찾지 못했습니다",
        }

    # 같은 위치(IoU > 0.25)에서 일부 뷰는 앞부분만('ODO 105') 읽고 다른 뷰는 전체 숫자('10511')를 읽은 경우 라벨 보너스 승계
    for c_long in cands:
        if not c_long.box or c_long.value < 1000:
            continue
        s_long = str(int(round(c_long.value)))
        for c_short in cands:
            if c_short is c_long or not c_short.box or c_short.value >= c_long.value:
                continue
            s_short = str(int(round(c_short.value)))
            if len(s_long) > len(s_short) >= 3 and s_long.startswith(s_short) and _iou(c_long.box, c_short.box) > 0.25:
                if "Total/ODO 라벨" in c_short.reasons and "Total/ODO 라벨" not in c_long.reasons:
                    c_long.score += 3.2
                    c_long.reasons.append("Total/ODO 라벨(위치승계)")
                    break

    # 동일 정수값 후보들을 묶어 최고 점수를 취하고, 다중 뷰 합의(consensus) 보너스 부여
    by_val: dict[int, list[Candidate]] = {}
    for c in cands:
        by_val.setdefault(int(round(c.value)), []).append(c)

    merged: list[Candidate] = []
    for ival, group in by_val.items():
        group.sort(key=lambda x: (x.score, x.ocr_conf), reverse=True)
        top = group[0]
        bonus = min(1.0, (len(group) - 1) * 0.35) if top.score >= 2.5 else 0.0
        reasons = list(top.reasons)
        if bonus >= 0.35:
            reasons.append(f"다중뷰 일치({len(group)})")
        merged.append(
            Candidate(
                float(ival) if top.value == int(top.value) else top.value,
                top.text,
                top.score + bonus,
                max(g.ocr_conf for g in group),
                reasons,
                top.box,
                all(g.from_v6_unlabelled for g in group),
            )
        )

    merged.sort(key=lambda c: (c.score, c.value), reverse=True)
    best = merged[0]
    margin = best.score - merged[1].score if len(merged) > 1 else 3.0
    conf = max(0.0, min(0.99, best.ocr_conf * (0.55 + min(max(margin, 0.0), 3.0) / 3.0 * 0.45)))
    if best.score < 2.2:
        conf = min(conf, 0.5)
    return {
        "odo": int(round(best.value)),
        "raw": best.text,
        "confidence": round(conf, 3),
        "candidates": [
            {"value": c.value, "text": c.text, "score": round(c.score, 2), "reasons": c.reasons}
            for c in merged[:6]
        ],
        "lines": lines,
        "reason": None if conf >= 0.6 else "인식 신뢰도가 낮습니다. 값을 확인해 주세요",
    }


def _eval_upright(img: np.ndarray, thorough: bool = True) -> tuple[list[Candidate], list[str]]:
    """단일 방향 이미지에서 단계별 다중 뷰 OCR을 수행해 후보를 수집한다."""
    all_cands: list[Candidate] = []
    primary_lines: list[str] = []

    # Stage 1: 표준 해상도 (1280px) PP-OCRv6 빠른 인식
    im_1280, s1 = _resize_max(img, 1280)
    rows_v6_1280 = group_lines(_run_v6(im_1280, sx=s1, sy=s1))
    c1, primary_lines = _extract_from_rows(rows_v6_1280, is_v6=True)
    all_cands.extend(c1)

    # 명확한 4자리 이상 라벨/km 고신뢰 매칭이 이미 나왔으면 즉시 조기 종료 (속도 최적화)
    if c1:
        c1_sorted = sorted(c1, key=lambda c: (c.score, c.value), reverse=True)
        top1 = c1_sorted[0]
        margin1 = top1.score - c1_sorted[1].score if len(c1_sorted) > 1 else 3.0
        if (
            not top1.from_v6_unlabelled
            and top1.value >= 1000
            and top1.score >= 5.2
            and top1.ocr_conf >= 0.82
            and margin1 >= 1.8
        ):
            return all_cands, primary_lines

    # Stage 2A: 640px 축소 블러 뷰 + 520px CLAHE 축소 뷰 (7세그먼트·도트 매트릭스 세그먼트 간격 연결)
    im_640, s640 = _resize_max(img, 640)
    im_640 = cv2.GaussianBlur(im_640, (3, 3), 0.6)
    c640, lines2 = _extract_from_rows(group_lines(_run_v6(im_640, sx=s640, sy=s640)), is_v6=True)
    all_cands.extend(c640)
    if not primary_lines:
        primary_lines = lines2

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(gray)
    enh = cv2.cvtColor(clahe, cv2.COLOR_GRAY2BGR)
    im_520, s2 = _resize_max(enh, 520)
    im_520 = cv2.GaussianBlur(im_520, (3, 3), 0.6)
    c2, _ = _extract_from_rows(group_lines(_run_v6(im_520, sx=s2, sy=s2)), is_v6=True)
    all_cands.extend(c2)

    # Stage 2B: 한국어 PP-OCRv5 (use_cls=False) — 한글 라벨('누적','주행가능','거리') 및 한글 영역 오독 필터링
    # (단, 7세그먼트 '333'을 한글 '크크크'로 저신뢰 오독한 박스는 실제 한글 단어가 아니므로 제외)
    boxes_kr = _run_kr(im_1280, sx=s1, sy=s1)
    hangul_boxes = [
        (b.x0, b.y0, b.x1, b.y1)
        for b in boxes_kr
        if b.score >= 0.78 and HANGUL_WORD.search(b.text) and not re.fullmatch(r"[크글급ㅋ트ㄷ\s]+", b.text)
    ]
    if hangul_boxes:
        all_cands = [
            c
            for c in all_cands
            if not (c.from_v6_unlabelled and c.box and any(_iou(c.box, hb) > 0.25 for hb in hangul_boxes))
        ]
    c_kr, lines_kr = _extract_from_rows(group_lines(boxes_kr), is_v6=False)
    all_cands.extend(c_kr)
    if lines_kr:
        primary_lines = lines_kr

    if not thorough:
        return all_cands, primary_lines

    best_val_so_far = max((c.value for c in all_cands if c.score >= 4.2), default=0.0)
    best_so_far = max((c.score for c in all_cands), default=0.0)
    # 1000km 미만의 짧은 3자리 후보('105' 등)만 잡혔다면 원해상도 재확인(세그먼트 '11' 누락 방지)
    if best_so_far >= 4.2 and best_val_so_far >= 1000:
        return all_cands, primary_lines

    if 0 < best_val_so_far < 1000 and max(img.shape[:2]) > 1400:
        im_hi, shi = _resize_max(img, 2000)
        chi, _ = _extract_from_rows(group_lines(_run_kr(im_hi, sx=shi, sy=shi)), is_v6=False)
        all_cands.extend(chi)
        compact_x = cv2.resize(im_1280, None, fx=0.72, fy=1.0, interpolation=cv2.INTER_AREA)
        ccx, _ = _extract_from_rows(group_lines(_run_v6(compact_x, sx=s1 * 0.72, sy=s1)), is_v6=True)
        all_cands.extend(ccx)

    return all_cands, primary_lines


def _eval_stretched(img: np.ndarray) -> list[Candidate]:
    """가로 비율이 찌그러진 이미지 복원용 1.95배 확장 뷰 (회전 복원 이후 최후 수단으로만 실행)."""
    im_900, s900 = _resize_max(img, 900)
    stretched = cv2.resize(im_900, None, fx=1.95, fy=1.0, interpolation=cv2.INTER_CUBIC)
    cs_v6, _ = _extract_from_rows(group_lines(_run_v6(stretched, sx=s900 * 1.95, sy=s900)), is_v6=True)
    cs_kr, _ = _extract_from_rows(group_lines(_run_kr(stretched, sx=s900 * 1.95, sy=s900)), is_v6=False)
    return cs_v6 + cs_kr


def _eval_quadrant_sharp(img: np.ndarray) -> list[Candidate]:
    """하단·우하단·중앙 언샤프닝 — 정방향/회전 모두 실패했을 때 초소형·블러 숫자 복원."""
    out: list[Candidate] = []
    h, w = img.shape[:2]
    for rx0, ry0, rx1, ry1 in (
        (int(w * 0.44), int(h * 0.50), int(w * 0.88), int(h * 0.88)),
        (int(w * 0.08), int(h * 0.50), int(w * 0.56), int(h * 0.88)),
        (int(w * 0.22), int(h * 0.28), int(w * 0.78), int(h * 0.82)),
    ):
        crop = img[ry0:ry1, rx0:rx1]
        if crop.shape[0] < 24 or crop.shape[1] < 24:
            continue
        crop_r, sc = _resize_max(crop, 1700) if max(crop.shape[:2]) > 1700 else (crop, 1.0)
        sharp = cv2.addWeighted(crop_r, 2.5, cv2.GaussianBlur(crop_r, (0, 0), 5), -1.5, 0)
        ck, _ = _extract_from_rows(group_lines(_run_kr(sharp, dx=rx0, dy=ry0, sx=sc, sy=sc)), is_v6=False)
        out.extend(ck)
    return out


def read_odo(data: bytes) -> dict:
    """계기판 바이트 데이터에서 누적 주행거리(ODO)를 추출한다."""
    arr = np.frombuffer(data, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("이미지를 읽을 수 없습니다")

    cands, lines = _eval_upright(img, thorough=True)
    res = _finalize(cands, lines)
    best_score = res["candidates"][0]["score"] if res["candidates"] else 0.0
    if res["odo"] is not None and best_score >= 4.2 and res["confidence"] >= 0.65:
        return res

    # Stage 4: EXIF 회전 태그가 유실된 90° / 270° / 180° 물리 회전 사진 복원
    best_res = res
    best_rot_score = best_score
    for rot_code in (cv2.ROTATE_90_CLOCKWISE, cv2.ROTATE_90_COUNTERCLOCKWISE, cv2.ROTATE_180):
        rot_img = cv2.rotate(img, rot_code)
        rcands, rlines = _eval_upright(rot_img, thorough=False)
        rres = _finalize(rcands, rlines)
        rscore = rres["candidates"][0]["score"] if rres["candidates"] else 0.0
        if rres["odo"] is not None and rscore > best_rot_score + 0.5:
            best_res = rres
            best_rot_score = rscore

    if best_res["odo"] is not None and best_rot_score >= 4.2 and best_res["confidence"] >= 0.65:
        return best_res

    # Stage 5: 정방향 및 회전에서도 못 찾은 경우 언샤프닝 + 가로 비율 압축 복원 시도
    extra = _eval_quadrant_sharp(img) + _eval_stretched(img)
    if extra:
        sres = _finalize(cands + extra, lines)
        sscore = sres["candidates"][0]["score"] if sres["candidates"] else 0.0
        if sres["odo"] is not None and sscore > best_rot_score:
            return sres

    return best_res

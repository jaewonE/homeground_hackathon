"""OCR 박스 → 영수증 필드. 규칙 기반이라 설명 가능하고 빠르다.
(AI가 읽은 값은 틀릴 수 있으므로 검증은 웹/validators에서 한 번 더 한다.)"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .ocr import Box

_DIGIT_FIX = str.maketrans({"O": "0", "o": "0", "D": "0", "l": "1", "I": "1", "|": "1", "S": "5", "B": "8", "Z": "2"})
_NUM = re.compile(r"\d{1,3}(?:,\d{3})+|\d+")


def _compact(s: str) -> str:
    return re.sub(r"\s+", "", s)


def _digits_fix(s: str) -> str:
    return s.translate(_DIGIT_FIX)


@dataclass
class Line:
    text: str
    compact: str
    score: float


@dataclass
class Parsed:
    fields: dict = field(default_factory=dict)
    address: str | None = None
    confidence: dict = field(default_factory=dict)
    missing: list = field(default_factory=list)
    derived: list = field(default_factory=list)


def _lines(rows: list[list[Box]]) -> list[Line]:
    out = []
    for row in rows:
        t = " ".join(b.text for b in row)
        out.append(Line(t, _compact(t), min(b.score for b in row)))
    return out


def _amount_after(lines: list[Line], i: int, label_len_hint: str) -> tuple[int | None, float]:
    """라벨이 있는 줄의 숫자. 숫자가 없으면 바로 다음 줄을 본다."""
    c = lines[i].compact
    pos = c.find(label_len_hint)
    tail = c[pos + len(label_len_hint):] if pos >= 0 else c
    nums = _NUM.findall(tail)
    if nums:
        return int(nums[-1].replace(",", "")), lines[i].score
    if i + 1 < len(lines):
        nums = _NUM.findall(lines[i + 1].compact)
        if nums and not re.search(r"[가-힣]{2,}", lines[i + 1].compact):
            return int(nums[-1].replace(",", "")), min(lines[i].score, lines[i + 1].score)
    return None, 0.0


def _find_amount(lines: list[Line], labels: list[str], exclude: list[str] | None = None, pick: str = "last"):
    for lab in labels:
        hits = [i for i, l in enumerate(lines) if lab in l.compact and not any(e in l.compact for e in (exclude or []))]
        if not hits:
            continue
        i = hits[-1] if pick == "last" else hits[0]
        v, sc = _amount_after(lines, i, lab)
        if v is not None:
            return v, sc
    return None, 0.0


def _date(lines: list[Line]):
    pats = [
        re.compile(r"(\d{4})[-/.](\d{2})[-/.](\d{2})\D{0,3}(\d{2}):(\d{2})"),
        re.compile(r"(\d{4})년(\d{1,2})월(\d{1,2})일\D{0,3}(\d{2}):(\d{2})"),
        re.compile(r"(\d{2})[-/.](\d{2})[-/.](\d{2})\D{0,3}(\d{2}):(\d{2})"),
    ]
    for l in lines:
        for k, p in enumerate(pats):
            m = p.search(l.compact)
            if m:
                y, mo, d, h, mi = m.groups()
                if k == 2:
                    y = "20" + y
                return f"{y}-{int(mo):02d}-{int(d):02d} {h}:{mi}", l.score
    for l in lines:  # 시간 없이 날짜만
        m = re.search(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", l.compact)
        if m:
            y, mo, d = m.groups()
            return f"{y}-{int(mo):02d}-{int(d):02d} 00:00", l.score
    return None, 0.0


def _bizno(lines: list[Line]):
    pat = re.compile(r"(\d{3})\D?(\d{2})\D?(\d{5})")
    order = [l for l in lines if "사업자" in l.compact] + [l for l in lines if "사업자" not in l.compact]
    for l in order:
        seg = l.compact
        if "사업자" in seg:
            seg = re.split(r"사업자(?:등록)?번호?[:：]?", seg, maxsplit=1)[-1]
        seg = _digits_fix(seg)
        m = pat.search(seg)
        if m:
            return f"{m.group(1)}-{m.group(2)}-{m.group(3)}", l.score
    return None, 0.0


def _approval(lines: list[Line]):
    strict = re.compile(r"승인(?:번호|No\.?|NO\.?)?[:：]?(\d{6,12})")
    lenient = re.compile(r"승인(?:번호|No\.?|NO\.?)?[:：]?([0-9OolIS]{6,12})")
    for pat in (strict, lenient):
        for l in lines:
            m = pat.search(l.compact)
            if m:
                return _digits_fix(m.group(1)), l.score
    return None, 0.0


def _vendor(lines: list[Line]):
    cut = next((i for i, l in enumerate(lines) if re.search(r"사업자|주소|전화|TEL", l.compact)), len(lines))
    head = [l for l in lines[:cut] if re.search(r"[가-힣A-Za-z]{2,}", l.compact) and not re.search(r"영수증|매출전표|신용카드", l.compact)]
    if not head:
        return None, 0.0
    # 보통 맨 위 줄이 상호. 윗줄 두 줄이 모두 상호면(지점명 분리) 이어 붙인다.
    return head[0].text.strip(), head[0].score


def _address(lines: list[Line]):
    for l in lines:
        m = re.search(r"주\s*소\s*[:：]?\s*(.+)", l.text)
        if m:
            return m.group(1).strip(), l.score
    pat = re.compile(r"(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\S*\s+\S+[시군구]")
    for l in lines:
        if pat.search(l.text):
            return l.text.strip(), l.score
    return None, 0.0


def parse(rows: list[list[Box]]) -> Parsed:
    lines = _lines(rows)
    p = Parsed()
    conf: dict[str, float] = {}

    vendor, conf["vendor"] = _vendor(lines)
    biz, conf["bizNo"] = _bizno(lines)
    date, conf["date"] = _date(lines)
    appr, conf["approvalNo"] = _approval(lines)
    total, conf["total"] = _find_amount(lines, ["총결제금액", "결제금액", "받을금액", "청구금액", "승인금액", "합계", "총액"])
    supply, conf["taxableSupply"] = _find_amount(lines, ["과세물품가액", "과세금액", "공급가액", "공급가", "과세매출"], exclude=["면세", "비과세"])
    exempt, conf["exemptAmount"] = _find_amount(lines, ["면세물품가액", "면세금액", "면세매출", "면세"])
    vat, conf["vat"] = _find_amount(lines, ["부가세", "부가가치세", "세액", "VAT"], exclude=["제외"])
    p.address, _ = _address(lines)

    values = dict(vendor=vendor, bizNo=biz, date=date, approvalNo=appr, total=total, taxableSupply=supply, exemptAmount=exempt, vat=vat)

    # 읽지 못한 금액은 서로의 관계로 복원 (복원 사실은 derived에 남긴다)
    if exempt is None:
        values["exemptAmount"] = 0
        p.derived.append("exemptAmount")
    ex = values["exemptAmount"] or 0
    if total is not None and vat is not None and supply is None:
        values["taxableSupply"] = total - vat - ex
        p.derived.append("taxableSupply")
    elif total is not None and supply is not None and vat is None:
        values["vat"] = total - supply - ex
        p.derived.append("vat")
    elif total is None and supply is not None and vat is not None:
        values["total"] = supply + vat + ex
        p.derived.append("total")
    elif vat is None and supply is not None:
        values["vat"] = round(supply * 0.1)
        p.derived.append("vat")

    for k, v in values.items():
        if v is None:
            p.missing.append(k)
            values[k] = 0 if k in ("total", "taxableSupply", "exemptAmount", "vat") else ""
    p.fields = values
    p.confidence = {k: round(v, 3) for k, v in conf.items()}
    return p

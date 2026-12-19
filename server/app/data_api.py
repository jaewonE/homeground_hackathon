"""운행일지 데이터 API (차량·운행·예약·정비·설정).

웹과 Flutter 앱이 같은 데이터를 쓰도록 SQLite 한 파일에 저장한다.
각 항목은 웹의 TypeScript 타입(web/src/lib/types.ts)과 같은 JSON 모양으로 보관한다.
사진은 요청에 data URL로 들어오면 파일로 저장하고 /api/photos/<이름> 주소로 바꿔 돌려준다.

저장 위치: 환경 변수 BUS_DATA_DIR (기본 server/data). AWS에서는 이 폴더를 디스크(EBS 등)에 둔다.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import random
import re
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from fastapi import APIRouter, Body, HTTPException

DATA_DIR = Path(os.environ.get("BUS_DATA_DIR") or Path(__file__).resolve().parent.parent / "data")
PHOTO_DIR = DATA_DIR / "photos"
DB_PATH = DATA_DIR / "bus.sqlite3"
PHOTO_DIR.mkdir(parents=True, exist_ok=True)

KST = timezone(timedelta(hours=9))
MAX_PHOTO_BYTES = 15 * 1024 * 1024

router = APIRouter(prefix="/api")


# ───────── 저장소 ─────────
def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15, isolation_level=None)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS docs ("
        " seq INTEGER PRIMARY KEY AUTOINCREMENT,"
        " kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,"
        " UNIQUE(kind, id))"
    )
    return conn


@contextmanager
def tx() -> Iterator[sqlite3.Connection]:
    """쓰기 작업 묶음. 겹치는 요청이 있어도 한 번에 하나씩 실행된다(예약 중복 방지)."""
    conn = _connect()
    try:
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def _list(conn: sqlite3.Connection, kind: str) -> list[dict]:
    rows = conn.execute("SELECT body FROM docs WHERE kind=? ORDER BY seq", (kind,)).fetchall()
    return [json.loads(r[0]) for r in rows]


def _get(conn: sqlite3.Connection, kind: str, id_: str) -> dict | None:
    r = conn.execute("SELECT body FROM docs WHERE kind=? AND id=?", (kind, id_)).fetchone()
    return json.loads(r[0]) if r else None


def _put(conn: sqlite3.Connection, kind: str, doc: dict) -> None:
    conn.execute(
        "INSERT INTO docs(kind,id,body) VALUES(?,?,?)"
        " ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body",
        (kind, doc["id"], json.dumps(doc, ensure_ascii=False)),
    )


def _delete(conn: sqlite3.Connection, kind: str, id_: str) -> None:
    conn.execute("DELETE FROM docs WHERE kind=? AND id=?", (kind, id_))


def _read(kind: str) -> list[dict]:
    conn = _connect()
    try:
        return _list(conn, kind)
    finally:
        conn.close()


# ───────── 공통 ─────────
def now_kst() -> str:
    return datetime.now(KST).strftime("%Y-%m-%dT%H:%M")


def new_id(prefix: str) -> str:
    n, out = int(time.time() * 1000), ""
    while n:
        n, r = divmod(n, 36)
        out = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + out
    return f"{prefix}{out}{''.join(random.choices('0123456789abcdefghijklmnopqrstuvwxyz', k=3))}"


def bad(msg: str, code: int = 400) -> HTTPException:
    return HTTPException(status_code=code, detail=msg)


_DATA_URL = re.compile(r"^data:image/(png|jpe?g|webp|heic|heif|gif);base64,(.+)$", re.S)


def externalize_photos(obj: Any) -> Any:
    """JSON 안의 data URL 사진을 파일로 저장하고 주소로 바꾼다."""
    if isinstance(obj, dict):
        return {k: externalize_photos(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [externalize_photos(v) for v in obj]
    if isinstance(obj, str) and obj.startswith("data:image/"):
        m = _DATA_URL.match(obj)
        if not m:
            raise bad("지원하지 않는 사진 형식입니다")
        try:
            raw = base64.b64decode(m.group(2), validate=False)
        except Exception:
            raise bad("사진 데이터를 읽지 못했습니다")
        if len(raw) > MAX_PHOTO_BYTES:
            raise bad("사진이 너무 큽니다 (15MB 이하)", 413)
        ext = "jpg" if m.group(1).startswith("jp") else m.group(1)
        name = f"{hashlib.sha256(raw).hexdigest()[:24]}.{ext}"
        path = PHOTO_DIR / name
        if not path.exists():
            path.write_bytes(raw)
        return f"/api/photos/{name}"
    return obj


def need(body: dict, *keys: str) -> None:
    for k in keys:
        if k not in body:
            raise bad(f"{k} 값이 없습니다")


# ───────── 시작·초기화 ─────────
@router.get("/meta")
def meta() -> dict:
    conn = _connect()
    try:
        n = conn.execute("SELECT COUNT(*) FROM docs").fetchone()[0]
    finally:
        conn.close()
    return {"seeded": n > 0}


@router.post("/seed")
def seed(store: dict = Body(...)) -> dict:
    """저장소가 비어 있을 때만 시연용 초기 데이터를 넣는다."""
    with tx() as c:
        if c.execute("SELECT COUNT(*) FROM docs").fetchone()[0] > 0:
            return {"seeded": False}
        for kind, key in [
            ("vehicle", "vehicles"),
            ("trip", "trips"),
            ("reservation", "reservations"),
            ("maintPlan", "maintPlans"),
            ("maintLog", "maintLogs"),
        ]:
            for d in store.get(key, []):
                _put(c, kind, externalize_photos(d))
        _put(c, "settings", {"id": "main", **(store.get("settings") or {"unitPrice": 190})})
    return {"seeded": True}


@router.post("/reset")
def reset() -> dict:
    """시연 데이터 초기화(모든 기록 삭제). 웹이 곧바로 초기 데이터를 다시 넣는다."""
    with tx() as c:
        c.execute("DELETE FROM docs")
    return {"ok": True}


# ───────── 차량 ─────────
@router.get("/vehicles")
def vehicles() -> list[dict]:
    return _read("vehicle")


@router.post("/vehicles")
def add_vehicle(body: dict = Body(...)) -> dict:
    plate, model = str(body.get("plate", "")).strip(), str(body.get("model", "")).strip()
    if not plate or not model:
        raise bad("차량 번호와 차종을 입력하세요")
    if body.get("kind") not in ("corporate", "personal"):
        raise bad("차량 구분이 올바르지 않습니다")
    with tx() as c:
        if any(v["plate"] == plate for v in _list(c, "vehicle")):
            raise bad("이미 등록된 차량 번호입니다", 409)
        v = {**{k: body[k] for k in ("kind", "owner") if k in body}, "plate": plate, "model": model, "id": new_id("V")}
        _put(c, "vehicle", v)
        return v


@router.patch("/vehicles/{vid}")
def update_vehicle(vid: str, patch: dict = Body(...)) -> dict:
    with tx() as c:
        v = _get(c, "vehicle", vid)
        if not v:
            raise bad("차량을 찾을 수 없습니다", 404)
        if "plate" in patch:
            plate = str(patch["plate"]).strip()
            if any(o["id"] != vid and o["plate"] == plate for o in _list(c, "vehicle")):
                raise bad("이미 등록된 차량 번호입니다", 409)
            patch = {**patch, "plate": plate}
        v = {**v, **patch, "id": vid}
        _put(c, "vehicle", v)
        return v


@router.delete("/vehicles/{vid}")
def remove_vehicle(vid: str) -> dict:
    with tx() as c:
        if any(t["vehicleId"] == vid for t in _list(c, "trip")):
            raise bad("운행 기록이 있는 차량은 삭제할 수 없습니다", 409)
        if any(r["vehicleId"] == vid and r["status"] == "active" for r in _list(c, "reservation")):
            raise bad("예약이 남아 있는 차량은 삭제할 수 없습니다", 409)
        _delete(c, "vehicle", vid)
        for kind in ("maintPlan", "maintLog"):
            for d in _list(c, kind):
                if d["vehicleId"] == vid:
                    _delete(c, kind, d["id"])
    return {"ok": True}


# ───────── 운행 기록 ─────────
@router.get("/trips")
def trips() -> list[dict]:
    return sorted(_read("trip"), key=lambda t: t["startAt"], reverse=True)


@router.get("/trips/{tid}")
def trip(tid: str) -> dict:
    conn = _connect()
    try:
        t = _get(conn, "trip", tid)
    finally:
        conn.close()
    if not t:
        raise bad("운행 기록을 찾을 수 없습니다", 404)
    return t


@router.post("/trips")
def add_trip(body: dict = Body(...)) -> dict:
    need(body, "vehicleId", "employee", "startAt", "start", "end")
    t = externalize_photos({**body, "id": new_id("T"), "createdAt": now_kst()})
    with tx() as c:
        _put(c, "trip", t)
    return t


@router.patch("/trips/{tid}")
def update_trip(tid: str, patch: dict = Body(...)) -> dict:
    patch = externalize_photos(patch)
    with tx() as c:
        t = _get(c, "trip", tid)
        if not t:
            raise bad("운행 기록을 찾을 수 없습니다", 404)
        t = {**t, **patch, "id": tid}
        _put(c, "trip", t)
        return t


@router.post("/trips/{tid}/confirmation")
def confirm_trip(tid: str, body: dict = Body(...)) -> dict:
    by = str(body.get("by", "")).strip()
    if not by:
        raise bad("확인자를 입력하세요")
    with tx() as c:
        t = _get(c, "trip", tid)
        if not t:
            raise bad("운행 기록을 찾을 수 없습니다", 404)
        t["confirmation"] = {"by": by, "at": now_kst()}
        _put(c, "trip", t)
        return t


@router.delete("/trips/{tid}/confirmation")
def unconfirm_trip(tid: str) -> dict:
    with tx() as c:
        t = _get(c, "trip", tid)
        if not t:
            raise bad("운행 기록을 찾을 수 없습니다", 404)
        t.pop("confirmation", None)
        _put(c, "trip", t)
        return t


@router.delete("/trips/{tid}")
def remove_trip(tid: str) -> dict:
    with tx() as c:
        _delete(c, "trip", tid)
    return {"ok": True}


# ───────── 예약 ─────────
def _check_reservation(c: sqlite3.Connection, r: dict, ignore_id: str | None = None) -> None:
    v = _get(c, "vehicle", r.get("vehicleId", ""))
    if not v or v.get("kind") != "corporate":
        raise bad("예약할 법인차량을 선택하세요")
    s, e = r.get("startAt"), r.get("endAt")
    if not s or not e:
        raise bad("예약 시작·종료 시각을 입력하세요")
    if e <= s:
        raise bad("종료 시각은 시작 시각보다 늦어야 합니다")
    for o in _list(c, "reservation"):
        if (
            o["status"] == "active"
            and o["id"] != ignore_id
            and o["vehicleId"] == r["vehicleId"]
            and o["startAt"] < e
            and s < o["endAt"]
        ):
            raise bad(
                f"이미 예약된 시간입니다 ({o['employee']} · {o['startAt'].replace('T', ' ')} ~ {o['endAt'].replace('T', ' ')})",
                409,
            )


@router.get("/reservations")
def reservations() -> list[dict]:
    return sorted(_read("reservation"), key=lambda r: r["startAt"])


@router.post("/reservations")
def reserve(body: dict = Body(...)) -> dict:
    need(body, "vehicleId", "employee", "startAt", "endAt")
    with tx() as c:
        _check_reservation(c, body)
        r = {**body, "id": new_id("R"), "status": "active", "createdAt": now_kst()}
        _put(c, "reservation", r)
        return r


@router.patch("/reservations/{rid}")
def change_reservation(rid: str, patch: dict = Body(...)) -> dict:
    with tx() as c:
        r = _get(c, "reservation", rid)
        if not r:
            raise bad("예약을 찾을 수 없습니다", 404)
        merged = {**r, **{k: patch[k] for k in ("vehicleId", "startAt", "endAt", "purpose") if k in patch}}
        _check_reservation(c, merged, rid)
        _put(c, "reservation", merged)
        return merged


@router.post("/reservations/{rid}/cancel")
def cancel_reservation(rid: str) -> dict:
    with tx() as c:
        r = _get(c, "reservation", rid)
        if not r:
            raise bad("예약을 찾을 수 없습니다", 404)
        r["status"] = "cancelled"
        _put(c, "reservation", r)
        return r


# ───────── 정비 ─────────
@router.get("/maint/plans")
def maint_plans() -> list[dict]:
    return _read("maintPlan")


@router.get("/maint/logs")
def maint_logs() -> list[dict]:
    return _read("maintLog")


@router.post("/maint/plans")
def add_plan(body: dict = Body(...)) -> dict:
    item = str(body.get("item", "")).strip()
    try:
        interval = float(body.get("intervalKm", 0))
    except (TypeError, ValueError):
        interval = 0
    if not item or not interval > 0:
        raise bad("항목과 교체 주기를 입력하세요")
    vid = body.get("vehicleId", "")
    with tx() as c:
        if any(p["vehicleId"] == vid and p["item"] == item for p in _list(c, "maintPlan")):
            raise bad("이미 있는 항목입니다", 409)
        p = {"id": new_id("MP"), "vehicleId": vid, "item": item, "intervalKm": interval}
        _put(c, "maintPlan", p)
        return p


@router.patch("/maint/plans/{pid}")
def set_interval(pid: str, body: dict = Body(...)) -> dict:
    try:
        interval = float(body.get("intervalKm", 0))
    except (TypeError, ValueError):
        interval = 0
    if not interval > 0:
        raise bad("교체 주기는 0보다 커야 합니다")
    with tx() as c:
        p = _get(c, "maintPlan", pid)
        if not p:
            raise bad("정비 항목을 찾을 수 없습니다", 404)
        p["intervalKm"] = interval
        _put(c, "maintPlan", p)
        return p


def _odo_at(c: sqlite3.Connection, vehicle_id: str, date: str) -> int:
    m = 0
    for t in _list(c, "trip"):
        if t["vehicleId"] != vehicle_id or t["startAt"][:10] > date:
            continue
        for v in (t["start"].get("finalValue"), t["end"].get("finalValue")):
            if v is not None and v > m:
                m = v
    return m


@router.post("/maint/logs")
def replace_item(body: dict = Body(...)) -> dict:
    """교체 기록. 날짜 시점의 누적거리를 기준으로 초기화한다(odoOverride가 있으면 그 값)."""
    date = str(body.get("date", "")).strip()
    if not date:
        raise bad("교체 날짜를 입력하세요")
    need(body, "vehicleId", "item")
    with tx() as c:
        odo = body.get("odoOverride")
        if odo is None:
            odo = _odo_at(c, body["vehicleId"], date)
        log = {
            "id": new_id("ML"),
            "vehicleId": body["vehicleId"],
            "item": body["item"],
            "date": date,
            "odo": odo,
            "note": body.get("note", ""),
        }
        _put(c, "maintLog", log)
        return log


# ───────── 설정 ─────────
@router.get("/settings")
def settings() -> dict:
    conn = _connect()
    try:
        s = _get(conn, "settings", "main") or {"id": "main", "unitPrice": 190}
    finally:
        conn.close()
    return {k: v for k, v in s.items() if k != "id"}


@router.put("/settings")
def set_settings(body: dict = Body(...)) -> dict:
    try:
        price = float(body.get("unitPrice", -1))
    except (TypeError, ValueError):
        price = -1
    if not price >= 0:
        raise bad("단가를 확인하세요")
    with tx() as c:
        s = _get(c, "settings", "main") or {"id": "main"}
        s = {**s, "unitPrice": int(price) if price == int(price) else price}
        _put(c, "settings", s)
    return {k: v for k, v in s.items() if k != "id"}

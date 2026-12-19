import time

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .data_api import PHOTO_DIR, router as data_router
from .kakao_routes import router as routes_router
from .ocr import group_lines, read_boxes, engine
from .parser import parse

app = FastAPI(title="Receipt OCR (local)")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(routes_router)
app.include_router(data_router)
app.mount("/api/photos", StaticFiles(directory=PHOTO_DIR), name="photos")

MAX_BYTES = 15 * 1024 * 1024


@app.on_event("startup")
def warm() -> None:
    from .odo import odo_engine

    engine()  # 첫 요청이 모델 로딩 때문에 느려지지 않도록 미리 로드
    odo_engine()


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.post("/api/odo")
async def odo(file: UploadFile = File(...)) -> dict:
    """계기판 사진 → 누적 주행거리(ODO)."""
    from .odo import read_odo

    data = await file.read()
    if not data:
        raise HTTPException(400, "빈 파일입니다")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "파일이 너무 큽니다 (15MB 이하)")
    t0 = time.perf_counter()
    try:
        res = read_odo(data)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    res["elapsedMs"] = round((time.perf_counter() - t0) * 1000)
    return res


@app.post("/api/ocr")
async def ocr(file: UploadFile = File(...)) -> dict:
    data = await file.read()
    if not data:
        raise HTTPException(400, "빈 파일입니다")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "파일이 너무 큽니다 (15MB 이하)")
    t0 = time.perf_counter()
    try:
        rows = group_lines(read_boxes(data))
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    p = parse(rows)
    return {
        "fields": p.fields,
        "address": p.address,
        "confidence": p.confidence,
        "missing": p.missing,
        "derived": p.derived,
        "lines": [" ".join(b.text for b in r) for r in rows],
        "elapsedMs": round((time.perf_counter() - t0) * 1000),
    }

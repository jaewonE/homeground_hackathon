"""카카오 주소 검색(로컬 API) + 카카오모빌리티 자동차 길찾기로 예상 거리·시간·통행료를 구한다.

REST API 키는 서버의 환경변수 KAKAO_REST_API_KEY(.env)로만 읽는다. 프론트엔드로 나가지 않는다.
이 거리는 예상 경로 거리다. 운행일지의 공식 거리는 계기판 '도착 ODO − 출발 ODO'이다.
"""

import os
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

router = APIRouter(prefix="/api/routes", tags=["routes"])

LOCAL_URL = "https://dapi.kakao.com/v2/local/search"
NAVI_URL = "https://apis-navi.kakaomobility.com/v1/directions"
TIMEOUT = httpx.Timeout(8.0)


class EstimateIn(BaseModel):
    originAddress: str = Field(min_length=1, max_length=200)
    destinationAddress: str = Field(min_length=1, max_length=200)


def _key() -> str:
    key = os.getenv("KAKAO_REST_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "카카오 REST API 키가 설정되지 않았습니다 (server/.env 의 KAKAO_REST_API_KEY)")
    return key


async def _get(client: httpx.AsyncClient, url: str, key: str, params: dict) -> dict:
    try:
        r = await client.get(url, params=params, headers={"Authorization": f"KakaoAK {key}"})
    except httpx.TimeoutException as e:
        raise HTTPException(504, "카카오 서버 응답이 늦습니다. 잠시 뒤 다시 시도하세요") from e
    except httpx.HTTPError as e:
        raise HTTPException(502, "카카오 서버에 연결할 수 없습니다") from e
    if r.status_code in (401, 403):
        raise HTTPException(502, "카카오 API 사용 권한이 없습니다 (키, 앱의 카카오맵·카카오모빌리티 사용 설정 확인)")
    if r.status_code == 429:
        raise HTTPException(502, "카카오 API 호출 한도를 넘었습니다")
    if r.status_code >= 400:
        raise HTTPException(502, f"카카오 API 오류 ({r.status_code})")
    return r.json()


async def geocode(client: httpx.AsyncClient, key: str, text: str) -> dict:
    """주소로 찾고, 없으면 장소명(예: 회사 이름)으로 한 번 더 찾는다."""
    q = text.strip()
    data = await _get(client, f"{LOCAL_URL}/address.json", key, {"query": q, "size": 1})
    docs = data.get("documents") or []
    if docs:
        d = docs[0]
        return {"address": d.get("address_name") or q, "x": d["x"], "y": d["y"]}
    data = await _get(client, f"{LOCAL_URL}/keyword.json", key, {"query": q, "size": 1})
    docs = data.get("documents") or []
    if docs:
        d = docs[0]
        name = d.get("place_name") or q
        addr = d.get("road_address_name") or d.get("address_name") or ""
        return {"address": f"{name} ({addr})" if addr else name, "x": d["x"], "y": d["y"]}
    raise HTTPException(422, f"주소를 찾지 못했습니다: {q}")


@router.post("/estimate")
async def estimate(body: EstimateIn) -> dict:
    key = _key()
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        origin = await geocode(client, key, body.originAddress)
        dest = await geocode(client, key, body.destinationAddress)
        data = await _get(
            client,
            NAVI_URL,
            key,
            {
                "origin": f"{origin['x']},{origin['y']}",
                "destination": f"{dest['x']},{dest['y']}",
                "priority": "RECOMMEND",
                "summary": "true",
            },
        )
    routes = data.get("routes") or []
    if not routes:
        raise HTTPException(502, "경로 결과가 비어 있습니다")
    route = routes[0]
    if route.get("result_code") != 0:
        raise HTTPException(422, f"경로를 찾지 못했습니다: {route.get('result_msg') or '알 수 없는 사유'}")
    s = route.get("summary") or {}
    return {
        "distanceMeters": int(s.get("distance", 0)),
        "durationSeconds": int(s.get("duration", 0)),
        "toll": int((s.get("fare") or {}).get("toll", 0)),
        "origin": origin,
        "destination": dest,
    }

# API

## 1. 지금 있는 API (OCR 서버)

기본 주소 `http://localhost:8000`. CORS 전체 허용. 파일은 `multipart/form-data`의 `file` 필드, 15MB 이하.

### `GET /api/health`
`{ "ok": true }`

### `POST /api/odo`
계기판 사진에서 누적 주행거리(ODO)를 읽습니다.

응답 예

```json
{
  "odo": 30357,
  "raw": "30357km",
  "confidence": 0.935,
  "candidates": [{ "value": 30357, "text": "30357km", "score": 0.93, "reasons": ["..."] }],
  "lines": ["30357km", "..."],
  "reason": null,
  "elapsedMs": 1204
}
```

- `odo`: 인식 실패면 `null` — **0으로 취급하지 마세요.** 재촬영 또는 수동 입력을 안내합니다.
- `confidence`: 0~1. 낮으면(0.7 미만) 사진과 대조가 필요합니다.
- `reason`: 실패하거나 신뢰도가 0.6 미만일 때의 사유(정상이면 `null`). `raw`·`lines`·`candidates`는 디버깅용입니다.
- 오류: 400(빈 파일·이미지 아님), 413(15MB 초과)

### `POST /api/routes/estimate`
출발지·도착지 문자열로 자동차 **예상** 거리·시간·통행료를 구합니다. 서버가 카카오 주소 검색(주소 → 안 되면 장소명) + 카카오모빌리티 길찾기를 호출하고, REST API 키는 서버 `.env`에만 있습니다.

요청 `{ "originAddress": "...", "destinationAddress": "..." }` (각 1~200자)

응답

```json
{
  "distanceMeters": 28000,
  "durationSeconds": 3200,
  "toll": 1900,
  "origin": { "address": "...", "x": "127.1", "y": "37.4" },
  "destination": { "address": "...", "x": "127.0", "y": "37.5" }
}
```

- 오류(`{"detail": "사용자에게 보여 줄 문구"}`): 422 주소를 못 찾음·경로를 못 찾음, 503 키 미설정, 502 카카오 권한·한도·서버 오류, 504 카카오 응답 지연
- 이 거리는 예상 경로입니다. 공식 거리는 계기판 `도착 ODO − 출발 ODO`이고, 예상 거리는 입력 보조와 이상 거리 검증용입니다.

### `POST /api/ocr`
세션 1(영수증) 때 만든 엔드포인트입니다. 이번 과제에서는 쓰지 않습니다.

## 2. 데이터 API (Flutter·웹 공용) — 구현됨

구현: `server/app/data_api.py`. 저장은 SQLite 한 파일(`BUS_DATA_DIR`, 기본 `server/data/`)이고, 항목은 `web/src/lib/types.ts`와 같은 JSON 모양입니다.
웹은 `web/src/lib/api.ts`가 이 API를 부릅니다. 날짜·시각은 `YYYY-MM-DDTHH:mm`(한국 시간).
오류는 `{ "detail": "한국어 메시지" }` 와 400/404/409 상태로 돌아옵니다(Flutter는 `detail`을 그대로 보여 주면 됩니다).

**사진:** 운행 등록·수정 본문에 `data:image/...;base64,...` 문자열로 보내면 서버가 파일로 저장하고 `/api/photos/<이름>` 주소로 바꿔 돌려줍니다.
따로 업로드 API를 거치지 않아도 되고, 이미 주소인 값은 그대로 둡니다(최대 15MB).

| 기능 | 메서드·경로 | 비고 |
| --- | --- | --- |
| 초기 데이터 | `GET /api/meta` → `{seeded}`, `POST /api/seed`, `POST /api/reset` | 비어 있을 때만 seed 가 들어감. 웹이 첫 접속 때 자동 호출 |
| 차량 | `GET·POST /api/vehicles`, `PATCH·DELETE /api/vehicles/{id}` | 번호 중복 409, 운행 기록·예약이 남은 차량 삭제 409 |
| 운행 목록·단건 | `GET /api/trips`, `GET /api/trips/{id}` | 시작 시각 내림차순 |
| 운행 시작 | `POST /api/trips` | `endAt: null`, 출발 계기판(OdoReading) 포함 |
| 운행 종료·수정 | `PATCH /api/trips/{id}` | 도착 계기판, 주유(fuel), 통행료 등(extra), 목적지 |
| 관리자 확인 | `POST·DELETE /api/trips/{id}/confirmation` | `{ by }` |
| 운행 삭제 | `DELETE /api/trips/{id}` | |
| 사진 보기 | `GET /api/photos/{이름}` | |
| 예약 | `GET·POST /api/reservations`, `PATCH /api/reservations/{id}`, `POST /api/reservations/{id}/cancel` | 같은 차량·겹치는 시간이면 409(서버가 판정) |
| 정비 | `GET /api/maint/plans`, `GET /api/maint/logs`, `POST /api/maint/plans`, `PATCH /api/maint/plans/{id}`, `POST /api/maint/logs` | 교체 기록은 날짜 시점 누적거리를 서버가 계산(`odoOverride` 로 지정 가능) |
| 설정 | `GET·PUT /api/settings` | `unitPrice`(원/km, 기본 190) |

아직 서버로 옮기지 않은 것: 거리 역전·중복 사진·시간 오류 같은 **검증 판정**(웹 `lib/validators.ts`에 있음), **엑셀 생성**(웹 브라우저에서 만듦), 사원 목록(웹 `data/master.ts`).
Flutter 앱이 이 셋을 쓰려면 서버로 옮기거나 같은 규칙을 앱에 구현해야 합니다.

### 모바일(Flutter) 화면 흐름 — `/m` 시안 기준

1. 로그인(사원 선택) → 하단 탭: 운행 / 예약 / 내 기록
2. **운행 시작**: 법인·개인 선택 → 차량 선택(다른 사람이 운행 중이면 비활성, 개인차량은 즉시 등록) → 출발 계기판 촬영 → `/api/odo` → 값 확인·수정 → 출발지·목적지·구분·프로젝트 → 시작
3. **도착 기록**(운행 중인 기록이 있으면 운행 탭이 이 화면): 도착 계기판 촬영 → 거리 미리보기 → 목적지 → 주유·통행료·주차비(선택) → 종료
4. 검증 규칙은 `web/src/lib/validators.ts` 참고. 도착 < 출발이면 종료를 막고, 직전 도착과 출발이 다르면 경고만 표시합니다.
5. 사진은 EXIF 촬영 시각을 함께 보내면 개인차량 증빙(촬영 시각 vs 업로드 시각)에 쓰입니다.

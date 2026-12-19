# 법인차량 운행일지 자동화 (AX 해커톤 세션 2)

계기판 사진 한 장으로 누적 주행거리(ODO)를 읽어 운행일지를 만들고, 이상 기록을 자동으로 걸러 내는 웹 서비스입니다.
법인차량 운행기록부와 개인차량 경비 정산서를 제공된 엑셀 양식 그대로 내려받을 수 있습니다.

- 구성: **웹**(사원 + 관리자) · **OCR 서버**(계기판 ODO 인식) · **모바일 시안**(웹 `/m`, 이후 Flutter 앱으로 대체 예정)
- AI: 로컬 OCR(RapidOCR, PP-OCRv5 한국어)만 사용합니다. 외부 AI 서비스로 이미지를 보내지 않습니다.

## 빠른 실행

OCR 서버 (Python 3.10+)

```bash
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
./run.sh            # http://localhost:8000
```

웹 (Node 20+)

```bash
cd web
npm install
npm run dev         # http://localhost:5173 (/api 는 8000 포트로 프록시)
```

카카오 길찾기(선택): `server/.env.example`을 `server/.env`로 복사하고 `KAKAO_REST_API_KEY`를 채운 뒤 서버를 다시 시작합니다.
카카오 개발자 콘솔에서 앱의 카카오맵·카카오모빌리티(길찾기) 사용을 켜야 합니다. 키가 없으면 해당 기능만 "키가 설정되지 않았습니다"로 안내되고 나머지는 정상 동작합니다.
서버 가상환경을 옮겼다면 `rm -rf .venv` 후 위 명령으로 다시 만드세요(경로가 박혀 있어 `pip`·`uvicorn`이 깨집니다). `run.sh`는 `python -m uvicorn`으로 실행합니다.

OCR 서버 포트를 바꾸려면 `OCR_PORT=8001 npm run dev`. 데이터도 이 서버에 저장되므로 웹을 쓰려면 서버가 먼저 떠 있어야 합니다(서버 없이 쓰는 방법은 아래 "데이터 저장").

빌드·검사: `npm run build` (타입 검사 + 번들), `npm run lint`.

## 화면

| 경로 | 대상 | 내용 |
| --- | --- | --- |
| `/` | 공통 | 사원 / 관리자 선택 |
| `/employee` | 사원 | 개인차량 운행 기록 목록, 월·차량 필터, **개인차량 경비 정산서 엑셀** |
| `/employee/reservations` | 사원 | 법인차량 예약(시간대별 가능 여부 표시, 겹침 방지, 변경·취소) |
| `/admin` | 관리자 | 법인차량 목록 등록·수정·삭제(차량번호 + 차종) |
| `/admin/trips` | 관리자 | 운행 기록(법인/개인 구분, 차량·사용자·기간 필터, 이상 기록 탭, 일괄 확인, 엑셀 2종) |
| `/admin/trips/:id` | 관리자 | 상세: 계기판 사진, 최초 AI 값 / 최종값, 사진 재업로드·AI 재분석, 직접 수정, 확인 / 확인 취소 |
| `/admin/reservations` | 관리자 | 차량별 예약 현황, 취소 |
| `/admin/maintenance` | 관리자 | 소모품(엔진오일·타이어·에어컨필터) 교체 주기, 임박·초과 알림 |
| `/admin/stats` | 관리자 | 운영 현황: 차량별 운행거리, 주유금액(법인/개인 카드), 이용 현황 |
| `/m/*` | 사원(휴대폰) | 모바일 시안. 운행 시작·도착 기록·예약·내 기록 |

## 핵심 규칙

- **ODO만 읽는다.** 속도(km/h), 주행 가능 거리, 구간거리(TRIP)는 후보에서 제외하고, `Total/ODO` 라벨과 자릿수로 점수를 매겨 고릅니다. 흐린 사진은 하단·모서리를 확대해 한 번 더 읽습니다.
- **실패는 0km로 저장하지 않는다.** 인식 실패는 빈 값 + "확인 필요"이며, 재촬영 또는 직접 입력으로 채웁니다.
- **AI 값과 최종값을 둘 다 보관한다.** 사용자가 고치면 "수정됨"으로 표시됩니다.
- **이상 기록 자동 검증** (`web/src/lib/validators.ts`)
  - 도착 ODO < 출발 ODO(거리 역전), 도착이 출발보다 빠름(시간 역전)
  - 같은 사진을 출발·도착에 모두 사용(0km), 출발·도착 ODO·시각이 같은 중복 기록
  - 직전 도착 ODO와 이번 출발 ODO 불일치(법인차량)
  - AI 신뢰도 낮음, AI 인식값과 최종값 차이, 운행 종료 미기록
  - 개인차량은 사진 **촬영 시각**(EXIF)과 업로드 시각을 구분하고, 촬영 시각이 없으면 "미확인"
- **관리자 확인** 상태(미확인/확인)와 확인자·시각을 기록합니다.
- 개인차량 유류 환산 단가 기본값 **190원/km** (관리자 화면에서 변경).

## 엑셀 출력

`web/public/templates/`의 제공 양식을 그대로 불러와 값과 수식만 채웁니다(열 순서·서식 유지).

- 법인차량 운행기록부: 5행부터, 거리 = 도착 − 출발 수식
- 개인차량 경비 정산서: 8~80행, 합계 행 수식, 유류환산 = 거리 × 단가

## 구조

```
server/app/         FastAPI + RapidOCR
  main.py           /api/health, /api/odo (계기판), /api/ocr (영수증, 세션 1 잔재)
  kakao_routes.py   /api/routes/estimate (카카오 주소 검색 + 길찾기, 예상 거리·시간·통행료)
  odo.py            ODO 후보 추출·점수화·보정 재인식
web/src/
  routes/           화면(TanStack Router, 파일 기반). employee/ admin/ m/
  lib/api.ts        데이터 접근 계층. 서버 API 호출 (lib/api-local.ts 는 서버 없이 쓰는 localStorage 모드)
  lib/validators.ts 이상 기록 검증, 정비 상태, 예약 충돌
  lib/excel.ts      엑셀 양식 채우기
  lib/ocr.ts        /api/odo 호출, 사진 해시·썸네일, 사진 → 판독값
  lib/exif.ts       JPEG 촬영 시각 읽기
  data/seed.ts      시연용 시드(차량 6대 + 개인 3대, 운행 약 74건, 이상 기록 포함)
docs/api.md         OCR API 명세 + Flutter 연동용 데이터 API 제안
docs/mobile-design.md  모바일 디자인 기준(색·글자·간격·화면·동작 규칙) + docs/mobile/ 스크린샷
```

기술: Vite, React 19, TypeScript, Tailwind v4, shadcn/Radix UI, TanStack Router·Query, zustand, exceljs, recharts.
디자인은 `enscape_design_guide.md` 기준입니다(주색 `#003B90`, 글래스 패널, Pretendard). 준수 여부와 알려진 차이는 [docs/design-audit.md](docs/design-audit.md).

## 데이터 저장

데이터는 서버(`server/app/data_api.py`, SQLite)에 저장되어 웹과 모바일이 같은 데이터를 봅니다. 저장 위치는 `server/data/`(`BUS_DATA_DIR`로 변경, 저장소에는 올리지 않음)입니다.
서버가 비어 있으면 첫 접속 때 웹이 시연용 초기 데이터를 넣습니다. 비우려면 `POST /api/reset` 후 새로고침.
서버 없이 시연하려면 `VITE_API_MODE=local npm run dev` (브라우저 localStorage `bus-session2-v1` 사용, 기기 간 공유 안 됨).
API 목록은 [docs/api.md](docs/api.md), AWS 배포는 [docs/deploy-aws.md](docs/deploy-aws.md) 참고.

## 모바일

웹 `/m`은 휴대폰 화면 흐름을 검증한 **시안**입니다. 실제 모바일은 Flutter(Android·iOS 공용)로 만들 예정이며,
그때는 서버에 저장소 API가 필요합니다([docs/api.md](docs/api.md) 2절).
디자인 값과 화면 구성은 [docs/mobile-design.md](docs/mobile-design.md), 스크린샷은 `docs/mobile/`에 있습니다.
시안의 화면 순서와 경고 문구는 그대로 옮길 수 있습니다.

## 자료 취급

주최 측 제공 자료(`오피셜/`, `자료조사/`)는 `.gitignore`로 제외했습니다.
시연용으로 `web/public/templates/`(엑셀 양식 2종)와 `web/public/dashboards/`(계기판 사진 13장)는 저장소에 들어 있으니, 공개 범위는 주최 측 안내에 맞춰 관리하세요.

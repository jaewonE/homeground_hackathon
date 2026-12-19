# 계기판 주행거리(ODO) 벤치마크 데이터 수집 출처 및 구축 방법

본 문서는 해커톤 시연 대비 계기판 누적 주행거리(`ODO, km`) OCR·후처리 파이프라인을 정량 검증하기 위해 구축한 **총 49장(실사 43장 + 회전 스트레스 6장)** 벤치마크 데이터셋의 **수집처, 수집 절차, 선별·정제 기준, 라이선스 및 정답 검수 내역**을 기록합니다.

## 1. 데이터셋 구성 요약

| 구분 (`source_group`) | 수량 | 수집 출처 | 수집 및 선별 방식 | 라이선스 / 비고 |
|---|---:|---|---|---|
| `official_dev` | **13장** | 해커톤 주최측 제공 (`오피셜/개발용/`) | 공식 배포 원본 파일 전체 전수 포함 (`13-1`/`14-1` 동일 파일 포함) | 해커톤 개발·시연 전용 (외부 반출 금지) |
| `huggingface_hendry64_odometer` | **24장** | Hugging Face [`hendry64/odometer`](https://huggingface.co/datasets/hendry64/odometer) | Datasets Server REST API로 전체 38행 조회 후 **차량용 디지털/LCD 클러스터 24장** 선별 (기계식 드럼·오토바이·TRIP 단독 사진 제외) | Hugging Face 공개 데이터셋 (`자료조사/과제용 공개 데이터셋 조사.md` 등재) |
| `wikimedia_commons` | **6장** | [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Odometers) | MediaWiki 공식 API로 `Category:Odometers` 및 국산·유럽차(`Kia Opirus`, `BMW E46`, `Peugeot 407`, `Citroën` 등) 검색 후 `km` 디지털/LCD 실사 6장 선별 | CC BY 2.0 / CC BY-SA 2.0~4.0 (저작자·원본 URL 명시) |
| `stress_rotation_no_exif` | **6장** | 공식 개발셋 6종 변형 (`tools/bench_odo/stress_rot/`) | 카카오톡 전송·화면 캡처·회전 잠금 촬영 시 발생하는 **무(無)-EXIF 90°/180°/270° 물리 픽셀 회전** 재현 | 해커톤 개발·시연 전용 (회전 복원 검증용) |
| **합계** | **49장** | **기본 실사 43장 + 스트레스 6장** | 전 항목 확대 크롭 육안 전수 검수 완료 | 모든 메타데이터·SHA-256 `labels.json` 기록 |

---

## 2. 데이터 수집 및 정제 원칙 (어떻게 모았는가)

1. **안티봇·약관 위반 없는 공식 공개 채널만 사용**
   - 상용 중고차 플랫폼의 무단 대량 크롤링 대신, 과제 사전 조사 문서(`자료조사/과제용 공개 데이터셋 조사.md`)에서 확인된 **Hugging Face Datasets Server 공식 JSON API**와 **Wikimedia Commons MediaWiki 공식 REST/Action API**만 사용하여 재현성과 라이선스 투명성을 확보했습니다.
2. **해커톤 실환경 도메인 정합성 기준 필터링 (총 68장 후보 → 30장 외부 실사 엄선)**
   - **포함**: 디지털 클러스터, 세미디지털 중앙/하단 소형 LCD, 2단 트립(`TRIP A/B` 소수점 + 누적거리 정수) 병기 화면, 주행가능거리(주유 아이콘 + 3자리 `km`) 병기 화면, 야간 백라이트·유리 먼지·기울어짐·손 노출 등 실제 스마트폰 촬영 노이즈가 있는 실사.
   - **제외**: 구형 기계식 회전 드럼(아날로그 롤러) 계기판, `MILES`/`mi` 전용 계기판, 모터쇼 전시용 미주행 차량(`26km`, `66km` 등 실제 도로 주행과 동떨어진 샘플), 비차량 사진.
3. **원본 공개 데이터셋의 오라벨(Label Noise) 전수 육안 교정**
   - 공개 데이터셋 라벨을 맹신하지 않고 원본 해상도 크롭을 육안 대조하여 아래 4건을 교정·제외했습니다.
   - `hf_train_23`: 원본 라벨은 `4490`이나 확대 판독 결과 상단에 `TRIP A`가 명시된 `449.0 km`(구간거리)이므로 **벤치마크에서 제외**(구간거리를 누적거리로 읽는 오작동 방지).
   - `hf_train_14`: 원본 라벨 `802952`(오타) → 실제 LCD 표기 `ODO 80952`로 **정정**.
   - `hf_train_28`: 원본 라벨 `100088`(0 중복 오타) → 실제 LCD 표기 `ODO 10088`로 **정정**.
   - `hf_train_29`: 원본 라벨 `53693`(첫 글자 오독) → 실제 LCD 표기 `D ODO 63693`으로 **정정**.

---

## 3. 전체 샘플별 상세 출처 및 정답 라벨 명세

| ID | 그룹 | 파일 경로 | 정답 ODO (km) | 계기판 특징 및 검증 비고 | 출처 / 라이선스 |
|---|---|---|---:|---|---|
| `off_01` | `official_dev` | `오피셜/개발용/1-1. 차량계기판 이미지.jpg` | **30,357** | BMW 디지털 클러스터 (Total 30357 km / 구간 30346.5 km, EXIF 회전=6) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_02` | `official_dev` | `오피셜/개발용/2-1. 차량계기판 이미지.jpg` | **4,640** | 현대·기아 파노라믹 디지털 클러스터 (우하단 4640km 단독, 좌하단 주행가능 345km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_03` | `official_dev` | `오피셜/개발용/3-1. 차량계기판 이미지.jpg` | **51,728** | 기아 아날로그+중앙 소형 흑백 LCD (51728 km 소형 폰트, 31℃ 병기) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_05` | `official_dev` | `오피셜/개발용/5-1. 차량계기판 이미지1.jpg` | **17,999** | 국산 디지털 클러스터 (가로 비율 1:2 압축 변형본, 우하단 17999km / 좌하단 268km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_06` | `official_dev` | `오피셜/개발용/6-1. 차량계기판 이미지.png` | **4,461** | MINI 원형 OLED 디스플레이 (좌상단 TOTAL 04461 km / 우상단 배터리 178 km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_07` | `official_dev` | `오피셜/개발용/7-1. 차량계기판 이미지.jpg` | **147,963** | 현대 아날로그+중앙 세로형 LCD (하단 147963km / 상단 주행가능 721 km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_09` | `official_dev` | `오피셜/개발용/9-1. 차량계기판 이미지.jpg` | **57,472** | 국산 디지털 클러스터 주행 중 촬영 (57472km, 속도 58 km/h, EXIF 회전=6) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_10` | `official_dev` | `오피셜/개발용/10-1. 차량계기판 이미지.jpg` | **57,426** | 국산 디지털 클러스터 정차 촬영 (57426km, 속도 0 km/h, 유리 반사, EXIF 회전=6) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_11` | `official_dev` | `오피셜/개발용/11-1. 차량계기판 이미지.jpg` | **30,252** | 현대·기아 EV 파노라믹 클러스터 (야간 모션 블러, 우하단 30252km / 중앙 325km / 거리 47.2km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_12` | `official_dev` | `오피셜/개발용/12-1. 차량계기판 이미지.jpg` | **136,028** | 국산 세미디지털 우측 LCD (하단 136028km / 주행정보 거리 4.9km, 속도 11km/h) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_13` | `official_dev` | `오피셜/개발용/13-1. 차량계기판 이미지.jpg` | **38,100** | 현대·기아 캐릭터 테마 디지털 클러스터 (우하단 38100km / 주행가능 545km, EXIF 회전=6) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_14` | `official_dev` | `오피셜/개발용/14-1. 차량계기판 이미지.jpg` | **38,100** | 13-1과 동일 파일(SHA-256 일치, 공식 배포 폴더 원본 유지) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `off_15` | `official_dev` | `오피셜/개발용/15-1. 차량계기판 이미지.png` | **78,019** | 현대·기아 아날로그+중앙 컬러 LCD (스마트키 경고 팝업 하단 78019km) | 해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용) (해커톤 개발·시연 전용 (외부 공개 금지)) |
| `hf_train_00` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_00.jpg` | **55,550** | 녹색 백라이트 LCD (ODO 55550) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_01` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_01.jpg` | **50,008** | 백색 소형 LCD 클러스터 전체샷 (ODO 50008 km) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_05` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_05.jpg` | **45,748** | 주황 2단 LCD (상단 트립 30.7 / 하단 45748) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_06` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_06.jpg` | **60,000** | 녹색 LCD 클로즈업 (ODO 60000, 상단 140 km/h) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_07` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_07.jpg` | **40,404** | 야간 주황 백라이트 LCD (ODO 40404 km) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_08` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_08.jpg` | **34,120** | 청색 중앙 LCD (앞자리 0 포함 034120 km + 상단 잔여거리 0 km) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_09` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_09.jpg` | **332,900** | 적색 7세그먼트 2단 표시 (상단 트립 45.6 / 좌측 km + 하단 332900) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_10` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_10.jpg` | **123,456** | 7세그먼트 LCD 클로즈업 (ODO 123456) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_12` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_12.jpg` | **92,382** | 기울어진 모바일 촬영 청색 LCD (092382 km, 빛 반사) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_13` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_13.jpg` | **10,511** | 호박색 디지털 클러스터 (상단 ODO 10511 / 하단 시계 5:06) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_14` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_14.jpg` | **80,952** | 먼지 낀 계기판 유리 너머 LCD (ODO 80952 / 외기온도 82°F) *(검수: 원본 데이터셋 오기(802952) → 육안 판독 후 80952로 정정)* | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_15` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_15.jpg` | **19,883** | 중앙 멀티 LCD 실사 (시계 8:53 / 기어 N / ODO 19883 km, 손 노출) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_19` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_19.jpg` | **205,343** | 주황 중앙 소형 LCD 전체샷 (205343) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_21` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_21.jpg` | **203** | 신차 저주행 컬러/모노 LCD (ODO 203) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_24` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_24.jpg` | **149,756** | 중앙 LCD 2단 표시 (상단 주유 아이콘 422 km / 하단 149756 km) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_25` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_25.jpg` | **91,308** | 청록 VFD 디지털 표시창 (091308) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_27` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_27.jpg` | **12,345** | 녹색 2단 7세그먼트 LCD (상단 67.8 / 하단 12345) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_28` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_28.jpg` | **10,088** | 황색 2단 소형 LCD (상단 P 11:38 / 하단 ODO 10088) *(검수: 원본 데이터셋 오기(100088) → 육안 판독 후 10088로 정정)* | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_train_29` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_train_29.jpg` | **63,693** | 주황 소형 LCD (D ODO 63693) *(검수: 원본 데이터셋 오기(53693) → 육안 판독 후 63693으로 정정)* | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_validation_00` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_validation_00.jpg` | **7,444** | 청색 가로형 LCD (007444 + 우측 TRIP A 2.2) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_validation_02` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_validation_02.jpg` | **215,965** | 회색 백라이트 LCD (ODO 215965) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_validation_03` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_validation_03.jpg` | **76,428** | 백색 2단 LCD (상단 94.4 / 하단 ODO 76428) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_validation_04` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_validation_04.jpg` | **235,977** | 호박색 2단 도트 LCD (상단 791.1 / 하단 235977 + 하단 베젤 km) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `hf_validation_07` | `huggingface_hendry64_odometer` | `tools/bench_odo/external/hf_validation_07.jpg` | **57,612** | 청록 VFD 디지털 표시창 (057612) | [Hugging Face Datasets — hendry64/odometer](https://huggingface.co/datasets/hendry64/odometer) (Hugging Face Public Dataset (hendry64/odometer)) |
| `wm_00` | `wikimedia_commons` | `tools/bench_odo/external/wm_00.jpg` | **55,055** | 주황 도트 매트릭스 2단 LCD (천단위 공백 55 055 Km / 하단 99.8 Km) | [Wikimedia Commons — File:2007 03 03 Otthon 005 (51102712537).jpg](https://commons.wikimedia.org/wiki/File:2007_03_03_Otthon_005_(51102712537).jpg) (CC BY-SA 2.0) |
| `wm_08` | `wikimedia_commons` | `tools/bench_odo/external/wm_08.jpg` | **34,763** | 무배경 2단 7세그먼트 LCD (상단 185.6 / 하단 34763) | [Wikimedia Commons — File:CIMG0189 (469845701).jpg](https://commons.wikimedia.org/wiki/File:CIMG0189_(469845701).jpg) (CC BY-SA 2.0) |
| `wm_09` | `wikimedia_commons` | `tools/bench_odo/external/wm_09.jpg` | **222,222** | Peugeot 407 적색 중앙 디스플레이 (222222 km / ---km/h) | [Wikimedia Commons — File:Compteur kilométrique odomètre à 222 222 km (Peugeot 407, France).jpg](https://commons.wikimedia.org/wiki/File:Compteur_kilom%C3%A9trique_odom%C3%A8tre_%C3%A0_222_222_km_(Peugeot_407,_France).jpg) (CC BY-SA 4.0) |
| `wm_18` | `wikimedia_commons` | `tools/bench_odo/external/wm_18.jpg` | **333,333** | Citroën Sagem 녹색 2단 LCD (상단 0.0 b / 하단 333333) | [Wikimedia Commons — File:Electronic odometer.jpg](https://commons.wikimedia.org/wiki/File:Electronic_odometer.jpg) (CC BY-SA 4.0) |
| `wm_19` | `wikimedia_commons` | `tools/bench_odo/external/wm_19.jpg` | **61,134** | BMW E46 적색 도트 LCD (061134 km / 트립 104.8 / 시계 18:43) | [Wikimedia Commons — File:BMW 320i E46 instrument cluster during fuel cut-off (aka).jpg](https://commons.wikimedia.org/wiki/File:BMW_320i_E46_instrument_cluster_during_fuel_cut-off_(aka).jpg) (CC BY-SA 2.5) |
| `wm_24` | `wikimedia_commons` | `tools/bench_odo/external/wm_24.jpg` | **266,968** | 기아 오피러스(Kia Opirus) 2단 LCD (상단 TRIP A 208.2 km / 하단 ODO 266968) | [Wikimedia Commons — File:Kia Opirus Instrument Cluster.JPG](https://commons.wikimedia.org/wiki/File:Kia_Opirus_Instrument_Cluster.JPG) (CC BY-SA 4.0) |
| `rot_01` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot90cw_1_1.jpg` | **30,357** | 1-1 EXIF 제거 후 시계방향 90° 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |
| `rot_02` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot90ccw_2_1.jpg` | **4,640** | 2-1 EXIF 제거 후 반시계방향 90° 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |
| `rot_07` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot90cw_7_1.jpg` | **147,963** | 7-1 EXIF 제거 후 시계방향 90° 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |
| `rot_09` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot90ccw_9_1.jpg` | **57,472** | 9-1 EXIF 제거 후 반시계방향 90° 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |
| `rot_12` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot90cw_12_1.jpg` | **136,028** | 12-1 EXIF 제거 후 시계방향 90° 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |
| `rot_15` | `stress_rotation_no_exif` | `tools/bench_odo/stress_rot/rot180_15_1.jpg` | **78,019** | 15-1 EXIF 제거 후 180° 상하반전 픽셀 회전 | 공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋 (해커톤 개발·시연 전용) |

---

## 4. 재현 및 벤치마크 실행 방법

```bash
# 기본 실사 벤치마크 43장 평가 (공식 13장 + 외부 실사 30장)
server/.venv/bin/python tools/eval_odo.py

# 공식 개발셋 13장만 단독 평가
server/.venv/bin/python tools/eval_odo.py --group official_dev

# 무-EXIF 90°/180°/270° 물리 회전 스트레스 셋 포함 전체 49장 평가
server/.venv/bin/python tools/eval_odo.py --include-stress
```

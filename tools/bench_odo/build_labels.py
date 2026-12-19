"""벤치마크 라벨 및 데이터 출처 메타데이터(labels.json) 생성 스크립트."""
from __future__ import annotations

import hashlib
import json
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
SCRATCH = pathlib.Path("/Users/jiseunghyeon/.gemini/antigravity/brain/91eb9dd8-3619-4825-9afc-e34c70b44d13/scratch")
EXT_DIR = ROOT / "tools" / "bench_odo" / "external"
EXT_DIR.mkdir(parents=True, exist_ok=True)


def main() -> None:
    pool_path = SCRATCH / "pool_manifest.json"
    pool = {item["id"]: item for item in json.loads(pool_path.read_text(encoding="utf-8"))} if pool_path.exists() else {}

    official_specs = [
        ("off_01", "오피셜/개발용/1-1. 차량계기판 이미지.jpg", 30357, "BMW 디지털 클러스터 (Total 30357 km / 구간 30346.5 km, EXIF 회전=6)"),
        ("off_02", "오피셜/개발용/2-1. 차량계기판 이미지.jpg", 4640, "현대·기아 파노라믹 디지털 클러스터 (우하단 4640km 단독, 좌하단 주행가능 345km)"),
        ("off_03", "오피셜/개발용/3-1. 차량계기판 이미지.jpg", 51728, "기아 아날로그+중앙 소형 흑백 LCD (51728 km 소형 폰트, 31℃ 병기)"),
        ("off_05", "오피셜/개발용/5-1. 차량계기판 이미지1.jpg", 17999, "국산 디지털 클러스터 (가로 비율 1:2 압축 변형본, 우하단 17999km / 좌하단 268km)"),
        ("off_06", "오피셜/개발용/6-1. 차량계기판 이미지.png", 4461, "MINI 원형 OLED 디스플레이 (좌상단 TOTAL 04461 km / 우상단 배터리 178 km)"),
        ("off_07", "오피셜/개발용/7-1. 차량계기판 이미지.jpg", 147963, "현대 아날로그+중앙 세로형 LCD (하단 147963km / 상단 주행가능 721 km)"),
        ("off_09", "오피셜/개발용/9-1. 차량계기판 이미지.jpg", 57472, "국산 디지털 클러스터 주행 중 촬영 (57472km, 속도 58 km/h, EXIF 회전=6)"),
        ("off_10", "오피셜/개발용/10-1. 차량계기판 이미지.jpg", 57426, "국산 디지털 클러스터 정차 촬영 (57426km, 속도 0 km/h, 유리 반사, EXIF 회전=6)"),
        ("off_11", "오피셜/개발용/11-1. 차량계기판 이미지.jpg", 30252, "현대·기아 EV 파노라믹 클러스터 (야간 모션 블러, 우하단 30252km / 중앙 325km / 거리 47.2km)"),
        ("off_12", "오피셜/개발용/12-1. 차량계기판 이미지.jpg", 136028, "국산 세미디지털 우측 LCD (하단 136028km / 주행정보 거리 4.9km, 속도 11km/h)"),
        ("off_13", "오피셜/개발용/13-1. 차량계기판 이미지.jpg", 38100, "현대·기아 캐릭터 테마 디지털 클러스터 (우하단 38100km / 주행가능 545km, EXIF 회전=6)"),
        ("off_14", "오피셜/개발용/14-1. 차량계기판 이미지.jpg", 38100, "13-1과 동일 파일(SHA-256 일치, 공식 배포 폴더 원본 유지)"),
        ("off_15", "오피셜/개발용/15-1. 차량계기판 이미지.png", 78019, "현대·기아 아날로그+중앙 컬러 LCD (스마트키 경고 팝업 하단 78019km)"),
    ]

    hf_specs = [
        ("hf_train_00.jpg", 55550, "녹색 백라이트 LCD (ODO 55550)", None),
        ("hf_train_01.jpg", 50008, "백색 소형 LCD 클러스터 전체샷 (ODO 50008 km)", None),
        ("hf_train_05.jpg", 45748, "주황 2단 LCD (상단 트립 30.7 / 하단 45748)", None),
        ("hf_train_06.jpg", 60000, "녹색 LCD 클로즈업 (ODO 60000, 상단 140 km/h)", None),
        ("hf_train_07.jpg", 40404, "야간 주황 백라이트 LCD (ODO 40404 km)", None),
        ("hf_train_08.jpg", 34120, "청색 중앙 LCD (앞자리 0 포함 034120 km + 상단 잔여거리 0 km)", None),
        ("hf_train_09.jpg", 332900, "적색 7세그먼트 2단 표시 (상단 트립 45.6 / 좌측 km + 하단 332900)", None),
        ("hf_train_10.jpg", 123456, "7세그먼트 LCD 클로즈업 (ODO 123456)", None),
        ("hf_train_12.jpg", 92382, "기울어진 모바일 촬영 청색 LCD (092382 km, 빛 반사)", None),
        ("hf_train_13.jpg", 10511, "호박색 디지털 클러스터 (상단 ODO 10511 / 하단 시계 5:06)", None),
        ("hf_train_14.jpg", 80952, "먼지 낀 계기판 유리 너머 LCD (ODO 80952 / 외기온도 82°F)", "원본 데이터셋 오기(802952) → 육안 판독 후 80952로 정정"),
        ("hf_train_15.jpg", 19883, "중앙 멀티 LCD 실사 (시계 8:53 / 기어 N / ODO 19883 km, 손 노출)", None),
        ("hf_train_19.jpg", 205343, "주황 중앙 소형 LCD 전체샷 (205343)", None),
        ("hf_train_21.jpg", 203, "신차 저주행 컬러/모노 LCD (ODO 203)", None),
        ("hf_train_24.jpg", 149756, "중앙 LCD 2단 표시 (상단 주유 아이콘 422 km / 하단 149756 km)", None),
        ("hf_train_25.jpg", 91308, "청록 VFD 디지털 표시창 (091308)", None),
        ("hf_train_27.jpg", 12345, "녹색 2단 7세그먼트 LCD (상단 67.8 / 하단 12345)", None),
        ("hf_train_28.jpg", 10088, "황색 2단 소형 LCD (상단 P 11:38 / 하단 ODO 10088)", "원본 데이터셋 오기(100088) → 육안 판독 후 10088로 정정"),
        ("hf_train_29.jpg", 63693, "주황 소형 LCD (D ODO 63693)", "원본 데이터셋 오기(53693) → 육안 판독 후 63693으로 정정"),
        ("hf_validation_00.jpg", 7444, "청색 가로형 LCD (007444 + 우측 TRIP A 2.2)", None),
        ("hf_validation_02.jpg", 215965, "회색 백라이트 LCD (ODO 215965)", None),
        ("hf_validation_03.jpg", 76428, "백색 2단 LCD (상단 94.4 / 하단 ODO 76428)", None),
        ("hf_validation_04.jpg", 235977, "호박색 2단 도트 LCD (상단 791.1 / 하단 235977 + 하단 베젤 km)", None),
        ("hf_validation_07.jpg", 57612, "청록 VFD 디지털 표시창 (057612)", None),
    ]

    wm_specs = [
        ("wm_00.jpg", 55055, "주황 도트 매트릭스 2단 LCD (천단위 공백 55 055 Km / 하단 99.8 Km)"),
        ("wm_08.jpg", 34763, "무배경 2단 7세그먼트 LCD (상단 185.6 / 하단 34763)"),
        ("wm_09.jpg", 222222, "Peugeot 407 적색 중앙 디스플레이 (222222 km / ---km/h)"),
        ("wm_18.jpg", 333333, "Citroën Sagem 녹색 2단 LCD (상단 0.0 b / 하단 333333)"),
        ("wm_19.jpg", 61134, "BMW E46 적색 도트 LCD (061134 km / 트립 104.8 / 시계 18:43)"),
        ("wm_24.jpg", 266968, "기아 오피러스(Kia Opirus) 2단 LCD (상단 TRIP A 208.2 km / 하단 ODO 266968)"),
    ]

    stress_specs = [
        ("rot_01", "tools/bench_odo/stress_rot/rot90cw_1_1.jpg", 30357, "1-1 EXIF 제거 후 시계방향 90° 픽셀 회전"),
        ("rot_02", "tools/bench_odo/stress_rot/rot90ccw_2_1.jpg", 4640, "2-1 EXIF 제거 후 반시계방향 90° 픽셀 회전"),
        ("rot_07", "tools/bench_odo/stress_rot/rot90cw_7_1.jpg", 147963, "7-1 EXIF 제거 후 시계방향 90° 픽셀 회전"),
        ("rot_09", "tools/bench_odo/stress_rot/rot90ccw_9_1.jpg", 57472, "9-1 EXIF 제거 후 반시계방향 90° 픽셀 회전"),
        ("rot_12", "tools/bench_odo/stress_rot/rot90cw_12_1.jpg", 136028, "12-1 EXIF 제거 후 시계방향 90° 픽셀 회전"),
        ("rot_15", "tools/bench_odo/stress_rot/rot180_15_1.jpg", 78019, "15-1 EXIF 제거 후 180° 상하반전 픽셀 회전"),
    ]

    samples = []

    for sid, rel_path, odo, desc in official_specs:
        b = (ROOT / rel_path).read_bytes()
        samples.append(
            {
                "id": sid,
                "path": rel_path,
                "expected_odo": odo,
                "source_group": "official_dev",
                "cluster_desc": desc,
                "sha256": hashlib.sha256(b).hexdigest(),
                "provenance": {
                    "source_name": "해커톤 공식 제공 개발용 데이터셋 (오피셜/개발용)",
                    "collection_method": "주최측 배포 원본 파일 직접 참조",
                    "url": None,
                    "license": "해커톤 개발·시연 전용 (외부 공개 금지)",
                    "collected_at": "2026-12-18",
                    "verification": "원본 고해상도 이미지 육안 전수 판독",
                },
            }
        )

    for fname, odo, desc, note in hf_specs:
        src_file = SCRATCH / "raw_downloads" / fname
        dst_file = EXT_DIR / fname
        if src_file.exists():
            shutil.copy2(src_file, dst_file)
        pmeta = pool[fname]
        split = pmeta["split"]
        row_idx = pmeta["row_idx"]
        samples.append(
            {
                "id": fname.replace(".jpg", ""),
                "path": f"tools/bench_odo/external/{fname}",
                "expected_odo": odo,
                "source_group": "huggingface_hendry64_odometer",
                "cluster_desc": desc,
                "sha256": hashlib.sha256(dst_file.read_bytes()).hexdigest(),
                "provenance": {
                    "source_name": "Hugging Face Datasets — hendry64/odometer",
                    "collection_method": f"Hugging Face Datasets Server REST API 조회 후 디지털/LCD 계기판 선별 (split={split}, row_idx={row_idx})",
                    "url": pmeta["dataset_url"],
                    "image_source_url": pmeta["download_url"],
                    "license": pmeta["license"],
                    "collected_at": "2026-12-19",
                    "raw_dataset_label": pmeta["raw_label"],
                    "verification": note or "원본 라벨과 확대 이미지 육안 교차검증 일치",
                },
            }
        )

    for fname, odo, desc in wm_specs:
        src_file = SCRATCH / "raw_downloads" / fname
        dst_file = EXT_DIR / fname
        if src_file.exists():
            shutil.copy2(src_file, dst_file)
        pmeta = pool[fname]
        title = pmeta["title"]
        samples.append(
            {
                "id": fname.replace(".jpg", ""),
                "path": f"tools/bench_odo/external/{fname}",
                "expected_odo": odo,
                "source_group": "wikimedia_commons",
                "cluster_desc": desc,
                "sha256": hashlib.sha256(dst_file.read_bytes()).hexdigest(),
                "provenance": {
                    "source_name": f"Wikimedia Commons — {title}",
                    "collection_method": "Wikimedia Commons MediaWiki API (Category:Odometers 및 현대·기아·유럽차 계기판 검색 후 디지털/LCD 클러스터 육안 선별)",
                    "url": pmeta["page_url"],
                    "image_source_url": pmeta["download_url"],
                    "author": pmeta.get("author"),
                    "license": pmeta.get("license"),
                    "collected_at": "2026-12-19",
                    "verification": "확대 크롭 육안 판독으로 주행거리(km) 확정",
                },
            }
        )

    for sid, rel_path, odo, desc in stress_specs:
        b = (ROOT / rel_path).read_bytes()
        samples.append(
            {
                "id": sid,
                "path": rel_path,
                "expected_odo": odo,
                "source_group": "stress_rotation_no_exif",
                "cluster_desc": desc,
                "sha256": hashlib.sha256(b).hexdigest(),
                "provenance": {
                    "source_name": "공식 개발셋 기반 무(無)-EXIF 물리 회전 스트레스 테스트셋",
                    "collection_method": "공식 이미지 6종을 EXIF 방향 태그 없이 OpenCV cv2.rotate(90°/180°/270°)로 변환 저장 (카카오톡 재전송·캡처·회전잠금 시나리오 재현)",
                    "url": None,
                    "license": "해커톤 개발·시연 전용",
                    "collected_at": "2026-12-19",
                    "verification": "원본 이미지 정답 라벨 상속",
                },
            }
        )

    out = {
        "benchmark_name": "Homeground Hackathon Vehicle Odometer OCR Benchmark",
        "created_at": "2026-12-19",
        "summary": {
            "official_dev": 13,
            "huggingface_hendry64_odometer": 24,
            "wikimedia_commons": 6,
            "stress_rotation_no_exif": 6,
            "total_primary": 43,
            "total_with_stress": 49,
        },
        "samples": samples,
    }
    labels_file = ROOT / "tools" / "bench_odo" / "labels.json"
    labels_file.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Wrote", labels_file, "with", len(samples), "samples")


if __name__ == "__main__":
    main()

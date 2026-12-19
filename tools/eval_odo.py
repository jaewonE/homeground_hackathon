"""계기판 누적 주행거리(ODO) 인식 벤치마크 평가 스크립트.

사용법:
  server/.venv/bin/python tools/eval_odo.py
  server/.venv/bin/python tools/eval_odo.py --group official_dev
  server/.venv/bin/python tools/eval_odo.py --include-stress
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import time
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

from app.odo import read_odo  # noqa: E402

DEFAULT_LABELS = ROOT / "tools" / "bench_odo" / "labels.json"


def evaluate(labels_path: pathlib.Path, group_filter: str | None = None, include_stress: bool = False) -> dict:
    meta = json.loads(labels_path.read_text(encoding="utf-8"))
    samples = meta["samples"]

    rows = []
    by_group: dict[str, list[bool]] = defaultdict(list)

    for s in samples:
        grp = s["source_group"]
        if not include_stress and grp.startswith("stress_"):
            continue
        if group_filter and grp != group_filter:
            continue

        img_path = ROOT / s["path"]
        data = img_path.read_bytes()
        t0 = time.perf_counter()
        res = read_odo(data)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        pred = res.get("odo")
        exp = int(s["expected_odo"])
        ok = pred == exp
        by_group[grp].append(ok)
        rows.append(
            {
                "id": s["id"],
                "group": grp,
                "path": s["path"],
                "expected": exp,
                "predicted": pred,
                "ok": ok,
                "confidence": res.get("confidence", 0.0),
                "raw": res.get("raw"),
                "elapsed_ms": round(elapsed_ms, 1),
                "candidates": res.get("candidates", [])[:4],
                "lines": res.get("lines", [])[:8],
            }
        )

    total = len(rows)
    hits = sum(1 for r in rows if r["ok"])
    avg_ms = sum(r["elapsed_ms"] for r in rows) / total if total else 0.0

    print("=" * 78)
    print(f"ODO 벤치마크 결과: {hits}/{total} ({(hits / total * 100 if total else 0):.1f}%) | 평균 {avg_ms:.0f} ms/장")
    print("-" * 78)
    for g, flags in by_group.items():
        gh = sum(flags)
        gt = len(flags)
        print(f"  • {g:<32}: {gh:>2}/{gt:<2} ({gh / gt * 100:5.1f}%)")
    print("=" * 78)

    misses = [r for r in rows if not r["ok"]]
    if misses:
        print(f"\n[오인식 / 미인식 케이스: {len(misses)}건]")
        for m in misses:
            cands_str = ", ".join(f"{c['text']}(s={c['score']})" for c in m["candidates"])
            print(
                f"  ✗ [{m['group']}] {m['id']} ({m['path']})\n"
                f"      정답={m['expected']} | 예측={m['predicted']} (conf={m['confidence']}, raw={m['raw']!r})\n"
                f"      후보=[{cands_str}]"
            )
    else:
        print("\n모든 테스트 케이스를 정확히 인식했습니다!")

    return {"hits": hits, "total": total, "avg_ms": round(avg_ms, 1), "rows": rows}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels", type=pathlib.Path, default=DEFAULT_LABELS)
    ap.add_argument("--group", type=str, default=None, help="특정 source_group만 평가")
    ap.add_argument("--include-stress", action="store_true", help="EXIF 제거 90°/270° 회전 등 스트레스 셋 포함")
    ap.add_argument("--json-out", type=pathlib.Path, default=None)
    args = ap.parse_args()

    summary = evaluate(args.labels, group_filter=args.group, include_stress=args.include_stress)
    if args.json_out:
        args.json_out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()

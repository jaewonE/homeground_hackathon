#!/bin/sh
# 로컬 OCR 서버 실행: ./run.sh  (포트 8000)
cd "$(dirname "$0")"
exec .venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

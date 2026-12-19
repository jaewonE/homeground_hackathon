# web

법인차량 운행일지 웹(사원 + 관리자 + 모바일 시안). 실행 방법과 전체 구조는 저장소 루트의 [README](../README.md)를 보세요.

```bash
npm install
npm run dev     # OCR 서버(포트 8000)가 같이 떠 있어야 사진 분석이 됩니다
npm run build
```

UI 컴포넌트는 [shadcn-admin](https://github.com/satnaing/shadcn-admin) 템플릿(MIT, `LICENSE`)에서 가져와 수정했습니다.

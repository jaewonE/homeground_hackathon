# AWS 배포 (EC2 한 대)

구성: **EC2 한 대**에 nginx(웹 정적 파일 + `/api` 전달)와 FastAPI 서버를 같이 올린다.
데이터는 서버의 `BUS_DATA_DIR`(SQLite + 사진 파일)에 저장되므로, 웹과 모바일 앱이 같은 데이터를 본다.

## 1. 인스턴스

- Ubuntu 22.04/24.04, **메모리 2GB 이상**(RapidOCR·onnxruntime 때문에 t3.small 이상 권장), 디스크 20GB.
- 보안 그룹: 22(SSH, 내 IP만), 80, 443.
- 개인 도메인이 있으면 Elastic IP 를 붙이고 DNS 를 연결한다.

## 2. 서버 준비 (인스턴스에서)

```bash
sudo apt update && sudo apt install -y python3-venv python3-pip nginx libgl1 libglib2.0-0
sudo mkdir -p /opt/bus /var/lib/bus /var/www/bus && sudo chown -R ubuntu:ubuntu /opt/bus /var/lib/bus /var/www/bus
git clone <저장소 주소> /opt/bus          # 또는 server/ 폴더만 scp 로 복사
cd /opt/bus/server
python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt
cp .env.example .env && nano .env           # KAKAO_REST_API_KEY=… (직접 입력)
```

`.env` 와 `/var/lib/bus`(데이터)는 저장소에 올리지 않는다.

## 3. 웹 올리기 (내 컴퓨터에서 빌드)

```bash
cd web && npm install && npm run build
rsync -av dist/ ubuntu@<서버>:/var/www/bus/
```

## 4. 서비스 켜기 (인스턴스에서)

```bash
sudo cp /opt/bus/deploy/bus-server.service /etc/systemd/system/
sudo cp /opt/bus/deploy/nginx.conf /etc/nginx/conf.d/bus.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo systemctl daemon-reload && sudo systemctl enable --now bus-server
sudo nginx -t && sudo systemctl reload nginx
curl localhost/api/health      # {"ok":true}
```

첫 접속 때 웹이 시연용 초기 데이터(차량·운행·예약)를 서버에 자동으로 넣는다. 다시 비우려면 `POST /api/reset` 후 새로고침.

## 5. HTTPS (휴대폰 카메라용)

사진을 파일 선택·촬영 입력으로 받는 지금 화면은 HTTP 에서도 동작하지만, 브라우저 카메라 API 를 쓰는 기능이나
Flutter 앱의 일부 플랫폼 정책은 HTTPS 를 요구한다. 도메인이 있으면:

```bash
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d <도메인>
```

## 6. 카카오 키

- 서버 `.env` 에만 넣는다. 웹 코드·저장소에는 넣지 않는다.
- 카카오 개발자 콘솔에서 카카오맵·카카오모빌리티(길찾기) 사용 설정이 켜져 있어야 한다.

## 7. 확인 목록

- [ ] `http://<서버>/m` 에서 차량 선택·사진 촬영·운행 시작
- [ ] 다른 기기에서 `http://<서버>/admin` 에 방금 운행이 보임
- [ ] 계기판 사진이 `/api/photos/…` 로 열림
- [ ] 예상 경로 확인(카카오)이 동작

## 서버 없이 시연(비상용)

`VITE_API_MODE=local npm run build` 로 빌드하면 서버 없이 브라우저 저장소로 동작한다(기기 간 공유 안 됨).

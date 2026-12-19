"""합성 영수증 이미지 + 웹 시드 데이터 생성 (실제 샘플 도착 전 개발용).
실행: python make_samples.py  (Pillow 필요, macOS 한글 폰트 사용)
"""
import json, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_IMG = ROOT / "web" / "public" / "samples"
OUT_JSON = ROOT / "web" / "src" / "data" / "seed.json"
OUT_IMG.mkdir(parents=True, exist_ok=True)
FONT = "/System/Library/Fonts/AppleSDGothicNeo.ttc"

def biz(prefix9: str) -> str:
    d = [int(c) for c in prefix9]
    w = [1, 3, 7, 1, 3, 7, 1, 3, 5]
    s = sum(a * b for a, b in zip(d, w)) + (d[8] * 5) // 10
    c = (10 - s % 10) % 10
    n = prefix9 + str(c)
    return f"{n[:3]}-{n[3:5]}-{n[5:]}"

def corrupt(b: str) -> str:  # 마지막 자리 외 한 자리를 OCR 오인식처럼 바꿈 (0->8)
    return b[:5] + ("8" if b[5] != "8" else "0") + b[6:]

def money(n): return f"{n:,}"

def draw(path, store, bizno, address, tel, when, items, total, supply, exempt, vat, card, approval, width=640, rot=0.0, seed=1):
    random.seed(seed)
    f = ImageFont.truetype(FONT, 28)
    fb = ImageFont.truetype(FONT, 34)
    L = []
    L.append((store, fb, "c")); L.append(("", f, "l"))
    L += [(f"사업자번호 : {bizno}", f, "l"), (f"주소 : {address}", f, "l"), (f"전화 : {tel}", f, "l")]
    L += [("-" * 34, f, "l"), ("[매출전표]", f, "l"), (f"결제일시 : {when}", f, "l"), ("상품명          수량      금액", f, "l")]
    for n, q, p in items: L.append((f"{n:<10}{q:>4}{money(p):>12}", f, "l"))
    L.append(("-" * 34, f, "l"))
    if exempt: L.append((f"면세 물품가액{money(exempt):>18}", f, "l"))
    L.append((f"과세 물품가액{money(supply):>18}", f, "l"))
    L.append((f"부  가  세{money(vat):>20}", f, "l"))
    L.append((f"합      계{money(total):>20}", fb, "l"))
    L.append((f"카드번호 : {card}", f, "l")); L.append((f"승인번호 : {approval}", f, "l")); L.append(("감사합니다", f, "c"))
    h = 60 + len(L) * 44
    img = Image.new("RGB", (width, h), (252, 252, 250))
    d = ImageDraw.Draw(img)
    y = 30
    for t, ft, al in L:
        w = d.textlength(t, font=ft)
        x = (width - w) / 2 if al == "c" else 36
        d.text((x, y), t, font=ft, fill=(30, 30, 30)); y += 44
    if rot: img = img.rotate(rot, expand=True, fillcolor=(236, 236, 232))
    img.save(path)

R = []
def add(i, emp, dept, reg, store, vendor_in, bizno, addr, tel, when, items, total, supply, exempt, vat, approval, card,
        companions, account, sub, project, ai=None, erp="same", ai_biz=None, rot=0.0):
    img = f"r-{i:03d}.png"
    draw(OUT_IMG / img, store, bizno, addr, tel, when, items, total, supply, exempt, vat, card, approval, rot=rot, seed=i)
    f = dict(vendor=vendor_in, bizNo=bizno, date=when[:16].replace("/", "-"), approvalNo=approval, total=total,
             taxableSupply=supply, exemptAmount=exempt, vat=vat)
    ai_f = dict(f) if ai is None else {**f, **ai}
    erp_f = dict(f) if erp == "same" else (None if erp is None else {**f, **erp})
    R.append(dict(id=f"R-{i:03d}", employee=emp, dept=dept, registeredAt=reg, image=f"/samples/{img}", address=addr,
                  entered=f, ai=ai_f, erp=erp_f, companions=companions, account=account, subAccount=sub, project=project))

P1, P2 = "PRJ-2026-001 스마트팩토리 구축", "PRJ-2026-014 물류센터 자동화"
b1, b2, b3, b4, b5, b6, b7, b8 = (biz(x) for x in ["201812151", "119861035", "104811030", "120810254", "220851033", "607811290", "211811074", "114860325"])

add(1, "김민수", "개발팀", "2026-12-11T12:40:00", "(주)스타벅스커피 코리아 판교역점", "(주)스타벅스커피 코리아 판교역점", b1,
    "경기도 성남시 분당구 판교역로 160", "031-123-4567", "2026-12-11 12:34:56",
    [("아메리카노 T", 2, 9000), ("치즈케이크", 1, 6500)], 15500, 14091, 0, 1409, "12345678", "5412-****-****-1234",
    dict(employees=["이서연"], externals=[]), "복리후생비", "간식비", P1, rot=1.2)
add(2, "이서연", "영업팀", "2026-12-10T20:05:00", "한우마을 판교점", "한우마을 판교점", b2,
    "경기도 성남시 분당구 판교로 289", "031-777-8901", "2026-12-10 19:42:10",
    [("한우모둠 (2인)", 2, 69000), ("공기밥", 3, 3000), ("음료", 3, 15000)], 87000, 79091, 0, 7909, "30218845", "4518-****-****-7702",
    dict(employees=["김민수", "박지훈"], externals=["홍길동(거래처 대리)"]), "접대비", "거래처 식대", P2,
    erp=dict(total=78000, taxableSupply=70909, vat=7091), rot=-0.8)
add(3, "박지훈", "기획팀", "2026-12-09T15:30:00", "교보문고 광화문점", "교보문고 광화문점", b3,
    "서울특별시 종로구 종로 1", "02-3456-7890", "2026-12-09 15:10:42",
    [("데이터 중심 어플리케이션 설계", 1, 10000), ("캔버스 토트백", 1, 11000)], 21000, 10000, 10000, 1000, "55120931", "9490-****-****-3321",
    dict(employees=[], externals=[]), "소모품비", "도서인쇄비", P1, rot=0.6)
add(4, "김민수", "개발팀", "2026-12-08T08:40:00", "SK에너지 판교주유소", "SK에너지 판교주유소", b4,
    "경기도 용인시 수지구 신수로 767", "031-262-0099", "2026-12-08 08:21:03",
    [("휘발유 (32.4L)", 1, 60000)], 60000, 54545, 0, 5455, "77001245", "5412-****-****-1234",
    dict(employees=[], externals=[]), "여비교통비", "유류대", P2, ai=dict(bizNo=corrupt(b4)), rot=-1.4)
add(5, "이서연", "영업팀", "2026-12-11T09:10:00", "GS25 판교테크노점", "GS25 판교테크노점", b5,
    "경기도 성남시 분당구 대왕판교로 660", "031-8017-1234", "2026-12-11 09:05:31",
    [("삼각김밥", 2, 2400), ("생수 500ml", 1, 1100)], 3500, 3182, 0, 318, "90017733", "4518-****-****-7702",
    dict(employees=[], externals=[]), "복리후생비", "간식비", P2,
    erp=dict(vendor="(주)GS리테일 GS25 판교테크노점", taxableSupply=3181, vat=319), rot=0.9)
add(6, "박지훈", "기획팀", "2026-12-06T09:00:00", "해운대 암소갈비집", "해운대 암소갈비집", b6,
    "부산광역시 해운대구 해운대해변로 264", "051-746-3322", "2026-12-05 20:15:09",
    [("암소갈비 (2인)", 2, 36000), ("냉면", 2, 9000)], 45000, 40909, 0, 4091, "41007788", "9490-****-****-3321",
    dict(employees=["김민수"], externals=[]), "여비교통비", "출장 식비", P1, erp=None, rot=-0.5)
add(7, "김민수", "개발팀", "2026-12-07T14:20:00", "알파문구 판교점", "알파문구 판교점", b7,
    "경기도 성남시 분당구 판교역로 145", "031-701-5566", "2026-12-07 14:11:48",
    [("A4 복사용지", 2, 8000), ("보드마카 세트", 1, 4000)], 12000, 10909, 0, 1091, "20880413", "5412-****-****-1234",
    dict(employees=[], externals=[]), "소모품비", "사무용품", P1, rot=1.0)
add(8, "김민수", "개발팀", "2026-12-04T17:10:00", "투썸플레이스 강남역점", "투썸플레이스 강남역점", b8,
    "서울특별시 강남구 강남대로 396", "02-555-0188", "2026-12-04 16:52:20",
    [("딸기케이크", 2, 20000), ("아이스 아메리카노", 2, 16000)], 36000, 32727, 0, 3273, "63019920", "5412-****-****-1234",
    dict(employees=["박지훈"], externals=[]), "복리후생비", "간식비", P2, ai=dict(approvalNo="63019928"), rot=-1.1)

# 금액 일관성 보정(위에서 임의 조합한 합계를 항목 합계와 맞춘다)
fix = {6: (45000, 40909, 4091), 7: (12000, 10909, 1091), 8: (36000, 32727, 3273)}
for r in R:
    n = int(r["id"][2:])
    if n in fix:
        t, s, v = fix[n]
        for k in ("entered", "ai", "erp"):
            if r[k]: r[k].update(total=t, taxableSupply=s, vat=v)

OUT_JSON.write_text(json.dumps(R, ensure_ascii=False, indent=2), encoding="utf-8")
print("images:", len(list(OUT_IMG.glob('r-*.png'))), "seed:", len(R))

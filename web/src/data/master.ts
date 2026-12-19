/** 조직도 API 도착 전 임시 마스터 데이터 */
export const EMPLOYEES = [
  { id: 'E001', name: '김민수', dept: '설계팀' },
  { id: 'E002', name: '이서연', dept: '영업팀' },
  { id: 'E003', name: '박지훈', dept: '생산관리팀' },
  { id: 'E004', name: '최유진', dept: 'P&C팀' },
  { id: 'E005', name: '정하늘', dept: '경영지원팀' },
]

export const ADMINS = [{ id: 'A001', name: '권다솔', dept: '경영지원팀' }]

/** 개인차량 경비 정산서 '목록' 시트와 동일 */
export const ACCOUNTS = [
  '복리후생비',
  '여비교통비',
  '통신비',
  '소모품비',
  '지급수수료',
  '교육훈련비',
  '기타',
]
/** 복귀 운행의 기본 목적지 */
export const HQ_NAME = '서울 본사'

export const TRIP_TYPES = ['외근', '국내출장', '해외출장', '본사']

/** 프로젝트 목록 API 도착 전 임시 */
export const PROJECTS = [
  'LGES OC2 SWP 활성화 외관검사기 광학계 개조',
  '법천정밀 라인 증설',
  '스마트팩토리 구축',
  '(해당 없음)',
]

export const SERVICE_ITEMS = ['엔진오일', '타이어', '에어컨필터']

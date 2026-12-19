// 제공된 엑셀 양식(public/templates)을 그대로 불러와 값만 채운다. 서식·열 순서·병합은 건드리지 않는다.
import ExcelJS from 'exceljs'
import type { Trip, Vehicle } from './types'
import { validDistance } from './validators'

const WEEKDAY = [
  '일요일',
  '월요일',
  '화요일',
  '수요일',
  '목요일',
  '금요일',
  '토요일',
]

const utcDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const weekday = (iso: string) => WEEKDAY[utcDate(iso).getUTCDay()]
const md = (iso: string) =>
  `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const hm = (iso: string) => iso.slice(11, 16)

/** 법인차량 운행기록부: 한 차량의 운행을 출발 시각 순으로 5행부터 채운다. */
export async function buildCorporate(
  template: ArrayBuffer,
  vehicle: Vehicle,
  trips: Trip[]
) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(template)
  const ws = wb.worksheets[0]
  ws.getCell('A1').value =
    `업무용 차량 운행기록부 (${vehicle.plate} / ${vehicle.model})`

  const rows = [...trips].sort((a, b) => a.startAt.localeCompare(b.startAt))
  const FIRST = 5
  const LAST_TEMPLATE_ROW = 31
  rows.forEach((t, i) => {
    const r = FIRST + i
    if (r > LAST_TEMPLATE_ROW) {
      // 양식보다 기록이 많으면 마지막 행의 서식을 복사해 아래로 늘린다
      for (let c = 1; c <= 12; c++)
        ws.getCell(r, c).style = { ...ws.getCell(LAST_TEMPLATE_ROW, c).style }
      ws.getRow(r).height = ws.getRow(LAST_TEMPLATE_ROW).height
    }
    const s = t.start.finalValue
    const e = t.end.finalValue
    const dist = s != null && e != null ? e - s : null
    ws.getCell(r, 1).value = md(t.startAt)
    ws.getCell(r, 2).value = hm(t.startAt)
    ws.getCell(r, 3).value = t.endAt ? md(t.endAt) : '/'
    ws.getCell(r, 4).value = t.endAt ? hm(t.endAt) : null
    ws.getCell(r, 5).value = t.dept
    ws.getCell(r, 6).value = t.employee
    ws.getCell(r, 7).value = s
    ws.getCell(r, 8).value = e
    ws.getCell(r, 9).value =
      dist != null ? { formula: `H${r}-G${r}`, result: dist } : null
    ws.getCell(r, 10).value = t.destination
    const f = t.fuel
    ws.getCell(r, 11).value =
      f.liters != null || f.amount != null
        ? `${f.liters ?? ''} / ${f.amount != null ? f.amount.toLocaleString('ko-KR') : ''}`
        : '/'
    ws.getCell(r, 12).value = f.card
  })
  return wb.xlsx.writeBuffer()
}

export interface PersonalMeta {
  dept: string
  writer: string
  unitPrice: number
}

const FIRST_P = 10
const LAST_P = 80 // 양식에 수식이 준비된 마지막 행

/** 개인차량 경비 정산서: 10행부터 한 운행이 한 줄. 유류환산·합계는 양식의 수식을 그대로 쓴다. */
export async function buildPersonal(
  template: ArrayBuffer,
  trips: Trip[],
  meta: PersonalMeta
) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(template)
  const ws = wb.getWorksheet('개인경비 청구 내역서') ?? wb.worksheets[0]
  ws.getCell('A4').value = meta.dept
  ws.getCell('B4').value = meta.writer
  ws.getCell('R6').value = meta.unitPrice

  const usable = trips
    .filter((t) => validDistance(t) > 0)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
  const rows = usable.slice(0, LAST_P - FIRST_P + 1)

  // 양식의 '목록' 시트 값(예: '외    근'처럼 공백이 들어 있음)에 맞춰 쓴다
  const listSheet = wb.getWorksheet('목록')
  const listOf = (col: number, from: number, to: number) => {
    const out: string[] = []
    for (let i = from; i <= to; i++) {
      const v = listSheet?.getCell(i, col).value
      if (typeof v === 'string' && v) out.push(v)
    }
    return out
  }
  const accounts = listOf(1, 2, 8)
  const tripTypes = listOf(3, 2, 5)
  const vendors = listOf(5, 2, 38)
  const canon = (v: string, list: string[]) =>
    list.find((x) => x.replace(/\s+/g, '') === v.replace(/\s+/g, '')) ?? v

  let sI = 0,
    sJ = 0,
    sK = 0,
    sL = 0,
    sM = 0,
    sN = 0,
    sO = 0,
    sP = 0
  for (let r = FIRST_P; r <= LAST_P; r++) {
    const t = rows[r - FIRST_P]
    // 공유 수식을 풀어 모든 행에 같은 수식을 직접 넣는다(열기만 해도 값이 보이도록 결과도 함께 저장)
    if (!t) {
      ws.getCell(`B${r}`).value = {
        formula: `IF(A${r}="","",TEXT(A${r},"aaaa"))`,
        result: '',
      }
      ws.getCell(`J${r}`).value = { formula: `$R$6*I${r}`, result: 0 }
      ws.getCell(`P${r}`).value = { formula: `SUM(J${r}:O${r})`, result: 0 }
      continue
    }
    const dist = validDistance(t)
    const fuel = Math.round(dist * meta.unitPrice)
    const { tollFee, parking, daily, holiday, other } = t.extra
    const total = fuel + tollFee + parking + daily + holiday + other
    ws.getCell(`A${r}`).value = utcDate(t.startAt)
    ws.getCell(`B${r}`).value = {
      formula: `IF(A${r}="","",TEXT(A${r},"aaaa"))`,
      result: weekday(t.startAt),
    }
    ws.getCell(`C${r}`).value = t.account ? canon(t.account, accounts) : null
    ws.getCell(`D${r}`).value = t.tripType ? canon(t.tripType, tripTypes) : null
    ws.getCell(`E${r}`).value = t.vendor ? canon(t.vendor, vendors) : null
    ws.getCell(`F${r}`).value = t.origin || null
    ws.getCell(`G${r}`).value = t.via || null
    ws.getCell(`H${r}`).value = t.destination || null
    ws.getCell(`I${r}`).value = dist
    ws.getCell(`J${r}`).value = { formula: `$R$6*I${r}`, result: fuel }
    ws.getCell(`K${r}`).value = tollFee || null
    ws.getCell(`L${r}`).value = parking || null
    ws.getCell(`M${r}`).value = daily || null
    ws.getCell(`N${r}`).value = holiday || null
    ws.getCell(`O${r}`).value = other || null
    ws.getCell(`P${r}`).value = { formula: `SUM(J${r}:O${r})`, result: total }
    ws.getCell(`Q${r}`).value = t.project || null
    ws.getCell(`R${r}`).value = t.memo || null
    sI += dist
    sJ += fuel
    sK += tollFee
    sL += parking
    sM += daily
    sN += holiday
    sO += other
    sP += total
  }
  // 양식의 목록 선택(드롭다운)은 ExcelJS가 읽고 쓰면서 사라지므로 같은 범위에 다시 건다
  for (let r = 10; r <= LAST_P; r++) {
    const list = (f: string) => ({
      type: 'list' as const,
      allowBlank: true,
      showErrorMessage: true,
      formulae: [f],
    })
    ws.getCell(`C${r}`).dataValidation = list('목록!$A$2:$A$8')
    ws.getCell(`D${r}`).dataValidation = list('목록!$C$2:$C$5')
    ws.getCell(`E${r}`).dataValidation = list('목록!$E$2:$E$38')
  }
  // 합계 행(7행): 양식은 8~120행을 더한다
  const sums: [string, number][] = [
    ['I', sI],
    ['J', sJ],
    ['K', sK],
    ['L', sL],
    ['M', sM],
    ['N', sN],
    ['O', sO],
    ['P', sP],
  ]
  for (const [c, v] of sums)
    ws.getCell(`${c}7`).value = { formula: `SUM(${c}8:${c}120)`, result: v }

  return {
    buffer: await wb.xlsx.writeBuffer(),
    count: rows.length,
    skipped: trips.length - usable.length,
    truncated: usable.length - rows.length,
  }
}

export const totals = (trips: Trip[], unitPrice: number) => {
  let km = 0,
    amount = 0
  for (const t of trips) {
    const d = validDistance(t)
    if (!d) continue
    km += d
    amount +=
      Math.round(d * unitPrice) +
      t.extra.tollFee +
      t.extra.parking +
      t.extra.daily +
      t.extra.holiday +
      t.extra.other
  }
  return { km, amount }
}

function download(buf: ArrayBuffer | ExcelJS.Buffer, filename: string) {
  const blob = new Blob([buf as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

async function template(name: 'corporate' | 'personal') {
  const res = await fetch(`/templates/${name}.xlsx`)
  if (!res.ok) throw new Error('엑셀 양식을 불러오지 못했습니다')
  return res.arrayBuffer()
}

export async function downloadCorporate(
  vehicle: Vehicle,
  trips: Trip[],
  period: string
) {
  const buf = await buildCorporate(await template('corporate'), vehicle, trips)
  download(
    buf,
    `법인차량_운행기록부_${vehicle.plate}${period ? `_${period}` : ''}.xlsx`
  )
}

export async function downloadPersonal(
  trips: Trip[],
  meta: PersonalMeta,
  period: string
) {
  const r = await buildPersonal(await template('personal'), trips, meta)
  download(
    r.buffer,
    `개인차량_경비정산서_${meta.writer}${period ? `_${period}` : ''}.xlsx`
  )
  return r
}

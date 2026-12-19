export interface RouteEstimate {
  distanceMeters: number
  durationSeconds: number
  toll: number
  origin: { address: string; x: string; y: string }
  destination: { address: string; x: string; y: string }
}

/** 출발지·도착지 → 예상 거리·시간·통행료. 서버가 카카오 API를 대신 호출한다(키는 서버에만 있음). */
export async function estimateRoute(
  originAddress: string,
  destinationAddress: string
): Promise<RouteEstimate> {
  let res: Response
  try {
    res = await fetch('/api/routes/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originAddress, destinationAddress }),
    })
  } catch {
    throw new Error('서버에 연결할 수 없습니다 (server/run.sh 실행 확인)')
  }
  if (!res.ok) {
    let msg = `예상 경로를 구하지 못했습니다 (${res.status})`
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') msg = body.detail
    } catch {
      /* 본문이 JSON이 아니면 기본 문구 */
    }
    throw new Error(msg)
  }
  return (await res.json()) as RouteEstimate
}

export const fmtKm = (m: number) => `${(m / 1000).toFixed(1)}km`
export const fmtMin = (s: number) => {
  const m = Math.round(s / 60)
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`
}

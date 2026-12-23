// 배포하면 화면 파일 이름이 바뀌고 옛 파일은 서버에서 사라진다. 배포 전에 열어 둔 탭이 아직 안 연 화면으로 가면
// 그 파일을 못 찾아 이동이 실패한다. 이때 새 버전을 받도록 가려던 주소로 페이지를 다시 연다.

/** 브라우저마다 다른 "화면 파일을 못 불러왔다" 문구(Chrome·Firefox·Safari·Vite 의 CSS). */
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

const RELOAD_KEY = 'fitroute:stale-chunk-reload'
/** 다시 연 뒤 이 시간 안에 또 실패하면 새 버전 문제가 아니므로 되풀이하지 않는다. */
const RETRY_GAP_MS = 10_000

export function isChunkError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message)
}

interface Page {
  now: () => number
  storage: Pick<Storage, 'getItem' | 'setItem'>
  /** 서버가 첫 페이지를 줄 수 있는지. 인터넷이 끊겼거나 배포 중이면 지금 화면을 그대로 두는 편이 낫다. */
  isServerUp: () => Promise<boolean>
  open: (path: string) => void
}

/** 가려던 주소를 새로 열었으면 true. 열 수 없으면 false 이고, 부른 쪽이 안내를 보인다. */
export async function reopenWithNewVersion(path: string, page: Page): Promise<boolean> {
  try {
    const last = Number(page.storage.getItem(RELOAD_KEY) ?? 0)
    if (page.now() - last < RETRY_GAP_MS) return false
    if (!(await page.isServerUp())) return false
    page.storage.setItem(RELOAD_KEY, String(page.now()))
  } catch {
    // 저장소를 못 쓰면 되풀이를 막을 수 없으므로 다시 열지 않는다
    return false
  }
  page.open(path)
  return true
}

export async function isServerUp(): Promise<boolean> {
  try {
    return (await fetch('/', { cache: 'no-store' })).ok
  } catch {
    return false
  }
}

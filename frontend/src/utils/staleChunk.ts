// 배포하면 화면 파일 이름이 바뀌고 옛 파일은 서버에서 사라진다. 배포 전에 열어 둔 탭이 아직 안 연 화면으로 가면
// 그 파일을 못 찾아 이동이 실패한다. 이때 새 버전을 받도록 가려던 주소로 페이지를 다시 연다.

/** 브라우저마다 다른 "화면 파일을 못 불러왔다" 문구(Chrome·Firefox·Safari·Vite 의 CSS). */
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

/** 다시 열기를 이미 해 봤다는 표시. 화면이 하나라도 열리면(forgetReopen) 지운다. 시간으로 재면 느린 인터넷에서 끝없이 되풀이된다. */
const REOPENED_KEY = 'fitroute:stale-chunk-reopened'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>

export function isChunkError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message)
}

interface Page {
  /** 저장소가 막힌 브라우저는 window.sessionStorage 를 읽기만 해도 오류를 던져서 함수로 받는다. */
  storage: () => Storage
  /** 서버가 첫 페이지를 줄 수 있는지. 인터넷이 끊겼거나 배포 중이면 지금 화면을 그대로 두는 편이 낫다. */
  isServerUp: () => Promise<boolean>
  /** 그사이 사용자가 다른 화면으로 갔으면 false. */
  isCurrent: () => boolean
  open: (path: string) => void
}

/**
 * 가려던 주소를 새로 연다.
 * - reopened: 새로 열었다  - superseded: 사용자가 이미 다른 곳으로 갔다  - failed: 못 열었으니 안내가 필요하다
 */
export async function reopenWithNewVersion(
  path: string,
  page: Page,
): Promise<'reopened' | 'superseded' | 'failed'> {
  const isUp = await page.isServerUp()
  if (!page.isCurrent()) return 'superseded'
  if (!isUp) return 'failed'
  try {
    const storage = page.storage()
    if (storage.getItem(REOPENED_KEY) !== null) return 'failed'
    storage.setItem(REOPENED_KEY, '1')
  } catch {
    // 저장소를 못 쓰면 되풀이를 막을 수 없으므로 다시 열지 않는다
    return 'failed'
  }
  page.open(path)
  return 'reopened'
}

/** 화면이 제대로 열렸을 때 부른다. 다음 배포 때 다시 한 번 새로 열 수 있게 된다. */
export function forgetReopen(storage: () => Storage) {
  try {
    storage().removeItem(REOPENED_KEY)
  } catch {
    // 저장소를 못 쓰면 남긴 표시도 없다
  }
}

export async function isServerUp(): Promise<boolean> {
  try {
    return (await fetch('/', { cache: 'no-store' })).ok
  } catch {
    return false
  }
}

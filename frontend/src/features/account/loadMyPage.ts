// 각 요청의 성공을 독립적으로 반영해 다른 영역의 실패가 저장 가능 여부를 바꾸지 않는다.
// node 테스트(tests/mypage-loading.test.mjs)가 읽는 파일이라 값 import 없이 타입만 쓴다.
interface MyPageLoaders<A, P, R> {
  loadAccount: () => Promise<A>
  loadProfile: () => Promise<P>
  loadRoles: () => Promise<R>
  onAccount: (result: A) => void
  onProfile: (result: P) => void
  onRoles: (result: R) => void
  onError: (error: unknown) => void
}

export function loadMyPage<A, P, R>({
  loadAccount,
  loadProfile,
  loadRoles,
  onAccount,
  onProfile,
  onRoles,
  onError,
}: MyPageLoaders<A, P, R>): Promise<void[]> {
  const start = <T>(load: () => Promise<T>, apply: (result: T) => void): Promise<void> =>
    Promise.resolve().then(load).then(apply).catch(onError)
  return Promise.all([
    start(loadAccount, onAccount),
    start(loadProfile, onProfile),
    start(loadRoles, onRoles),
  ])
}

// 계정이 바뀌기 전에 보낸 요청의 응답이 나중에 알림 상태를 되살리지 못하게 하는 세대 표시.
// 요청을 보내기 전에 current() 로 번호를 받아 두고, 응답을 반영하기 직전에 isCurrent() 로 확인한다.
// 로그아웃·다른 계정 로그인 때 invalidate() 를 부르면 그 전에 보낸 요청은 모두 낡은 것이 된다.
export interface RequestGuard {
  current: () => number
  isCurrent: (generation: number) => boolean
  invalidate: () => void
}

export function createRequestGuard(): RequestGuard {
  let generation = 0
  return {
    current: () => generation,
    isCurrent: (value) => value === generation,
    invalidate: () => {
      generation += 1
    },
  }
}

// 팔로우 버튼의 순수 규칙. 낙관적 업데이트(눌렀을 때 서버 응답 전에 먼저 바꿔 보여 주기)와 실패 되돌리기를 다룬다.
// Vue·네트워크 코드가 없어 node 테스트(tests/follow-flows.test.mjs)가 직접 읽는다.
import type { FollowState, FollowStatus } from '@/types/follow'

/** 팔로우했거나 취소했다고 가정한 상태. 이미 같은 상태면 그대로, 팔로워 수는 0 아래로 내려가지 않는다. */
export function optimisticFollow(state: FollowState, wantFollow: boolean): FollowState {
  if (state.following === wantFollow) return state
  return {
    following: wantFollow,
    followerCount: Math.max(0, state.followerCount + (wantFollow ? 1 : -1)),
  }
}

/**
 * done: 서버가 받아들였다 · already: 이미 팔로우 중(409, 서버 상태와 어긋나 있었다) · failed: 실패해서 원래대로 되돌렸다.
 * failed 일 때 error 에 원인을 담아 부른 쪽이 문구를 만든다.
 */
export type FollowResult = { outcome: 'done' | 'already' } | { outcome: 'failed'; error: unknown }

interface ToggleOptions {
  current: FollowState
  wantFollow: boolean
  follow: () => Promise<FollowStatus>
  unfollow: () => Promise<void>
  /** 화면 상태를 바꾼다. 낙관적 값, 서버 값, 되돌림 값이 차례로 들어온다. */
  apply: (state: FollowState) => void
  /** 서버 오류 코드(없으면 ''). */
  errorCode: (error: unknown) => string
}

/** 팔로우/취소 한 번. 먼저 화면을 바꾸고 서버에 보낸 뒤, 실패하면 눌렀을 때의 상태로 되돌린다. */
export async function toggleFollow(options: ToggleOptions): Promise<FollowResult> {
  const { current, wantFollow, follow, unfollow, apply, errorCode } = options
  apply(optimisticFollow(current, wantFollow))
  try {
    if (wantFollow) {
      const status = await follow()
      apply({ following: status.following, followerCount: status.followerCount })
    } else {
      await unfollow()
    }
    return { outcome: 'done' }
  } catch (error) {
    // 이미 팔로우 중이었다면 목적은 이루어진 것이다. 팔로워 수는 부른 쪽이 다시 불러와 맞춘다.
    if (wantFollow && errorCode(error) === 'ALREADY_FOLLOWING') {
      apply({ following: true, followerCount: current.followerCount })
      return { outcome: 'already' }
    }
    apply(current)
    return { outcome: 'failed', error }
  }
}

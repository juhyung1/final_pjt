import type { RouteLocationNormalized } from 'vue-router'
import { layoutBranch, scrollPlan } from './scrollRestore'

type Place = Pick<RouteLocationNormalized, 'path' | 'meta' | 'matched'>

/**
 * 화면이 넘어가는 이동인지. 이런 이동에만 화면 전환을 넣는다.
 * 처음 열기, 쿼리·해시만 바뀌는 이동(탭·필터·쪽 넘김)과 실험실 탭, 첫 화면·로그인을 오가는 이동은 아니다.
 */
export function isPageMove(to: Place, from: Place): boolean {
  if (from.matched.length === 0) return false
  if (scrollPlan(to.path, from.path, '', false) === 'keep') return false
  return [to, from].every(({ meta }) => ['main', 'bleed'].includes(layoutBranch(meta)))
}

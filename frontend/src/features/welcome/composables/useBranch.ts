import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import {
  ASSEMBLE_START,
  ASSEMBLE_TIME,
  NODES,
  SHINE_TIME,
  STATIC_PROGRESS,
  assembleOf,
  dprCap,
  springStep,
  tiltTarget,
  toCanvas,
  type Pt,
} from '../hero/branch'
import { MAIN_NODE_TIME, createScene, drawScene, type Scene } from '../hero/branchDraw'
import { pinnedProgress, prefersReducedMotion, subscribeFrame } from './useScrollEngine'

// 히어로 캔버스(Canvas 2D). 페이지가 열리고 0.5초 뒤, 떠다니던 점과 경험 태그가 자석에 이끌리듯 모여 로고의 가지 모양 선과 노드로 재조립된다.
// 완성되면 메인 노드에 파란 파동이 퍼지고, 마우스를 움직이면 노드가 커서 쪽으로 탄성 있게 기운다. CTA 에 올리면 선 전체를 빛이 한 번 스친다(shine).
// 스크롤하면 깃 그래프처럼 커밋 점이 가지를 따라 흐르고, 가지가 차례로 합쳐져 master 가 되며 끝 노드에서 직무가 선택된다(진행도 p).
// 상태 계산은 hero/branch.ts(순수 함수), 그리기는 hero/branchDraw.ts. 여기서는 프레임 루프·포인터·크기·화면 밖 정지만 다룬다.
// 동작 줄이기 설정이면 프레임 루프 없이 재조립이 끝난 장면을 한 번만 그린다.

interface BranchRefs {
  canvas: Ref<HTMLCanvasElement | null>
  /** 히어로 섹션(sticky 구간 전체). 스크롤 진행도를 여기서 구한다 */
  section: Ref<HTMLElement | null>
}

export function useBranch({ canvas, section }: BranchRefs) {
  const reduced = prefersReducedMotion()
  let p = 0
  let pReady = false
  let ctx: CanvasRenderingContext2D | null = null
  let scene: Scene | null = null
  let dpr = 1
  let family = 'sans-serif'
  let elapsed = 0
  let visible = false
  let shineT = -1
  /** 캔버스 기준 커서 위치(없으면 null) */
  let cursor: Pt | null = null
  let clientX = 0
  let clientY = 0
  let hasPointer = false
  let stop: (() => void) | null = null
  let ro: ResizeObserver | null = null
  let io: IntersectionObserver | null = null

  const mainTime = ASSEMBLE_START + MAIN_NODE_TIME * ASSEMBLE_TIME + 0.25

  function resize() {
    const el = canvas.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    dpr = dprCap(rect.width, window.devicePixelRatio)
    el.width = Math.round(rect.width * dpr)
    el.height = Math.round(rect.height * dpr)
    ctx = el.getContext('2d')
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    family = getComputedStyle(el).fontFamily || 'sans-serif'
    scene = createScene(rect.width, rect.height, family)
    if (reduced) drawStatic()
  }

  function drawStatic() {
    if (!ctx || !scene) return
    // 동작 줄이기: 재조립이 끝나고 master 로 합쳐져 직무가 선택된 최종 상태, 파동은 한 겹이 보이는 위상에 멈춘다
    drawScene(ctx, scene, {
      a: 1,
      p: STATIC_PROGRESS,
      time: 0,
      pulseTime: 0.9,
      shine: -1,
      float: false,
    })
  }

  function onMove(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    clientX = event.clientX
    clientY = event.clientY
    hasPointer = true
  }
  function onLeave() {
    hasPointer = false
  }
  // 터치는 누르고 있는 동안만 커서처럼 반응하고, 떼면 부드럽게 돌아온다.
  function onDown(event: PointerEvent) {
    if (event.pointerType !== 'touch') return
    clientX = event.clientX
    clientY = event.clientY
    hasPointer = true
  }
  function onUp(event: PointerEvent) {
    if (event.pointerType === 'touch') hasPointer = false
  }

  function frame(dt: number) {
    const el = canvas.value
    if (!el || !ctx || !scene) return
    elapsed += Math.min(dt, 0.1)
    const a = assembleOf(elapsed)

    // 커서 → 캔버스 좌표. 노드마다 커서 방향으로 기울어 가는 스프링 목표를 정한다.
    if (hasPointer) {
      const rect = el.getBoundingClientRect()
      cursor = [clientX - rect.left, clientY - rect.top]
    } else {
      cursor = null
    }
    const reach = scene.box.size * 0.8
    NODES.forEach((node, i) => {
      const base = toCanvas(scene!.box, node.pos)
      const max = node.kind === 'main' ? 9 : node.kind === 'dot' ? 3.5 : 7
      scene!.springs[i] = springStep(
        scene!.springs[i]!,
        tiltTarget(base, a >= 0.5 ? cursor : null, reach, max),
        dt,
      )
    })

    let shine = -1
    if (shineT >= 0) {
      shineT += dt
      shine = shineT / SHINE_TIME
      if (shine >= 1) {
        shineT = -1
        shine = -1
      }
    }

    // 스크롤 진행도: 섹션 위치에서 구한 목표를 부드럽게 따라간다(튕김 없음). p 만으로 모양이 정해지므로 되감으면 같은 모양으로 돌아온다.
    const target = section.value ? pinnedProgress(section.value, window.innerHeight) : 0
    if (!pReady) {
      p = target
      pReady = true
    } else {
      p += (target - p) * (1 - Math.exp(-Math.min(dt, 0.1) * 10))
      if (Math.abs(target - p) < 0.0005) p = target
    }

    drawScene(ctx, scene, {
      a,
      p,
      time: elapsed,
      pulseTime: elapsed - mainTime,
      shine,
      float: true,
    })
  }

  /** 히어로가 화면 아래로 완전히 빠졌을 때: 시간·스프링·스크롤 진행도를 처음 상태로 되돌린다(눈에 보이지 않는 동안) */
  function restart() {
    elapsed = 0
    pReady = false
    shineT = -1
    const el = canvas.value
    ctx?.clearRect(0, 0, el ? el.width : 0, el ? el.height : 0)
    scene?.springs.forEach((s) => {
      s.x = 0
      s.y = 0
      s.vx = 0
      s.vy = 0
    })
  }

  /** CTA 에 올렸을 때: 조립된 선 전체에 빛이 한 번 스친다. 이미 진행 중이면 무시한다. */
  function shine() {
    if (reduced || shineT >= 0) return
    shineT = 0
  }

  onMounted(() => {
    resize()
    ro = new ResizeObserver(resize)
    if (canvas.value) ro.observe(canvas.value)
    if (reduced) {
      // 글꼴이 늦게 로드될 수 있어 한 번 더 그린다
      void document.fonts?.ready.then(() => {
        resize()
      })
      return
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    // 히어로는 첫 페이지(후크 문장) 아래에 있다. 화면 아래쪽 30% 를 지나 올라올 때부터 재조립 시간이 흐르고,
    // 다시 아래로 완전히 내려가면(스크롤을 후크 쪽으로 되돌리면) 처음 상태로 돌려 올 때마다 재조립이 새로 시작된다.
    io = new IntersectionObserver(([entry]) => (visible = entry!.isIntersecting), {
      rootMargin: '0px 0px -30% 0px',
    })
    if (canvas.value) io.observe(canvas.value)
    stop = subscribeFrame(({ dt }) => {
      if (visible) frame(dt)
      else if (elapsed > 0 && section.value && section.value.getBoundingClientRect().top > 0)
        restart()
    })
  })
  onBeforeUnmount(() => {
    stop?.()
    ro?.disconnect()
    io?.disconnect()
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointerup', onUp)
    document.documentElement.removeEventListener('pointerleave', onLeave)
  })

  return { shine }
}

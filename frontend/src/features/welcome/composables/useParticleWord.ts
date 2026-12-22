import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { particleDissolve } from '../closing/progress'
import { prefersReducedMotion, subscribeFrame } from './useScrollEngine'

// 글자를 입자로 쪼개 그리는 캔버스. 캔버스는 화면 전체를 덮고 글자는 slot 자리에 맞춰 그린다. 글자를 오프스크린 캔버스에 그린 뒤 픽셀을 훑어 입자의 "제자리"로 삼는다.
// 입자마다 스프링으로 제자리에 붙어 있고, 포인터가 가까우면 밀려나고, dissolve(0~1)가 커지면 제각각 흩어져 사라진다.

export interface ParticleWordOptions {
  text: string
  /** 매 프레임 읽는 분해 정도. 0 = 글자 모양, 1 = 완전히 흩어짐. */
  dissolve: () => number
  maxParticles?: number
  fontWeight?: number
}

const INK = '#0b1426'
const ACCENT = '#4361ee'
const DOT_PER_GAP = 1.9 / 3

/** 캔버스 안에서 글자가 놓일 자리(CSS px) */
interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Cloud {
  count: number
  /** 이웃한 입자 사이 거리(CSS px). 점 크기를 여기에 맞춰 큰 화면에서도 글자가 흐려지지 않게 한다. */
  gap: number
  hx: Float32Array
  hy: Float32Array
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  dx: Float32Array
  dy: Float32Array
  phase: Float32Array
  /** 모이기 시작하는 순서(0 = 가장 먼저, 1 = 가장 나중) */
  late: Float32Array
  accent: Uint8Array
}

function sampleText(
  box: Box,
  width: number,
  height: number,
  dpr: number,
  text: string,
  weight: number,
  maxParticles: number,
): Cloud {
  const off = document.createElement('canvas')
  off.width = Math.max(1, Math.floor(box.width * dpr))
  off.height = Math.max(1, Math.floor(box.height * dpr))
  const ctx = off.getContext('2d', { willReadFrequently: true })!
  const family = `${weight} 100px "Jalnan Gothic", "Noto Sans KR", sans-serif`
  ctx.font = family
  // 글자 실제 높이(ascent + descent)로 크기를 정하고 그 가운데를 캔버스 가운데에 맞춘다(글꼴 여백 때문에 위로 쏠리지 않게).
  ctx.textBaseline = 'alphabetic'
  const m100 = ctx.measureText(text)
  const base = m100.width
  const glyphH = (m100.actualBoundingBoxAscent + m100.actualBoundingBoxDescent) / 100 || 1
  const size = Math.min((off.width * 0.9) / (base / 100), (off.height * 0.8) / glyphH)
  ctx.font = `${weight} ${size}px "Jalnan Gothic", "Noto Sans KR", sans-serif`
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  const m = ctx.measureText(text)
  ctx.fillText(
    text,
    off.width / 2,
    off.height / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
  )
  const pixels = ctx.getImageData(0, 0, off.width, off.height).data

  // 입자가 너무 많으면 간격을 넓혀 maxParticles 안에 들어오게 한다.
  // 글자가 작을수록(좁은 화면의 가로 긴 단어) 입자를 촘촘하게 뽑아 획이 끊기지 않게 한다.
  let step = Math.max(2, Math.round(Math.min(3, size / dpr / 40) * dpr))
  let points: number[] = []
  for (let guard = 0; guard < 12; guard += 1) {
    points = []
    for (let y = 0; y < off.height; y += step) {
      for (let x = 0; x < off.width; x += step) {
        if (pixels[(y * off.width + x) * 4 + 3] > 128) points.push(x / dpr, y / dpr)
      }
    }
    if (points.length / 2 <= maxParticles) break
    step += 1
  }

  const count = points.length / 2
  const cloud: Cloud = {
    count,
    gap: step / dpr,
    hx: new Float32Array(count),
    hy: new Float32Array(count),
    x: new Float32Array(count),
    y: new Float32Array(count),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
    dx: new Float32Array(count),
    dy: new Float32Array(count),
    phase: new Float32Array(count),
    late: new Float32Array(count),
    accent: new Uint8Array(count),
  }
  for (let i = 0; i < count; i += 1) {
    cloud.hx[i] = box.x + points[i * 2]
    cloud.hy[i] = box.y + points[i * 2 + 1]
    // 처음에는 캔버스 전체(화면 전체)에 고르게 흩어져 있다가 모여든다.
    cloud.x[i] = Math.random() * width
    cloud.y[i] = Math.random() * height
    cloud.dx[i] = cloud.x[i] - cloud.hx[i]
    cloud.dy[i] = cloud.y[i] - cloud.hy[i]
    cloud.phase[i] = Math.random() * Math.PI * 2
    cloud.late[i] = Math.random()
    cloud.accent[i] = Math.random() < 0.08 ? 1 : 0
  }
  return cloud
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t)
}

export function useParticleWord(
  canvasRef: Ref<HTMLCanvasElement | null>,
  slotRef: Ref<HTMLElement | null>,
  options: ParticleWordOptions,
) {
  let cloud: Cloud | null = null
  let width = 0
  let height = 0
  let dpr = 1
  let isNarrow = false
  let visible = true
  let stopFrame: (() => void) | null = null
  let observer: ResizeObserver | null = null
  let io: IntersectionObserver | null = null
  const pointer = { x: -9999, y: -9999, active: false }
  const reduced = prefersReducedMotion()

  async function build() {
    const canvas = canvasRef.value
    const slot = slotRef.value
    if (!canvas || !slot) return
    const rect = canvas.getBoundingClientRect()
    const at = slot.getBoundingClientRect()
    const box = { x: at.x - rect.x, y: at.y - rect.y, width: at.width, height: at.height }
    width = rect.width
    height = rect.height
    if (!width || !height || !box.width) return
    isNarrow = box.width < 640
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    const weight = options.fontWeight ?? 900
    try {
      await document.fonts.load(`${weight} 100px "Jalnan Gothic"`, options.text)
    } catch {
      // 글꼴을 못 불러와도 대체 글꼴로 계속 그린다.
    }
    cloud = sampleText(
      box,
      width,
      height,
      dpr,
      options.text,
      weight,
      options.maxParticles ?? (isNarrow ? 4200 : 9000),
    )
    if (reduced) draw(0)
  }

  function onPointerMove(event: PointerEvent) {
    const canvas = canvasRef.value
    if (!canvas || event.pointerType === 'touch') return
    const rect = canvas.getBoundingClientRect()
    pointer.x = event.clientX - rect.left
    pointer.y = event.clientY - rect.top
    pointer.active = true
  }

  function onPointerLeave() {
    pointer.active = false
  }

  /** 클릭하면 포인터 주변 입자가 사방으로 튕겨 나간다. */
  function onBurst(event: PointerEvent) {
    const canvas = canvasRef.value
    if (!canvas || !cloud || reduced) return
    const rect = canvas.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    for (let i = 0; i < cloud.count; i += 1) {
      const ox = cloud.x[i] - px
      const oy = cloud.y[i] - py
      const dist = Math.hypot(ox, oy) || 1
      if (dist < 260) {
        const force = (1 - dist / 260) * 34
        cloud.vx[i] += (ox / dist) * force
        cloud.vy[i] += (oy / dist) * force
      }
    }
  }

  function draw(time: number) {
    const canvas = canvasRef.value
    const c = cloud
    if (!canvas || !c) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // 동작 줄이기에서는 프레임 루프가 없어 한 번만 그린다. 흩어진 상태로 굳지 않게 항상 완성된 글자를 그린다.
    const e = reduced ? 0 : easeOutQuad(Math.min(1, Math.max(0, options.dissolve())))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const radius = 120 * Math.max(1, width / 1440)
    for (let i = 0; i < c.count; i += 1) {
      const own = particleDissolve(e, c.late[i])
      const wobble = own * 14
      const tx = c.hx[i] + c.dx[i] * own + Math.sin(time * 0.9 + c.phase[i]) * wobble
      const ty = c.hy[i] + c.dy[i] * own + Math.cos(time * 0.7 + c.phase[i]) * wobble
      if (!reduced) {
        c.vx[i] = (c.vx[i] + (tx - c.x[i]) * 0.055) * 0.84
        c.vy[i] = (c.vy[i] + (ty - c.y[i]) * 0.055) * 0.84
        if (pointer.active && e < 0.6) {
          const ox = c.x[i] - pointer.x
          const oy = c.y[i] - pointer.y
          const d2 = ox * ox + oy * oy
          if (d2 < radius * radius) {
            const d = Math.sqrt(d2) || 1
            const push = Math.pow(1 - d / radius, 2) * 7
            c.vx[i] += (ox / d) * push
            c.vy[i] += (oy / d) * push
          }
        }
        c.x[i] += c.vx[i]
        c.y[i] += c.vy[i]
      } else {
        c.x[i] = tx
        c.y[i] = ty
      }
    }
    const alpha = 1 - e * 0.92
    // 개수 상한 때문에 간격이 넓어지면 점도 같은 비율로 키운다(간격 3px에 점 1.9px).
    const size = Math.max(isNarrow ? 1.5 : 1.9, c.gap * DOT_PER_GAP)
    ctx.globalAlpha = alpha
    ctx.fillStyle = INK
    for (let i = 0; i < c.count; i += 1) if (!c.accent[i]) ctx.fillRect(c.x[i], c.y[i], size, size)
    ctx.fillStyle = ACCENT
    for (let i = 0; i < c.count; i += 1)
      if (c.accent[i]) ctx.fillRect(c.x[i], c.y[i], size + 0.6, size + 0.6)
    ctx.globalAlpha = 1
  }

  onMounted(() => {
    const canvas = canvasRef.value
    const slot = slotRef.value
    if (!canvas || !slot) return
    void build()
    observer = new ResizeObserver(() => void build())
    observer.observe(canvas)
    io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(canvas)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    // 캔버스는 앞 구간까지 덮어 누르기를 통과시키므로 글자 자리에서 듣는다
    slot.addEventListener('pointerleave', onPointerLeave)
    slot.addEventListener('pointerdown', onBurst)
    if (!reduced) {
      stopFrame = subscribeFrame((state) => {
        if (visible) draw(state.time)
      })
    }
  })

  onBeforeUnmount(() => {
    stopFrame?.()
    observer?.disconnect()
    io?.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
    slotRef.value?.removeEventListener('pointerleave', onPointerLeave)
    slotRef.value?.removeEventListener('pointerdown', onBurst)
  })
}

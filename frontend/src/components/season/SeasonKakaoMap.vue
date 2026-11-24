<script setup>
/**
 * 제철 지도의 카카오맵 영역.
 * props.markers: [{ regionId, sido, sigungu, lat, lng, items: [재료명] }]
 * 지역 핀을 누르면 'select'(regionId), 지도 빈 곳은 동작 없음(전국 보기는 부모 버튼).
 * 화면에서 겹치는 핀은 하나로 묶어 '귤 2곳'처럼 보여 주고, 누르면 그 지역들이 보이게 확대한다.
 * (확대·축소할 때마다 다시 묶는다. 전국 보기에서 제주시·서귀포시 귤, 산청·함양 곶감 등이 겹치던 것)
 * SDK를 못 불러오면 'unavailable'(사유) 를 내보내고 부모가 목록으로 대체한다.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadKakaoMaps } from '@/utils/kakaoMap'

const props = defineProps({
  markers: { type: Array, required: true },
  selectedRegionId: { type: Number, default: null },
})
const emit = defineEmits(['select', 'unavailable'])

const KOREA_CENTER = { lat: 36.3, lng: 127.8 }
const KOREA_LEVEL = 13
const MIN_FIT_LEVEL = 10 // 핀이 한두 개일 때 너무 확대되지 않게

const container = ref(null)
let kakao = null
let map = null
let overlays = [] // { regionIds, overlay, el }

// 핀 글자 상자 크기 어림값(px): 글자 0.8rem(12.8px) + 좌우 여백·테두리, 높이는 꼬리 포함
const PIN_CHAR_PX = 13
const PIN_PAD_PX = 24
const PIN_HEIGHT_PX = 32

/** 재료 이름들(중복 포함) → 많이 나온 순서로 중복 없이 */
function rankedItems(items) {
  const count = new Map()
  items.forEach((it) => count.set(it, (count.get(it) ?? 0) + 1))
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a))
}
function labelOf(items) {
  const unique = rankedItems(items)
  return unique.length > 1 ? `${unique[0]} 외 ${unique.length - 1}` : unique[0]
}
/** 묶음에 지역 수 배지를 붙일지: 이름만으로 지역 수를 알 수 없을 때 (재료 상세처럼 핀 이름이 지역명이면 안 붙임) */
function needsCount(members) {
  return members.length > 1 && new Set(members.flatMap((m) => m.items)).size !== members.length
}
function pinWidth(members) {
  const label = labelOf(members.flatMap((m) => m.items))
  const badge = needsCount(members) ? `${members.length}곳`.length * 11 + 14 : 0
  return label.length * PIN_CHAR_PX + PIN_PAD_PX + badge
}

function clearOverlays() {
  overlays.forEach((o) => o.overlay.setMap(null))
  overlays = []
}

/** 지금 확대 단계의 화면 좌표 + 핀 너비 */
function screenPoints(markers) {
  const proj = map.getProjection()
  return markers.map((mk) => {
    const p = proj.containerPointFromCoords(new kakao.maps.LatLng(Number(mk.lat), Number(mk.lng)))
    return { members: [mk], x: p.x, y: p.y, w: pinWidth([mk]) }
  })
}
/** 두 핀 상자가 겹치는지(핀은 좌표 바로 위에 선다). scale: 확대 단계가 하나 넓어질 때마다 화면 거리는 절반 */
function overlaps(a, b, scale = 1) {
  return Math.abs(a.x - b.x) * scale < (a.w + b.w) / 2 + 4 && Math.abs(a.y - b.y) * scale < PIN_HEIGHT_PX
}

/**
 * 지금 확대 단계에서 겹치는 핀을 묶는다.
 * 가장 가까운 겹친 두 핀(또는 묶음)부터 하나씩 합치고, 합친 핀의 글자 폭으로 다시 따져 더 겹치는 게 없을 때 멈춘다.
 * (겹치면 곧바로 다 잇는 방식은 중부 지방 19곳이 핀 하나로 뭉쳐서 바꿈)
 */
function groupMarkers() {
  const groups = screenPoints(props.markers)
  for (;;) {
    let pair = null
    let best = Infinity
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i]
        const b = groups[j]
        if (!overlaps(a, b)) continue
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (d < best) [best, pair] = [d, [i, j]]
      }
    }
    if (!pair) break
    const [a, b] = [groups[pair[0]], groups[pair[1]]]
    const members = [...a.members, ...b.members]
    const n = members.length
    groups.splice(pair[1], 1)
    groups[pair[0]] = {
      members,
      x: (a.x * a.members.length + b.x * b.members.length) / n,
      y: (a.y * a.members.length + b.y * b.members.length) / n,
      w: pinWidth(members),
    }
  }
  return groups.map((g) => g.members)
}

/** 묶음 하나를 핀으로: 한 곳이면 그 지역, 여러 곳이면 '귤 2곳' / '사과 외 2 · 3곳' */
function makePin(members) {
  const items = members.flatMap((m) => m.items)
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'season-pin'
  el.title = members.map((m) => `${m.sido} ${m.sigungu}: ${m.items.join(', ')}`).join('\n')

  if (members.length === 1) {
    el.textContent = labelOf(items)
    el.addEventListener('click', () => emit('select', members[0].regionId))
  } else {
    el.classList.add('is-group')
    el.textContent = labelOf(items)
    if (needsCount(members)) {
      const count = document.createElement('span')
      count.className = 'season-pin__count'
      count.textContent = `${members.length}곳`
      el.append(count)
    }
    el.title += '\n(눌러서 확대)'
    el.addEventListener('click', () => zoomInto(members))
  }

  const lat = members.reduce((s, m) => s + Number(m.lat), 0) / members.length
  const lng = members.reduce((s, m) => s + Number(m.lng), 0) / members.length
  const overlay = new kakao.maps.CustomOverlay({
    position: new kakao.maps.LatLng(lat, lng),
    content: el,
    yAnchor: 1,
    clickable: true,
  })
  overlay.setMap(map)
  overlays.push({ regionIds: members.map((m) => m.regionId), overlay, el })
}

/**
 * 묶음을 누르면 그 지역들이 따로 보이게 확대한다.
 * 딱 맞춰 확대하면 너무 깊이 들어가 주변이 안 보여서, 핀이 서로 안 겹치는 가장 넓은 단계까지 되돌린다.
 */
function zoomInto(members) {
  const before = map.getLevel()
  // 화면 좌표는 확대 전에 잰다 (setBounds 직후에는 화면 좌표가 바로 바뀌지 않음)
  const pts = screenPoints(members)
  const bounds = new kakao.maps.LatLngBounds()
  members.forEach((m) => bounds.extend(new kakao.maps.LatLng(Number(m.lat), Number(m.lng))))
  map.setBounds(bounds, 80, 80, 80, 80)
  const fitted = map.getLevel()
  const anchor = { anchor: map.getCenter() } // setBounds가 묶음 가운데로 옮겨 둠 (LatLngBounds에는 getCenter가 없음)
  if (fitted >= before) {
    map.setLevel(Math.max(1, before - 1), anchor)
    return
  }
  // 단계가 하나 줄 때마다 화면 거리는 두 배. 1.3은 여유
  const apartAt = (level) => {
    const scale = 2 ** (before - level) / 1.3
    return pts.every((a, i) => pts.slice(i + 1).every((b) => !overlaps(a, b, scale)))
  }
  for (let level = before - 1; level > fitted; level--) {
    if (apartAt(level)) {
      map.setLevel(level, anchor)
      return
    }
  }
}

/** 핀을 지금 확대 단계에 맞게 다시 그린다 */
function renderPins() {
  if (!map) return
  clearOverlays()
  groupMarkers().forEach(makePin)
  highlight()
}

function drawMarkers() {
  if (!map) return
  fitView()
  renderPins()
}

function highlight() {
  overlays.forEach((o) => {
    const on = o.regionIds.includes(props.selectedRegionId)
    o.el.classList.toggle('is-selected', on)
    o.overlay.setZIndex(on ? 10 : 1)
  })
}

function fitView() {
  if (!map) return
  const selected = props.markers.find((m) => m.regionId === props.selectedRegionId)
  if (selected) {
    map.panTo(new kakao.maps.LatLng(Number(selected.lat), Number(selected.lng)))
    return
  }
  if (props.markers.length === 0) {
    map.setCenter(new kakao.maps.LatLng(KOREA_CENTER.lat, KOREA_CENTER.lng))
    map.setLevel(KOREA_LEVEL)
    return
  }
  const bounds = new kakao.maps.LatLngBounds()
  props.markers.forEach((m) => bounds.extend(new kakao.maps.LatLng(Number(m.lat), Number(m.lng))))
  map.setBounds(bounds, 40, 40, 40, 40)
  if (map.getLevel() < MIN_FIT_LEVEL) map.setLevel(MIN_FIT_LEVEL)
}

function onResize() {
  if (map) map.relayout()
}

onMounted(async () => {
  try {
    kakao = await loadKakaoMaps()
  } catch (e) {
    emit('unavailable', e.message)
    return
  }
  if (!container.value) return // 불러오는 사이 화면을 떠난 경우
  map = new kakao.maps.Map(container.value, {
    center: new kakao.maps.LatLng(KOREA_CENTER.lat, KOREA_CENTER.lng),
    level: KOREA_LEVEL,
  })
  map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT)
  // 확대 단계가 바뀌면 핀 사이 화면 거리가 달라지므로 다시 묶는다
  kakao.maps.event.addListener(map, 'zoom_changed', renderPins)
  window.addEventListener('resize', onResize)
  drawMarkers()
})

watch(() => props.markers, drawMarkers)
watch(
  () => props.selectedRegionId,
  () => {
    highlight()
    fitView()
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  clearOverlays()
  map = null
})
</script>

<template>
  <div ref="container" class="kakao-map" role="region" aria-label="제철 산지 지도"></div>
</template>

<style scoped>
.kakao-map {
  width: 100%;
  height: 100%;
  min-height: 420px;
  border-radius: 12px;
  overflow: hidden;
}
</style>

<!-- 핀은 카카오맵이 만든 DOM 안에 들어가므로 scoped가 아닌 전역 스타일로 둔다 -->
<style>
.season-pin {
  position: relative;
  margin-bottom: 8px;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: var(--surface);
  color: var(--accent);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.15);
}
.season-pin::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -6px;
  transform: translateX(-50%);
  border: 6px solid transparent;
  border-bottom: 0;
  border-top-color: var(--accent);
}
.season-pin:hover,
.season-pin.is-selected {
  background: var(--accent);
  color: #fff;
}
/* 겹쳐서 묶인 핀: 지역 수를 옆에 */
.season-pin__count {
  margin-left: 0.35rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 0.7rem;
}
.season-pin:hover .season-pin__count,
.season-pin.is-selected .season-pin__count {
  background: #fff;
  color: var(--accent);
}
</style>

<script setup>
/**
 * 제철 지도의 카카오맵 영역.
 * props.markers: [{ regionId, sido, sigungu, lat, lng, items: [재료명] }]
 * 지역 핀을 누르면 'select'(regionId), 지도 빈 곳은 동작 없음(전국 보기는 부모 버튼).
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
let overlays = [] // { regionId, overlay, el }

function pinLabel(mk) {
  return mk.items.length > 1 ? `${mk.items[0]} 외 ${mk.items.length - 1}` : mk.items[0]
}

function clearOverlays() {
  overlays.forEach((o) => o.overlay.setMap(null))
  overlays = []
}

function drawMarkers() {
  if (!map) return
  clearOverlays()
  for (const mk of props.markers) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'season-pin'
    el.title = `${mk.sido} ${mk.sigungu}: ${mk.items.join(', ')}`
    el.textContent = pinLabel(mk)
    el.addEventListener('click', () => emit('select', mk.regionId))

    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(mk.lat), Number(mk.lng)),
      content: el,
      yAnchor: 1,
      clickable: true,
    })
    overlay.setMap(map)
    overlays.push({ regionId: mk.regionId, overlay, el })
  }
  highlight()
  fitView()
}

function highlight() {
  overlays.forEach((o) => {
    const on = o.regionId === props.selectedRegionId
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
</style>

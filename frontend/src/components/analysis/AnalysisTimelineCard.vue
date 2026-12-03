<script setup>
import { computed, ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { holdReasonText, listAnalyses, scoreText } from '@/api/analyses'
import { listExperiments } from '@/api/experiments'
import {
  HISTORY_PAGE_SIZE,
  VISIBLE_POINTS,
  buildTimeline,
  lineSegments,
  readAllPages,
} from '@/api/analysisTimeline'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'

// S-16 "변화 흐름" 카드 (JL10 확장, 방식 A). 직무 하나의 두 축 점수를 분석 기간 끝 날짜 순서로 잇는 선 그래프와 같은 내용의 표.
// 분석 이력(GET /analyses)과 실험 목록(GET /experiments)을 읽어 이 화면에서 계산한다. 새 API·차트 라이브러리는 없다.
// 위쪽 전후 비교와 요청이 따로라서 이 카드가 실패해도 비교는 그대로 보인다.
// 점수 순위·4분면 이름·"좋아졌어요" 같은 평가 문구는 쓰지 않는다. 비주얼은 디자인 담당이 나중에 다듬는다.
const props = defineProps({
  jobRoleId: { type: Number, required: true },
  jobRoleName: { type: String, default: '' },
  experimentId: { type: [Number, String], default: null },
  // 회고 뒤 재분석이 끝나면 값이 바뀐다. 바뀌면 카드도 다시 읽는다.
  afterSnapshotId: { type: Number, default: null },
})

const loading = ref(false)
const error = ref(null)
const analyses = ref([])
const experiments = ref([])
const truncated = ref(false)
const loaded = ref(false)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const [history, experimentRows] = await Promise.all([
      readAllPages((page) => listAnalyses({ page, size: HISTORY_PAGE_SIZE })),
      readAllPages((page) => listExperiments({ page, size: HISTORY_PAGE_SIZE })),
    ])
    if (seq !== requestSeq) return
    analyses.value = history.items
    truncated.value = history.truncated
    experiments.value = experimentRows.items
    loaded.value = true
  } catch (e) {
    if (seq !== requestSeq) return
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  () => [props.jobRoleId, props.experimentId, props.afterSnapshotId],
  (now, before) => {
    // 다른 실험·직무로 바뀌면 이전 결과를 바로 지운다. 재분석 끝(afterSnapshotId 만 바뀜)이면 보던 화면을 둔 채 다시 읽는다.
    if (!before || now[0] !== before[0] || now[1] !== before[1]) {
      loaded.value = false
      analyses.value = []
      experiments.value = []
    }
    load()
  },
  { immediate: true },
)

const timeline = computed(() =>
  buildTimeline({
    analyses: analyses.value,
    experiments: experiments.value,
    jobRoleId: props.jobRoleId,
    currentExperimentId: props.experimentId,
  }),
)
const points = computed(() => timeline.value.points)

// --- 그래프 (SVG, 가로 320 단위 기준으로 그리고 폭에 맞춰 줄어든다) ---
const W = 320
const PAD_L = 30
const PAD_R = 14
const TOP = 10
const BOTTOM = 140
const AXIS_LABEL_Y = 158
const MARKER_Y = 178
const HEIGHT = 190

const xOf = (index) =>
  points.value.length <= 1
    ? (PAD_L + W - PAD_R) / 2
    : PAD_L + (index * (W - PAD_L - PAD_R)) / (points.value.length - 1)
const yOf = (value) => TOP + ((100 - value) / 100) * (BOTTOM - TOP)

const AXES = [
  { key: 'experience', label: '해본 정도', dash: '', shape: 'circle', colorClass: 'is-experience' },
  {
    key: 'preference',
    label: '다시 하고 싶은 정도',
    dash: '5 4',
    shape: 'diamond',
    colorClass: 'is-preference',
  },
]

const series = computed(() =>
  AXES.map((axis) => ({
    ...axis,
    segments: lineSegments(points.value, axis.key)
      .filter((segment) => segment.length > 1)
      .map((segment) => segment.map((p) => `${xOf(p.index)},${yOf(p.value)}`).join(' ')),
    dots: points.value
      .map((point, index) => ({ point, index }))
      .filter(({ point }) => point.line && point[axis.key] !== null)
      .map(({ point, index }) => ({
        key: `${axis.key}-${point.analysisId}`,
        x: xOf(index),
        y: yOf(point[axis.key]),
        hollow: point.status === 'STALE',
      })),
  })),
)

const diamond = (x, y) => `${x},${y - 4.5} ${x + 4.5},${y} ${x},${y + 4.5} ${x - 4.5},${y}`

// 가로 눈금 글자: 점이 많으면 하나 걸러서 단다(전체 값은 표에 있다). 마지막은 항상 단다.
const ticks = computed(() => {
  const n = points.value.length
  const step = n > 6 ? 2 : 1
  return points.value
    .map((point, index) => ({ point, index }))
    .filter(({ index }) => index === n - 1 || (n - 1 - index) % step === 0)
    .map(({ point, index }) => ({
      key: point.analysisId,
      x: xOf(index),
      text: shortDate(point.periodEnd),
    }))
})

// 실험 표시 글자(▲ 시작, ★ 완료). 한 점에 여럿이면 가로로 나란히 둔다. 지금 보는 실험은 크고 진하게.
const markerGlyphs = computed(() =>
  points.value.flatMap((point, index) =>
    point.markers.map((marker, i) => ({
      key: `${point.analysisId}-${marker.experimentId}-${marker.kind}`,
      x: xOf(index) + (i - (point.markers.length - 1) / 2) * 12,
      glyph: marker.kind === 'START' ? '▲' : '★',
      current: marker.current,
    })),
  ),
)

const chartLabel = computed(() => {
  const parts = AXES.map((axis) => {
    const values = points.value.filter((p) => p.line && p[axis.key] !== null)
    if (!values.length) return `${axis.label} 미확인`
    const first = scoreText(values[0][axis.key])
    const last = scoreText(values[values.length - 1][axis.key])
    return `${axis.label} ${first}에서 ${last}`
  })
  return `${props.jobRoleName} ${parts.join(', ')}, ${points.value.length}번 분석. 같은 값이 아래 표에 있어요.`
})

// --- 표 ---
function shortDate(text) {
  return typeof text === 'string' && text.length >= 10 ? text.slice(5, 10).replace('-', '/') : ''
}

function periodText(point) {
  return point.periodStart && point.periodEnd
    ? `${shortDate(point.periodStart)}~${shortDate(point.periodEnd)}`
    : '기간 없음'
}

const STATUS_NOTES = {
  STALE: '그 뒤 기록이 바뀌었어요',
  INVALIDATED: '근거가 지워져서 선에서 뺐어요',
}

function truncate(text, max = 20) {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

const rows = computed(() =>
  points.value.map((point) => ({
    point,
    period: periodText(point),
    experience: scoreText(point.experience),
    preference: scoreText(point.preference),
    statusNote: STATUS_NOTES[point.status] ?? '',
    hold:
      point.experience === null || point.preference === null
        ? holdReasonText(point.holdReason)
        : '',
    markers: point.markers.map((marker) => ({
      ...marker,
      key: `${marker.experimentId}-${marker.kind}`,
      label: marker.kind === 'START' ? '실험 시작' : '실험 완료',
      name: truncate(marker.task) || `실험 ${marker.experimentId}`,
    })),
  })),
)
</script>

<template>
  <BaseCard :title="`${jobRoleName || '직무'} 변화 흐름`">
    <div v-if="loading && !loaded" class="state" role="status">
      <BaseSpinner />
      <span class="muted">변화 흐름을 불러오는 중이에요.</span>
    </div>

    <div v-else-if="error && !loaded" class="state" role="alert">
      <p class="state__error">{{ error.message || '변화 흐름을 불러오지 못했어요.' }}</p>
      <p v-if="error.requestId" class="muted state__id">문의 번호 {{ error.requestId }}</p>
      <BaseButton variant="secondary" :loading="loading" @click="load">다시 불러오기</BaseButton>
    </div>

    <p v-else-if="loaded && !points.length" class="muted">
      아직 이어서 볼 분석이 없어요. 이 직무가 들어간 분석이 쌓이면 흐름이 보여요.
    </p>

    <template v-else-if="loaded">
      <p class="range muted">
        최근 {{ points.length }}번의 분석 · 가로는 분석 기간의 끝 날짜 순서예요.
      </p>

      <p v-if="error" class="notice" role="alert">
        다시 불러오지 못해서 이전에 불러온 내용을 보여 드려요.
        <BaseButton size="sm" variant="secondary" :loading="loading" @click="load">
          다시 불러오기
        </BaseButton>
      </p>

      <p v-if="timeline.plotted < 2" class="notice" role="status">
        {{
          timeline.plotted === 1
            ? '분석이 2번 이상 쌓이면 흐름이 보여요.'
            : '아직 이어서 볼 점수가 없어요.'
        }}
      </p>

      <div v-if="timeline.plotted >= 1" class="chart">
        <svg
          class="chart__svg"
          :viewBox="`0 0 ${W} ${HEIGHT}`"
          role="img"
          :aria-label="chartLabel"
          focusable="false"
        >
          <g class="grid" aria-hidden="true">
            <template v-for="level in [0, 50, 100]" :key="level">
              <line
                :x1="PAD_L"
                :x2="W - PAD_R"
                :y1="yOf(level)"
                :y2="yOf(level)"
                :class="{ grid__mid: level === 50 }"
              />
              <text :x="PAD_L - 5" :y="yOf(level) + 3" text-anchor="end" class="axis-text">
                {{ level }}
              </text>
            </template>
          </g>

          <g aria-hidden="true">
            <text
              v-for="tick in ticks"
              :key="tick.key"
              :x="tick.x"
              :y="AXIS_LABEL_Y"
              text-anchor="middle"
              class="axis-text"
            >
              {{ tick.text }}
            </text>
          </g>

          <g v-for="axis in series" :key="axis.key" :class="axis.colorClass" aria-hidden="true">
            <polyline
              v-for="(segment, i) in axis.segments"
              :key="i"
              :points="segment"
              fill="none"
              class="line"
              :stroke-dasharray="axis.dash || undefined"
            />
            <template v-for="dot in axis.dots" :key="dot.key">
              <circle
                v-if="axis.shape === 'circle'"
                :cx="dot.x"
                :cy="dot.y"
                r="3.5"
                class="dot"
                :class="{ 'dot--hollow': dot.hollow }"
              />
              <polygon
                v-else
                :points="diamond(dot.x, dot.y)"
                class="dot"
                :class="{ 'dot--hollow': dot.hollow }"
              />
            </template>
          </g>

          <g aria-hidden="true">
            <text
              v-for="m in markerGlyphs"
              :key="m.key"
              :x="m.x"
              :y="MARKER_Y"
              text-anchor="middle"
              class="marker"
              :class="{ 'marker--current': m.current }"
            >
              {{ m.glyph }}
            </text>
          </g>
        </svg>

        <ul class="legend" aria-label="그래프 보는 법">
          <li><span class="legend__sym is-experience">●</span> 해본 정도 (실선)</li>
          <li><span class="legend__sym is-preference">◆</span> 다시 하고 싶은 정도 (점선)</li>
          <li><span class="legend__sym">○ ◇</span> 속이 빈 점: 그 뒤 기록이 바뀌었어요</li>
          <li>
            <span class="legend__sym">▲</span> 실험 시작 <span class="legend__sym">★</span> 실험 완료
          </li>
        </ul>
      </div>

      <p v-if="timeline.periodsDiffer" class="notice" role="note">
        분석 기간이 달라서 점수를 단순히 견주기 어려울 수 있어요.
      </p>

      <table class="table">
        <caption class="sr-only">
          {{
            jobRoleName
          }}
          분석별 점수
        </caption>
        <thead>
          <tr>
            <th scope="col">분석 기간</th>
            <th scope="col">해본 정도</th>
            <th scope="col">다시 하고 싶은 정도</th>
            <th scope="col">표시</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.point.analysisId">
            <th scope="row" data-label="분석 기간">{{ row.period }}</th>
            <td data-label="해본 정도" :class="{ muted: row.point.experience === null }">
              {{ row.experience }}
            </td>
            <td data-label="다시 하고 싶은 정도" :class="{ muted: row.point.preference === null }">
              {{ row.preference }}
            </td>
            <td data-label="표시" class="table__notes">
              <div class="notes">
                <span v-for="m in row.markers" :key="m.key" class="note">
                  <strong v-if="m.current">이 실험 {{ m.label.replace('실험 ', '') }}</strong>
                  <template v-else>
                    {{ m.label }}:
                    <RouterLink :to="{ name: 'ExperimentDetail', params: { id: m.experimentId } }">
                      {{ m.name }}
                    </RouterLink>
                    <RouterLink
                      v-if="m.kind === 'COMPLETE'"
                      :to="{ name: 'ExperimentCompare', params: { id: m.experimentId } }"
                    >
                      전후 비교
                    </RouterLink>
                  </template>
                </span>
                <span v-if="row.statusNote" class="note note--status">{{ row.statusNote }}</span>
                <span v-if="row.hold" class="note muted">미확인: {{ row.hold }}</span>
                <span v-if="!row.markers.length && !row.statusNote && !row.hold" class="muted">
                  -
                </span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <p v-if="timeline.hiddenCount > 0" class="muted foot">
        더 오래된 분석 {{ timeline.hiddenCount }}건은 보이지 않아요. 최근 {{ VISIBLE_POINTS }}번만
        보여 드려요.
      </p>
      <p v-if="truncated" class="muted foot">
        분석이 많아서 가장 오래된 일부는 불러오지 못했어요.
      </p>
    </template>
  </BaseCard>
</template>

<style scoped>
.muted {
  color: var(--color-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-6) var(--space-4);
  text-align: center;
}

.state__error {
  color: var(--color-danger-600);
}

.state__id {
  font-size: var(--font-size-sm);
}

.range {
  margin-bottom: var(--space-3);
  font-size: var(--font-size-sm);
}

.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin: var(--space-3) 0;
  padding: var(--space-2) var(--space-3);
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
}

.chart {
  margin-bottom: var(--space-3);
}

.chart__svg {
  display: block;
  width: 100%;
  max-width: 440px;
  height: auto;
  margin-inline: auto;
}

.axis-text {
  font-size: 9px;
  fill: var(--color-text-muted);
}

.grid line {
  stroke: var(--color-border);
  stroke-width: 1;
}

.grid .grid__mid {
  stroke-dasharray: 2 3;
  stroke: var(--color-border-strong);
}

.is-experience {
  --series: var(--color-primary-600);
}

.is-preference {
  --series: var(--color-success-600);
}

.line {
  stroke: var(--series);
  stroke-width: 2;
}

.dot {
  fill: var(--series);
  stroke: var(--series);
  stroke-width: 1.5;
}

.dot--hollow {
  fill: var(--color-surface);
}

.marker {
  font-size: 10px;
  fill: var(--color-neutral-500);
}

.marker--current {
  font-size: 14px;
  font-weight: var(--font-weight-bold, bold);
  fill: var(--color-neutral-900);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin: var(--space-2) 0 0;
  padding: 0;
  list-style: none;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.legend__sym {
  color: var(--color-neutral-700);
}

.legend__sym.is-experience {
  color: var(--color-primary-600);
}

.legend__sym.is-preference {
  color: var(--color-success-600);
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.table th,
.table td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}

.table thead th {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.table tbody th {
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
}

.table__notes {
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.note {
  display: block;
}

.note a + a {
  margin-left: var(--space-2);
}

.note--status {
  color: var(--color-warning-600);
}

.foot {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
}

@media (max-width: 560px) {
  .table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .table,
  .table tbody,
  .table tr,
  .table th,
  .table td {
    display: block;
    width: 100%;
  }

  .table tr {
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border);
  }

  .table th,
  .table td {
    display: flex;
    gap: var(--space-3);
    padding: var(--space-1) 0;
    border-bottom: 0;
  }

  .table th[data-label]::before,
  .table td[data-label]::before {
    content: attr(data-label);
    flex: 0 0 8em;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-regular, normal);
    color: var(--color-text-muted);
  }

  .notes {
    flex: 1 1 auto;
    min-width: 0;
  }
}
</style>

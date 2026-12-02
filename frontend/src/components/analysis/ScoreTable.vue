<script setup>
import { holdReasonText, scoreText } from '@/api/analyses'
import BaseButton from '@/components/base/BaseButton.vue'
import QuadrantBadge from './QuadrantBadge.vue'

// S-10 표 보기: 직무 · 해본 정도 · 다시 하고 싶은 정도 · 근거 수 · 보류 이유.
// 좁은 화면(640px 이하)에서는 한 줄이 카드 하나로 바뀌고, 칸 이름은 data-label 로 붙인다.
defineProps({
  scores: { type: Array, required: true },
  selectedId: { type: Number, default: null },
})

defineEmits(['select'])
</script>

<template>
  <table class="table">
    <caption class="sr-only">
      직무별 분석 점수
    </caption>
    <thead>
      <tr>
        <th scope="col">직무</th>
        <th scope="col">구분</th>
        <th scope="col">해본 정도</th>
        <th scope="col">다시 하고 싶은 정도</th>
        <th scope="col">근거 수</th>
        <th scope="col">보류 이유</th>
        <th scope="col"><span class="sr-only">근거 보기</span></th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="score in scores"
        :key="score.jobRoleId"
        :class="{ 'is-selected': score.jobRoleId === selectedId }"
      >
        <th scope="row" class="table__role" data-label="직무">
          <RouterLink :to="{ name: 'JobDetail', params: { id: score.jobRoleId } }">
            {{ score.jobRoleName }}
          </RouterLink>
        </th>
        <td data-label="구분"><QuadrantBadge :quadrant="score.quadrant" /></td>
        <td data-label="해본 정도" :class="{ 'is-unknown': score.experienceScore === null }">
          {{ scoreText(score.experienceScore) }}
        </td>
        <td
          data-label="다시 하고 싶은 정도"
          :class="{ 'is-unknown': score.preferenceScore === null }"
        >
          {{ scoreText(score.preferenceScore) }}
        </td>
        <td data-label="근거 수">{{ score.evidenceCount }}건</td>
        <td data-label="보류 이유" class="table__hold">
          {{ holdReasonText(score.holdReason) || '-' }}
        </td>
        <td class="table__action">
          <BaseButton
            size="sm"
            variant="secondary"
            :aria-label="`${score.jobRoleName} 근거 보기`"
            @click="$emit('select', score.jobRoleId)"
          >
            근거 보기
          </BaseButton>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.table th,
.table td {
  padding: var(--space-3);
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}

.table thead th {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
  white-space: nowrap;
}

.table__role {
  font-weight: var(--font-weight-medium);
}

.table__hold {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.is-unknown {
  color: var(--color-text-muted);
}

.is-selected {
  background: var(--color-primary-50);
}

@media (max-width: 640px) {
  .table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .table,
  .table tbody {
    display: block;
  }

  .table tr {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    margin-bottom: var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .table tr.is-selected {
    background: var(--color-primary-50);
    border-color: var(--color-primary-500);
  }

  .table th,
  .table td {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: 0;
    border-bottom: 0;
    text-align: right;
  }

  .table td::before,
  .table th[data-label]::before {
    flex: none;
    content: attr(data-label);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-regular);
    color: var(--color-text-muted);
    text-align: left;
  }

  .table__action {
    justify-content: flex-end;
  }
}
</style>

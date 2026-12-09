<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import type { HomeExperiment } from '@/types/home'
import HomeRow from './HomeRow.vue'

// 홈 아래쪽 보조 카드(Figma 에 없어 임시 제작): "시작 전 실험"(kind=planned, 실험 상세로 이동)과 "회고할 실험"(kind=retro, 회고 쓰기로 이동).
// 시작한(진행 중) 실험은 회고를 쓰면 끝나므로 "회고할 실험"에만 보인다. 그래서 앞 카드의 이름은 "시작 전 실험"이다.
interface Props {
  kind: 'planned' | 'retro'
  items: HomeExperiment[]
}

const { kind } = defineProps<Props>()
const router = useRouter()
const title = kind === 'planned' ? '시작 전 실험' : '회고할 실험'
const routeName = kind === 'planned' ? 'ExperimentDetail' : 'ExperimentRetro'
</script>

<template>
  <BaseCard radius="lg" :title="title">
    <ul v-if="items.length" class="flex flex-col gap-3">
      <HomeRow
        v-for="item in items"
        :key="item.id"
        :to="{ name: routeName, params: { id: String(item.id) } }"
      >
        <template #meta>
          <ExperimentStatusBadge :status="item.status" />
          <span v-if="item.jobRoleName">{{ item.jobRoleName }}</span>
          <span v-if="kind === 'planned' && item.budgetMinutes">· {{ item.budgetMinutes }}분</span>
        </template>
        {{ item.task }}
        <template v-if="kind === 'retro'" #hint>회고 쓰기</template>
      </HomeRow>
    </ul>
    <BaseEmpty v-else-if="kind === 'planned'" message="시작 전 실험이 없어요.">
      <BaseButton @click="router.push({ name: 'ExperimentProposal' })">AI 제안 받기</BaseButton>
    </BaseEmpty>
    <p v-else class="text-sm text-ink-muted">회고할 실험이 없어요.</p>
  </BaseCard>
</template>

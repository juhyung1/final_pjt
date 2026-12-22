<script setup lang="ts">
import { computed } from 'vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import { liveRequirementSections } from '@/features/posting/liveDetail'
import type { LivePostingDetail } from '@/types/posting'
import LiveTextCards from './LiveTextCards.vue'

// 실시간 공공기관 공고 상세의 "지원 요건" 탭: 공고에 적힌 학력·지원 자격·우대 사항·결격 사유를 원문 그대로 보여 준다.
// 요구 역량이나 기술을 뽑아내지 않고, 빈 항목은 만들지 않는다.
interface Props {
  posting: LivePostingDetail
}

const { posting } = defineProps<Props>()

const sections = computed(() => liveRequirementSections(posting))
</script>

<template>
  <div class="flex flex-col gap-4">
    <LiveTextCards :sections="sections" />
    <BaseEmpty
      v-if="!sections.length"
      message="등록된 지원 요건이 없어요. 원문 보기에서 확인해 주세요."
    />
  </div>
</template>

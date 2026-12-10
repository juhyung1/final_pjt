<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { experienceFromExperimentLink } from '@/utils/experimentToExperience'

// 실험 회고·전후 비교(S-15·S-16)에서 이 실험을 경험 기록(S-07)으로 옮기는 버튼과 한 줄 안내.
// 실험은 분석에 쓰이지 않고 경험·체크인만 쓰여서, 기록해야 다음 비교에 반영된다.
interface Props {
  experimentId: number | string
  block?: boolean
}

const { block = false } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <BaseButton variant="secondary" :block="block" :to="experienceFromExperimentLink(experimentId)">
      이 실험을 경험으로 기록하기
    </BaseButton>
    <p class="m-0 text-xs text-ink-muted">실험한 내용을 경험으로 기록해야 분석에 반영돼요.</p>
  </div>
</template>

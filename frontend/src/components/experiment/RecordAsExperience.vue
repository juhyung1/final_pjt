<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { experienceFromExperimentLink } from '@/utils/experimentToExperience'

// 실험 회고·전후 비교(S-15·S-16)에서 이 실험을 경험 기록(S-07)으로 옮기는 버튼과 한 줄 안내.
// 실험은 분석에 쓰이지 않고 경험·체크아웃만 쓰여서, 기록해야 직무 분석에 반영된다(기록 뒤 돌아오면 전후 비교의 "후"도 다시 만들어진다).
interface Props {
  experimentId: number | string
  block?: boolean
  /** 버튼 아래 한 줄 안내. 기본은 회고 화면용이고, 전후 비교 화면은 "후"가 다시 만들어진다는 말을 더해 따로 넘긴다 */
  hint?: string
}

const { block = false, hint = '실험한 내용을 경험으로 기록해야 분석에 반영돼요.' } =
  defineProps<Props>()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <BaseButton variant="secondary" :block="block" :to="experienceFromExperimentLink(experimentId)">
      이 실험을 경험으로 기록하기
    </BaseButton>
    <p class="m-0 text-xs text-ink-muted">{{ hint }}</p>
  </div>
</template>

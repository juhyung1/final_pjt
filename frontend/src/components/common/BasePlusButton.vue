<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import BaseButton from './BaseButton.vue'
import BaseIcon from './BaseIcon.vue'
import BaseTooltip from './BaseTooltip.vue'

// 새로 쓰기·만들기 버튼. 화면에는 "+"만 보인다(12/23 사용자 결정: "+" 뒤에 글을 넣지 않는다).
// label 은 낭독기가 읽는 이름이고, 마우스를 올리거나 키보드로 고르면 같은 글이 말풍선으로 뜬다.
// "+"만으로 뜻을 알기 어려운 자리(빈 화면의 "첫 경험 기록하기")에는 이 버튼 대신 글만 있는 BaseButton 을 쓴다.
interface Props {
  label: string
  size?: 'sm' | 'md'
  to?: RouteLocationRaw
  loading?: boolean
  loadingText?: string
  /** 화면의 주된 동작이 아닐 때(문항 줄 끝의 추가) 옅은 테두리로 그린다 */
  quiet?: boolean
}

defineOptions({ inheritAttrs: false })
const {
  label,
  size = 'md',
  to = undefined,
  loading = false,
  loadingText = undefined,
  quiet = false,
} = defineProps<Props>()
</script>

<template>
  <BaseTooltip :text="label">
    <BaseButton
      v-bind="$attrs"
      icon-only
      :variant="quiet ? 'secondary' : 'primary'"
      :size="size"
      :to="to"
      :loading="loading"
      :loading-text="loadingText"
      :aria-label="label"
    >
      <BaseIcon name="plus" :size="size === 'sm' ? 16 : 20" />
    </BaseButton>
  </BaseTooltip>
</template>

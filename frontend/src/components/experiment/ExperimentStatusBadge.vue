<script setup lang="ts">
import { computed } from 'vue'
import { statusInfo } from '@/api/experiments'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { experimentLook } from '@/utils/statusMark'

// 실험 상태(계획·진행 중·완료·중단). 모양과 글자로 구분한다. 실험 화면은 모두 이 부품을 쓴다.
interface Props {
  status: string
  size?: 'sm' | 'md'
}

const { status, size = 'sm' } = defineProps<Props>()

const info = computed(() => statusInfo(status))
</script>

<template>
  <BaseStatus v-bind="experimentLook(status)" :size="size">{{ info.label }}</BaseStatus>
</template>

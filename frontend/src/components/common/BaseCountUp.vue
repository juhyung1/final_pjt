<script setup lang="ts">
import { useCountUp } from '@/composables/useCountUp'

// 숫자 하나를 0 에서 값까지 짧게(400ms) 올려 보여 준다. 움직임 줄이기 설정이면 바로 최종 값이다.
interface Props {
  value: number
}

const { value } = defineProps<Props>()
const shown = useCountUp(() => value)
</script>

<template>
  <span>{{ shown }}</span>
</template>

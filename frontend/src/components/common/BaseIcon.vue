<script setup lang="ts">
import { computed } from 'vue'
import { ICONS, type IconName } from '@/utils/icons'

// Figma 컴포넌트 세트의 아이콘(utils/icons.ts). 선 색은 글자색(currentColor)을 따른다. 장식이면 aria-hidden, 뜻이 있으면 label 을 준다.
interface Props {
  name: IconName
  label?: string
}

const { name, label = '' } = defineProps<Props>()
const icon = computed(() => ICONS[name])
</script>

<template>
  <svg
    :width="icon.size"
    :height="icon.size"
    :viewBox="`0 0 ${icon.size} ${icon.size}`"
    fill="none"
    stroke="currentColor"
    :stroke-width="icon.strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : true"
    class="shrink-0"
  >
    <template v-for="(shape, i) in icon.shapes" :key="i">
      <path
        v-if="shape.kind === 'path'"
        :d="shape.d"
        pathLength="1"
        :fill="shape.fill ? 'currentColor' : 'none'"
        :stroke="shape.fill ? 'none' : undefined"
      />
      <circle v-else :cx="shape.cx" :cy="shape.cy" :r="shape.r" />
    </template>
  </svg>
</template>

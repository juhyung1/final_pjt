<script setup lang="ts">
// 공유 링크의 버튼을 한 줄로 이어 붙이는 띠. 바깥 테두리 하나에 사이는 얇은 선이다.
interface Props {
  label: string
}

defineProps<Props>()
</script>

<template>
  <div
    role="group"
    :aria-label="label"
    class="inline-flex w-fit divide-x divide-line rounded-md border border-line bg-surface"
  >
    <slot />
  </div>
</template>

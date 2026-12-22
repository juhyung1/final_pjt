<script setup lang="ts">
// 시연용 가짜 마우스 커서. 좌표는 목업 본문(MockWindow 의 .fm-body) 안의 px 이다.
defineProps<{ x: number; y: number; click?: boolean }>()
</script>

<template>
  <span
    class="fm-cursor"
    :class="{ 'is-click': click }"
    :style="{ transform: `translate(${x}px, ${y}px)` }"
  >
    <svg width="16" height="20" viewBox="0 0 16 20" fill="none">
      <path
        d="M2 1.5v14l3.6-3.4 2.6 5.9 2.3-1-2.6-5.7H14z"
        fill="#112239"
        stroke="#fff"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
    </svg>
    <i class="fm-cursor__ring"></i>
  </span>
</template>

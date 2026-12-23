<script setup lang="ts">
// 파비콘(public/favicon.svg)에서 바탕 사각형만 뺀 핏루트 표시. 장식이라 이름은 감싸는 버튼이 갖는다.
</script>

<template>
  <!-- viewBox 는 그림에 딱 맞게 잘라 작은 칸에서도 크게 보이게 한다 -->
  <svg viewBox="16 10 32 44" fill="none" aria-hidden="true" stroke-width="6.92">
    <path
      class="stroke-ink"
      d="M24.44 48.54V23.46C24.44 19.06 28.04 15.46 32.44 15.46H37.64"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      class="stroke-primary-600"
      d="M24.44 42.4C24.44 35.2 28.44 30.8 38.04 30.8"
      stroke-linecap="round"
    />
    <circle class="fill-primary-600" cx="38.04" cy="30.8" r="4.99" />
  </svg>
</template>

<script setup lang="ts">
import symbol from '@/assets/brand/fitroute-symbol.svg'

// S-01 왼쪽 브랜드 면(Figma "로그인 브랜드 면" 580×700, 바탕 ink): 심볼 + fitroute 글자, 큰 제목, 안내 한 줄.
// 데스크톱(1024 이상)에서만 보인다.
</script>

<template>
  <aside class="hidden h-175 w-145 shrink-0 flex-col bg-ink pt-10.5 pl-11.25 lg:flex">
    <div class="flex items-center gap-2">
      <img :src="symbol" alt="" width="27" height="27" class="block size-6.75" />
      <p class="font-heading text-xl text-white">fitroute</p>
    </div>
    <h2 class="mt-33 max-w-120 font-heading text-hero-xl text-white">
      기록을 다음에도<br />이어 보세요
    </h2>
    <p class="mt-10.5 max-w-97.5 pl-0.75 text-title-sm text-ink-on">
      로그인하면 경험과 실험 기록을 내 계정에서 계속 확인할 수 있어요.
    </p>
  </aside>
</template>

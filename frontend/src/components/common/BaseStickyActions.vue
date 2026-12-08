<script setup lang="ts">
// 긴 폼의 제출 버튼 줄. 모바일(768 미만)에서는 화면 아래에 붙어 따라오고(바탕 surface + 위 테두리 + 아이폰 홈 막대 여백),
// 데스크톱에서는 그냥 폼 끝에 놓인다. 화면 흐름 안의 sticky 라서 본문을 가리지 않고 폼이 끝나면 제자리에 놓인다.
// 이 줄이 있는 화면은 라우트 meta.stickyBar 를 켜서 하단 탭바를 숨긴다(AppLayout).
</script>

<template>
  <div
    class="flex justify-end gap-2 max-md:sticky max-md:bottom-0 max-md:z-header max-md:border-t max-md:border-line max-md:bg-surface max-md:pt-3 max-md:pb-safe-bar"
  >
    <slot />
  </div>
</template>

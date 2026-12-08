<script setup lang="ts">
// 아이콘이 바뀔 때 이전 아이콘은 투명해지며 .9 배로 줄고 새 아이콘은 .9 배에서 커지며 나타난다(150ms, 회전 없음).
// 비밀번호 보기/숨기기, 복사→체크, 햄버거→닫기처럼 같은 자리에서 모양만 바뀌는 곳에 쓴다.
// state 가 바뀔 때마다 슬롯 내용을 새 요소로 바꿔 그린다. 두 아이콘은 같은 칸에 겹친다.
interface Props {
  state: string | number | boolean
}

defineProps<Props>()
</script>

<template>
  <span class="inline-grid">
    <Transition name="icon-swap">
      <span :key="String(state)" class="col-start-1 row-start-1 inline-flex items-center">
        <slot />
      </span>
    </Transition>
  </span>
</template>

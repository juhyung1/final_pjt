<script setup lang="ts">
// 숫자가 바뀔 때 이전 값은 위로 4px 올라가며 사라지고 새 값은 아래 4px 에서 올라온다(150ms, main.css 의 roll-* 전환).
// 처음 그릴 때는 움직이지 않는다. 두 값이 같은 칸에 겹쳐 있어 폭이 튀지 않고, 스크린 리더에는 현재 값만 읽힌다.
interface Props {
  value: number | string
}

defineProps<Props>()
</script>

<template>
  <span class="inline-grid">
    <span class="sr-only">{{ value }}</span>
    <Transition name="roll">
      <span :key="value" class="col-start-1 row-start-1 text-center" aria-hidden="true">
        {{ value }}
      </span>
    </Transition>
  </span>
</template>

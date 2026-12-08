<script setup lang="ts">
// 접었다 펴는 영역. 높이를 직접 재지 않고 grid-template-rows 를 0fr ↔ 1fr 로 바꿔 200ms 에 부드럽게 열고 닫는다
// (main.css 의 collapse-open·collapse-closed). 닫힌 동안은 inert 로 두어 키보드 초점과 낭독기에서 빠진다.
// 버튼의 aria-expanded·aria-controls 는 호출하는 쪽이 맡고, id 는 안쪽 상자에 붙는다.
// 닫혔을 때 부모의 flex gap 이 남지 않게 호출하는 쪽에서 class="-mt-N"(gap 만큼), 슬롯 첫 요소에 pt-N 을 준다.
interface Props {
  open: boolean
  id?: string
}

defineProps<Props>()
</script>

<template>
  <div :class="open ? 'collapse-open' : 'collapse-closed'">
    <div :id="id" class="min-h-0 overflow-hidden" :inert="!open || undefined">
      <slot />
    </div>
  </div>
</template>

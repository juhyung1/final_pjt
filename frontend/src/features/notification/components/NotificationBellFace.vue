<script setup lang="ts">
import { cn } from '@/utils/cn'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'

// 벨 버튼 안의 그림: 퍼지는 고리 · 종 · 안 읽은 수 배지. 움직임은 popKey 를 바꿔 요소를 새로 그려 다시 시작한다.
interface Props {
  badge: string
  popKey: number
  isRinging: boolean
}

defineProps<Props>()
</script>

<template>
  <!-- 퍼지는 원: 누르기를 막지 않고 자리를 차지하지 않는다. -->
  <span
    v-if="isRinging"
    :key="`halo-${popKey}`"
    class="pointer-events-none absolute inset-0 animate-bell-halo rounded-full border-2 border-danger-600 opacity-0 motion-reduce:hidden"
    aria-hidden="true"
  />
  <BaseIcon
    :key="`bell-${popKey}`"
    name="bell"
    :class="isRinging && 'animate-bell-shake motion-reduce:animate-none'"
  />
  <!-- 배지는 처음 나타날 때만 살짝 커지고, 숫자가 바뀔 때는 숫자만 위로 굴러 바뀐다(BaseNumberRoll) -->
  <Transition enter-active-class="animate-pop">
    <span
      v-if="badge"
      class="absolute isolate top-0.5 left-5.5 flex h-4.5 min-w-4.5 items-center justify-center border-2 border-transparent px-1.25 font-component text-micro leading-none font-semibold text-white"
      aria-hidden="true"
    >
      <!-- 색 바탕을 따로 두어, 숫자 굴림은 그대로 두고 바탕만 다시 크게 부풀린다. -->
      <span
        :key="`badge-${popKey}`"
        :class="
          cn(
            'absolute -inset-0.5 -z-10 rounded-full border-2 border-white bg-danger-600',
            isRinging && 'animate-badge-bounce motion-reduce:animate-none',
          )
        "
      />
      <BaseNumberRoll :value="badge" />
      <span
        v-if="isRinging"
        :key="`pulse-${popKey}`"
        class="pointer-events-none absolute inset-0 -z-20 animate-badge-pulse rounded-full bg-danger-600 motion-reduce:hidden"
      />
    </span>
  </Transition>
</template>

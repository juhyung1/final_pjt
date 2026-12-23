<script setup lang="ts">
// 자리 표시(스켈레톤)에서 실제 내용으로 바뀔 때 갑자기 튀지 않게 한다. 자리 표시가 먼저 사라지고(150) 내용이 나타난다(200).
// loading 이 true 인 동안 skeleton 슬롯을, 아니면 기본 슬롯(오류·빈 상태·내용)을 보인다. 바깥쪽 상자의 간격 클래스는
// class 로 넘기면 두 슬롯 상자에 똑같이 붙는다(부모의 flex gap 을 그대로 이어 가려고).
// 이미 불러온 내용을 다시 불러올 때는 호출하는 쪽이 loading 을 false 로 두므로(`loading && !data`) 깜빡이지 않는다.
// 화면 이동 전환(useViewTransition)이 도는 동안에는 바로 바꾼다. 브라우저가 화면을 멈춰 둔 사이에는 CSS 전환이 끝나지 않아 내용이 나오지 못한다.
import { isViewTransitioning } from '@/composables/useViewTransition'

interface Props {
  loading: boolean
}

defineOptions({ inheritAttrs: false })
defineProps<Props>()
</script>

<template>
  <Transition name="fade" mode="out-in" :css="!isViewTransitioning">
    <div v-if="loading" key="skeleton" v-bind="$attrs"><slot name="skeleton" /></div>
    <div v-else key="content" v-bind="$attrs"><slot /></div>
  </Transition>
</template>

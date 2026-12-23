<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import { useLabTab } from '@/features/challenge/composables/useLabTab'
import { LAB_TABS } from '@/features/challenge/labTabs'
import ChallengeListView from '@/views/challenge/ChallengeListView.vue'
import ExperimentListView from './ExperimentListView.vue'

// 실험실: 내 실험(S-13)·챌린지(S-26)가 같이 쓰는 화면. 두 라우트의 컴포넌트가 같아서 탭을 오가도 화면 전환 없이
// 제목 자리·실험실 탭은 제자리에 있고 아래 내용만 바뀐다.
const { current, tab, selectTab } = useLabTab()
const experimentList = useTemplateRef('experimentList')

// 탭과 필터(주소의 쿼리)를 바꾸는 동안 스크롤 자리를 지킨다
const route = useRoute()
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => route.fullPath)
</script>

<template>
  <div ref="screen" class="relative flex flex-col gap-7 pb-2" :style="holdStyle">
    <BasePageHeader :key="tab" :title="current.label" />
    <!-- 넓은 화면에서는 직접 작성 버튼을 상태 탭 줄 오른쪽 끝에 탭 글자와 가운데를 맞춰 놓고(줄여서 아래 선에 닿지 않게 한다), 좁은 화면에서는 실험실 탭과 한 줄에 둔다.
         버튼이 있든 없든 아래 내용의 자리가 같다. -->
    <div
      class="flex min-h-11 items-center justify-between gap-3 min-[1100px]:absolute min-[1100px]:top-0 min-[1100px]:right-0 min-[1100px]:z-10 min-[1100px]:h-11.5 min-[1100px]:min-h-0"
    >
      <BaseSegmentedControl
        class="min-w-0 self-center min-[1100px]:hidden"
        :options="LAB_TABS"
        :model-value="tab"
        label="실험실"
        @select="selectTab"
      />
      <div v-if="tab === 'experiments'" class="shrink-0" data-tour="page-actions">
        <BasePlusButton
          label="직접 작성하기"
          class="min-[1100px]:size-8.5"
          data-tour="experiment-actions"
          @click="experimentList?.openForm()"
        />
      </div>
    </div>

    <ExperimentListView v-if="tab === 'experiments'" ref="experimentList" />
    <ChallengeListView v-else />
  </div>
</template>

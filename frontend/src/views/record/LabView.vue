<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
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
  <div ref="screen" class="flex flex-col gap-7 pb-2" :style="holdStyle">
    <!-- 직접 작성 버튼은 제목 블록 위에 겹쳐 놓는다: 버튼이 있든 없든 제목 자리 높이가 같다. -->
    <div class="relative">
      <BasePageHeader :key="tab" :title="current.label" :description="current.description" />
      <div
        v-if="tab === 'experiments'"
        class="absolute -top-2 right-0 sm:top-auto sm:bottom-6"
        data-tour="page-actions"
      >
        <BaseButton size="lg" data-tour="experiment-actions" @click="experimentList?.openForm()">
          직접 작성하기
        </BaseButton>
      </div>
    </div>

    <BaseSegmentedControl
      :options="LAB_TABS"
      :model-value="tab"
      label="실험실"
      @select="selectTab"
    />

    <ExperimentListView v-if="tab === 'experiments'" ref="experimentList" />
    <ChallengeListView v-else />
  </div>
</template>

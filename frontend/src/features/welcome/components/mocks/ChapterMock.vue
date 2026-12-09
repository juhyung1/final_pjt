<script setup lang="ts">
import type { Chapter } from '../../welcomeContent'
import BriefMock from './BriefMock.vue'
import CheckinMock from './CheckinMock.vue'
import CompareMock from './CompareMock.vue'
import MatrixMock from './MatrixMock.vue'
import ProposalMock from './ProposalMock.vue'
import RecordMock from './RecordMock.vue'
import RetroMock from './RetroMock.vue'

// 챕터 key 로 목업을 고른다. active 는 지금 화면에 보이는 챕터인지(아니면 애니메이션을 멈춘다).
defineProps<{ kind: Chapter['key']; active: boolean }>()

const MOCKS = {
  record: RecordMock,
  checkin: CheckinMock,
  matrix: MatrixMock,
  brief: BriefMock,
  proposal: ProposalMock,
  retro: RetroMock,
  compare: CompareMock,
} as const
</script>

<template>
  <component :is="MOCKS[kind]" :active="active" />
</template>

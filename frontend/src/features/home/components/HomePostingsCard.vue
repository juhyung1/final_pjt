<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import type { HomePosting } from '@/types/home'
import HomeRow from './HomeRow.vue'

// 홈 "저장한 공고": 관심 공고 3건(마감 배지·회사·제목)과 "더 보기"(관심 공고 목록).
interface Props {
  items: HomePosting[]
}

defineProps<Props>()
const router = useRouter()
</script>

<template>
  <BaseCard title="저장한 공고">
    <ul v-if="items.length" class="flex flex-col gap-3">
      <HomeRow
        v-for="item in items"
        :key="item.id"
        :to="{ name: 'PostingDetail', params: { id: String(item.id) } }"
      >
        <template #meta>
          <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
          <span v-if="item.company">{{ item.company }}</span>
        </template>
        {{ item.title }}
      </HomeRow>
    </ul>
    <BaseEmpty v-else message="저장한 공고가 없어요.">
      <BaseButton @click="router.push({ name: 'PostingList' })">공고 검색하기</BaseButton>
    </BaseEmpty>
    <RouterLink
      v-if="items.length"
      class="text-body-sm font-semibold text-primary"
      :to="{ name: 'ScrapList' }"
    >
      더 보기
    </RouterLink>
  </BaseCard>
</template>

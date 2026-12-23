<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import PostingTabBar, { type PostingTabItem } from '@/components/posting/PostingTabBar.vue'
import { useAuthStore } from '@/stores/auth'

// S-20 공고 상세를 불러오는 동안의 자리 표시. 등록 공고와 실시간 공고가 같이 쓴다(배치가 같다).
// 탭·카드 이름·상자 틀·버튼(잠김)은 그대로 보이고 공고 내용 자리에만 점 무늬를 둔다. 안쪽은 inert 라 눌리지 않는다.
interface Props {
  tabs: PostingTabItem[]
  tab: string
  live?: boolean // 실시간 공고는 본문 카드가 둘이고 소개 줄이 짧고 오른쪽에 지원 현황만 있다
}

const { live = false } = defineProps<Props>()
// 비회원에게는 지원 현황이 없고 일치·도우미 카드도 안내 한두 줄뿐이다.
const auth = useAuthStore()
</script>

<template>
  <BaseSkeletonArea>
    <div
      class="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-12 xl:px-8 2xl:px-16"
      inert
    >
      <div class="flex min-w-0 flex-1 flex-col gap-6">
        <div class="flex flex-col gap-3.5">
          <div class="flex flex-col gap-2.5">
            <BaseSkeleton size-class="h-4.5 w-24" />
            <BaseSkeleton size-class="h-7 w-4/5" />
          </div>
          <BaseSkeleton :size-class="live ? 'h-5 w-3/5' : 'h-10 w-3/5 md:h-5'" />
          <BaseSkeleton v-if="live" size-class="h-11 w-3/4" />
          <div v-else class="flex h-14 items-center gap-4 md:h-11">
            <BaseButton variant="primary" disabled>자소서 쓰기</BaseButton>
            <BaseSkeleton size-class="h-5 w-32" />
          </div>
        </div>
        <PostingTabBar :tabs="tabs" :model-value="tab" id-prefix="posting-loading" />
        <div v-if="live" class="flex flex-col gap-4">
          <BaseCard title="채용 정보" class="h-80">
            <BaseSkeleton v-for="n in 6" :key="n" size-class="h-5 w-3/4" />
          </BaseCard>
          <BaseSkeleton shape="block" size-class="h-45" />
        </div>
        <BaseCard v-else title="주요 업무" class="h-51 md:h-45.5">
          <BaseSkeleton size-class="h-4 w-11/12" />
          <BaseSkeleton size-class="h-4 w-4/5" />
          <BaseSkeleton size-class="h-4 w-3/5" />
        </BaseCard>
      </div>
      <div class="flex w-90 shrink-0 flex-col gap-6 max-lg:hidden">
        <BaseCard v-if="!live" title="내 기록 일치" gap="md" :class="auth.isLoggedIn && 'h-72.5'">
          <div v-if="auth.isLoggedIn" class="flex items-center gap-4">
            <BaseSkeleton shape="circle" size-class="size-18 shrink-0" />
            <BaseSkeleton size-class="h-5 flex-1" />
          </div>
          <BaseSkeleton size-class="h-4 w-4/5" />
          <BaseSkeleton size-class="h-4 w-3/5" />
        </BaseCard>
        <BaseCard v-if="auth.isLoggedIn" title="지원 현황" gap="md" class="h-32">
          <BaseSkeleton size-class="h-8 w-full" />
        </BaseCard>
        <BaseCard v-if="!live" gap="md" :class="auth.isLoggedIn && 'h-84'">
          <template #header>
            <h2 class="flex items-center gap-2 font-heading text-title-lg text-ink">
              <BaseIcon class="text-primary-600" name="sparkle" />AI 공고 도우미
            </h2>
          </template>
          <BaseSkeleton size-class="h-4 w-full" />
          <BaseSkeleton size-class="h-4 w-11/12" />
          <BaseSkeleton size-class="h-4 w-3/5" />
        </BaseCard>
      </div>
    </div>
  </BaseSkeletonArea>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import JobDetailContent from '@/features/jobDetail/components/JobDetailContent.vue'
import { useJobDetail } from '@/features/posting/composables/useJobDetail'

// S-18 직무 상세. 직무 정보를 불러오고(useJobDetail) 읽은 뒤의 화면은 JobDetailContent 가 그린다.
const router = useRouter()
const { role, loading, error, load } = useJobDetail()
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BaseBackLink :to="{ name: 'JobList' }">직무 목록·비교</BaseBackLink>

    <LoadingSwap :loading="loading && !role" class="flex w-full flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <BaseSkeleton size-class="h-7 w-48 lg:h-13" />
          <div class="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
            <BaseSkeleton shape="block" size-class="h-74 md:h-62.5" />
            <BaseSkeleton shape="block" size-class="h-89" />
          </div>
          <BaseSkeleton shape="block" size-class="h-117 md:h-85" />
          <BaseSkeleton shape="block" size-class="h-136 lg:h-90" />
        </BaseSkeletonArea>
      </template>

      <LoadError
        v-if="error"
        :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
          목록으로
        </BaseButton>
      </LoadError>
      <JobDetailContent v-else-if="role" :role="role" />
    </LoadingSwap>
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import AdminMentorApplications from '@/features/admin/components/AdminMentorApplications.vue'
import AdminTabs from '@/features/admin/components/AdminTabs.vue'
import AdminUserTable from '@/features/admin/components/AdminUserTable.vue'
import { ADMIN_USER_KEYWORD_MAX, useAdminUsers } from '@/features/admin/composables/useAdminUsers'

// A-04 회원 권한(운영자). 검색·목록·역할 변경은 useAdminUsers 가 맡고 이 파일은 화면을 조립한다.
const u = useAdminUsers()
const { keywordInput, confirmOpen, loadError, refreshError } = u
// 다시 읽는 동안 목록이 뼈대로 바뀌어 문서가 짧아진다. 그동안 스크롤 자리를 지킨다.
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => u.loading.value)
</script>

<template>
  <section ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <BasePageHeader title="회원 권한" />

    <AdminTabs />

    <AdminMentorApplications @approved="u.markMentor" />

    <BaseSearchBar
      v-model="keywordInput"
      label="회원 검색"
      placeholder="닉네임·아이디 검색"
      :maxlength="ADMIN_USER_KEYWORD_MAX"
      @search="u.search"
      @reset="u.resetAll"
    />

    <p v-if="u.notice.value" class="text-success-600" role="status">{{ u.notice.value }}</p>
    <p v-if="u.failure.value" class="text-danger-ink" role="alert">{{ u.failure.value }}</p>

    <LoadError
      v-if="refreshError && !u.loading.value"
      :message="`목록을 새로 받지 못했어요. ${refreshError.message}`"
      :request-id="refreshError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="() => u.load(true)">다시 시도</BaseButton>
    </LoadError>

    <BaseSkeletonList v-if="u.loading.value" :count="1" item-class="h-84 md:h-72" />
    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="() => u.load()">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty
      v-else-if="!u.items.value.length"
      :message="u.keyword.value ? `‘${u.keyword.value}’에 맞는 회원이 없어요.` : '회원이 없어요.'"
    />
    <template v-else>
      <p class="sr-only">총 {{ u.total.value }}명</p>
      <AdminUserTable
        :users="u.items.value"
        :is-changing="u.changing.value"
        @change="u.askChange"
      />
      <BasePager
        v-if="u.lastPage.value > 0"
        :page="u.page.value"
        :total-pages="u.lastPage.value + 1"
        @change="u.setQuery({ page: $event })"
      />
    </template>

    <BaseConfirm
      v-model="confirmOpen"
      :title="u.confirmTitle.value"
      :message="u.confirmMessage.value"
      :confirm-label="u.target.value?.nextRole === 'MENTOR' ? '부여하기' : '회수하기'"
      :danger="u.target.value?.nextRole === 'USER'"
      :loading="u.changing.value"
      loading-text="변경 중…"
      :error="u.changeError.value"
      @confirm="u.confirmChange"
    />
  </section>
</template>

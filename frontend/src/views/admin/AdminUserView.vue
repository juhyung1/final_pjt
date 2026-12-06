<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import AdminUserTable from '@/features/admin/components/AdminUserTable.vue'
import { ADMIN_USER_KEYWORD_MAX, useAdminUsers } from '@/features/admin/composables/useAdminUsers'

// A-04 회원 권한(운영자). 검색·목록·역할 변경은 useAdminUsers 가 맡고 이 파일은 화면을 조립한다.
const u = useAdminUsers()
const { keywordInput, confirmOpen, loadError } = u
</script>

<template>
  <section class="flex flex-col gap-4">
    <BasePageHeader
      title="회원 권한"
      description="회원에게 멘토 권한을 주거나 거둡니다. 운영자 권한은 이 화면에서 바꿀 수 없어요."
    />

    <form class="flex flex-wrap items-end gap-3" role="search" @submit.prevent="u.search">
      <BaseInput
        v-model="keywordInput"
        label="회원 검색"
        placeholder="아이디 또는 닉네임"
        :maxlength="ADMIN_USER_KEYWORD_MAX"
      />
      <BaseButton type="submit" :disabled="u.loading.value">검색</BaseButton>
    </form>

    <p v-if="u.notice.value" class="text-success-600" role="status">{{ u.notice.value }}</p>
    <p v-if="u.failure.value" class="text-danger-ink" role="alert">{{ u.failure.value }}</p>

    <BaseSpinner v-if="u.loading.value" />
    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="u.load">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty
      v-else-if="!u.items.value.length"
      :message="u.keyword.value ? `‘${u.keyword.value}’에 맞는 회원이 없어요.` : '회원이 없어요.'"
    />
    <template v-else>
      <p>총 {{ u.total.value }}명</p>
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
      :confirm-label="u.target.value?.nextRole === 'MENTOR' ? '부여' : '회수'"
      :danger="u.target.value?.nextRole === 'USER'"
      :loading="u.changing.value"
      :error="u.changeError.value"
      @confirm="u.confirmChange"
    />
  </section>
</template>

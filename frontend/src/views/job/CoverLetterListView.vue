<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import SavedCoverRow from '@/features/posting/components/SavedCoverRow.vue'
import { useSavedCoverList } from '@/features/posting/composables/useSavedCoverList'

// 내 자소서 목록(12/23, 채용 공고 메뉴 아래 "자소서"). 저장한 글과, 저장하지 않은 AI 초안을 한 상자에 공고마다 한 줄로 보여 준다(SavedCoverRow).
const router = useRouter()
const covers = useSavedCoverList()
const {
  items,
  loading,
  loadError,
  deleteOpen,
  newOpen,
  choicesLoading,
  choicesError,
  freshChoices,
} = covers

const picked = ref('')
watch(newOpen, () => (picked.value = ''))
function startNew() {
  if (picked.value) void router.push({ name: 'CoverLetter', params: { id: String(picked.value) } })
}
const deleteMessage = computed(
  () =>
    `'${covers.target.value?.title ?? ''}' 자소서에 저장한 글이 사라져요. AI가 쓴 초안이 있으면 'AI 초안'으로 남아요.`,
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="자소서" description="공고마다 쓰던 자소서를 모아 보고 이어서 써요.">
      <BasePlusButton label="새 자소서" @click="covers.openNew" />
    </BasePageHeader>

    <BaseSkeletonList v-if="loading" :count="1" item-class="h-51 md:h-30" />

    <p
      v-else-if="loadError"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
      role="alert"
    >
      {{ loadError }}
      <BaseButton variant="secondary" size="sm" @click="covers.load">다시 시도</BaseButton>
    </p>

    <BaseEmpty
      v-else-if="items.length === 0"
      title="아직 쓴 자소서가 없어요"
      message="오른쪽 위 + 버튼으로 공고를 고르거나, 공고 상세에서 자소서 쓰기를 눌러 시작해요."
    />

    <BaseCard v-else padding="md" gap="tight">
      <ul class="divide-y divide-line-soft" aria-label="내 자소서">
        <SavedCoverRow
          v-for="item in items"
          :key="item.postingId"
          :item="item"
          @delete="covers.askDelete"
        />
      </ul>
    </BaseCard>

    <BaseConfirm
      v-model="deleteOpen"
      title="자소서를 삭제할까요?"
      :message="deleteMessage"
      confirm-label="삭제"
      danger
      :loading="covers.deleting.value"
      loading-text="삭제 중…"
      :error="covers.deleteError.value"
      @confirm="covers.remove"
    />

    <BaseModal v-model="newOpen" title="새 자소서" size="form" :guard-discard="false">
      <p v-if="choicesLoading" role="status" class="text-sm text-text-muted">
        공고를 불러오는 중이에요.
      </p>
      <p
        v-else-if="choicesError"
        role="alert"
        class="flex flex-wrap items-center gap-3 text-sm text-danger-ink"
      >
        {{ choicesError }}
        <BaseButton variant="secondary" size="sm" @click="covers.openNew">다시 시도</BaseButton>
      </p>
      <form
        v-else-if="freshChoices.length > 0"
        class="flex flex-col gap-4"
        @submit.prevent="startNew"
      >
        <BaseSelect
          v-model="picked"
          label="어느 공고에 쓸까요?"
          hint="지원 현황과 관심 공고에서 골라요."
        >
          <option value="" disabled>공고 고르기</option>
          <option v-for="c in freshChoices" :key="c.postingId" :value="String(c.postingId)">
            {{ c.company }} · {{ c.title }}
          </option>
        </BaseSelect>
        <div class="flex justify-end">
          <BaseButton type="submit" :disabled="!picked">자소서 쓰기</BaseButton>
        </div>
      </form>
      <BaseEmpty
        v-else
        message="새로 쓸 공고가 없어요. 관심 공고로 저장하면 여기서 고를 수 있어요."
      >
        <BaseButton to="/postings">공고 검색하기</BaseButton>
      </BaseEmpty>
    </BaseModal>
  </div>
</template>

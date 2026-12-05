<script setup lang="ts">
import {
  EXPIRY_DAYS,
  MAX_OPEN_SHARES,
  VISIBLE_TO_MENTOR,
  expiryLabel,
  shareRoleLabel,
} from '@/api/shares'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import ShareLinkReveal from '@/components/share/ShareLinkReveal.vue'
import { useShareCreate } from '@/features/share/composables/useShareCreate'
import type { Analysis } from '@/types/analysis'

// S-10 "멘토에게 공유" 모달 (JL15). 직무 하나를 골라 읽기 전용 링크를 만든다. 상태와 요청은 useShareCreate 가 맡는다.
interface Props {
  analysis: Analysis
  initialRoleId?: number | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const {
  roleModel,
  expiryModel,
  includeExperiences,
  showNickname,
  creating,
  error,
  created,
  blockReason,
  limitReached,
  jobRoleId,
  onCreate,
} = useShareCreate(
  open,
  () => props.analysis,
  () => props.initialRoleId ?? null,
)

const NOTICE = 'rounded-row bg-notice-soft px-4 py-3 text-body-sm text-notice-ink'
</script>

<template>
  <BaseModal v-model="open" title="멘토에게 공유">
    <div v-if="created" class="flex flex-col gap-4">
      <ShareLinkReveal :url="created.url" :expires-at="created.expiresAt" />
      <p class="text-body-sm text-ink-muted">
        만든 링크는
        <RouterLink class="text-primary" :to="{ name: 'Shares' }" @click="open = false">
          공유 관리
        </RouterLink>
        에서 회수하거나 다시 만들 수 있어요.
      </p>
    </div>

    <form v-else id="share-create-form" class="flex flex-col gap-4" @submit.prevent="onCreate">
      <p class="text-body-sm text-ink-muted">
        멘토가 로그인 없이 읽기만 할 수 있는 링크를 만들어요. {{ VISIBLE_TO_MENTOR }}
      </p>

      <p v-if="blockReason" :class="NOTICE" role="alert">{{ blockReason }}</p>

      <BaseSelect
        v-model="roleModel"
        label="공유할 직무"
        :disabled="Boolean(blockReason) || creating"
      >
        <option v-for="score in analysis.scores" :key="score.jobRoleId" :value="score.jobRoleId">
          {{ shareRoleLabel(score) }}
        </option>
      </BaseSelect>

      <fieldset
        class="m-0 flex flex-col gap-2 border-0 p-0"
        :disabled="Boolean(blockReason) || creating"
      >
        <legend class="mb-1 p-0 text-body-sm font-medium">공개 범위</legend>
        <label class="flex items-start gap-2 text-body-sm">
          <input v-model="includeExperiences" class="mt-1" type="checkbox" />
          <span>
            근거가 된 경험도 보여 주기
            <small class="text-ink-muted">(날짜·종류·한 일·역량 태그만, 결과물 링크는 빼요)</small>
          </span>
        </label>
        <label class="flex items-start gap-2 text-body-sm">
          <input v-model="showNickname" class="mt-1" type="checkbox" />
          <span>
            내 닉네임 보여 주기
            <small class="text-ink-muted">(끄면 '익명의 탐색자'로 보여요)</small>
          </span>
        </label>
      </fieldset>

      <BaseSelect
        v-model="expiryModel"
        label="링크 유지 기간"
        hint="최대 30일이고 늘릴 수 없어요. 다시 필요하면 새로 만들어요."
        :disabled="Boolean(blockReason) || creating"
      >
        <option v-for="days in EXPIRY_DAYS" :key="days" :value="days">
          {{ expiryLabel(days) }}
        </option>
      </BaseSelect>

      <p v-if="limitReached" :class="NOTICE" role="alert">
        열려 있는 공유가 {{ MAX_OPEN_SHARES }}개예요. 쓰지 않는 링크를
        <RouterLink class="text-primary" :to="{ name: 'Shares' }" @click="open = false">
          공유 관리
        </RouterLink>
        에서 회수한 뒤 만들어 주세요.
      </p>
      <p v-if="error" :class="NOTICE" role="alert">{{ error }}</p>
    </form>

    <template #footer>
      <RouterLink
        class="self-center text-body-sm text-primary"
        :to="{ name: 'Shares' }"
        @click="open = false"
      >
        공유 관리
      </RouterLink>
      <div class="flex gap-2">
        <BaseButton variant="secondary" @click="open = false">{{
          created ? '닫기' : '취소'
        }}</BaseButton>
        <BaseButton
          v-if="!created"
          type="submit"
          form="share-create-form"
          :loading="creating"
          :disabled="Boolean(blockReason) || limitReached || jobRoleId === null"
        >
          링크 만들기
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

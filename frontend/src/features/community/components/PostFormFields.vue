<script setup lang="ts">
import { BODY_MAX, BOARD_TYPES, TITLE_MAX } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { PostForm, PostFormErrors } from '@/types/community'
import type { JobRole } from '@/types/jobRole'

// S-25 글 입력칸 묶음: 게시판·직무·연결할 실험·제목·본문·익명. 저장하는 동안 입력을 잠가서
// 저장 중 더 고친 내용이 상세로 넘어가면서 사라지지 않게 한다.
interface Props {
  isReview: boolean
  isSaving: boolean
  roles: JobRole[]
  experimentOptions: { value: string; label: string }[]
  errors: PostFormErrors
}

defineProps<Props>()
const form = defineModel<PostForm>('form', { required: true })
defineEmits<{
  (e: 'experiment-change', value: string | number): void
  (e: 'import'): void
}>()
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-4 border-0 p-0" :disabled="isSaving">
    <fieldset class="m-0 flex flex-wrap gap-x-4 gap-y-2 border-0 p-0">
      <legend class="mb-1 w-full text-body-sm font-medium">게시판</legend>
      <label v-for="b in BOARD_TYPES" :key="b.value" class="inline-flex min-h-9 items-center gap-1">
        <input v-model="form.boardType" type="radio" name="boardType" :value="b.value" />
        {{ b.label }}
      </label>
      <p v-if="errors.boardType" class="w-full text-body-sm text-danger-ink" role="alert">
        {{ errors.boardType }}
      </p>
    </fieldset>

    <BaseSelect
      v-model="form.jobRoleId"
      label="직무"
      :required="isReview"
      :hint="isReview ? '실험 후기는 직무를 골라야 해요.' : '선택하면 직무별로 모아 볼 수 있어요.'"
      :error="errors.jobRoleId"
    >
      <option value="">{{ isReview ? '직무를 골라 주세요' : '고르지 않음' }}</option>
      <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
    </BaseSelect>

    <BaseSelect
      v-if="isReview"
      :model-value="form.experimentId"
      label="연결할 실험 (선택)"
      hint="회고까지 마친 내 실험만 연결할 수 있어요. 회고 내용은 아래 버튼으로 골라서 옮겨요."
      :error="errors.experimentId"
      @update:model-value="$emit('experiment-change', $event)"
    >
      <option value="">연결하지 않음</option>
      <option v-for="o in experimentOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
    </BaseSelect>
    <div v-if="isReview && form.experimentId" class="-mt-2">
      <BaseButton variant="secondary" size="sm" @click="$emit('import')"
        >회고에서 불러오기</BaseButton
      >
    </div>

    <BaseInput
      v-model="form.title"
      label="제목"
      required
      :maxlength="TITLE_MAX"
      :hint="`${form.title.trim().length} / ${TITLE_MAX}`"
      :error="errors.title"
    />

    <BaseTextarea
      v-model="form.body"
      label="본문"
      required
      rows="12"
      :maxlength="BODY_MAX"
      :hint="`${form.body.length} / ${BODY_MAX}`"
      :error="errors.body"
    />

    <label class="inline-flex min-h-9 flex-wrap items-center gap-1">
      <input v-model="form.anonymous" type="checkbox" />
      익명으로 쓰기
      <span class="w-full pl-5 text-caption text-ink-muted">
        다른 사람에게 닉네임과 프로필 링크가 보이지 않아요. 댓글은 익명이 아니에요.
      </span>
    </label>
  </fieldset>
</template>

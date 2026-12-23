<script setup lang="ts">
import { BOARD_TYPES, BODY_MAX, NO_ROLE_LABEL } from '@/api/posts'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { PostForm, PostFormErrors, PostFormField } from '@/types/community'
import { submitOnShortcut } from '@/utils/formShortcut'
import type { JobRole } from '@/types/jobRole'

// S-25 글 입력칸 묶음: 게시판·직무(한 줄 2칸)·제목·본문·익명. 저장하는 동안 입력을 잠가서
// 저장 중 더 고친 내용이 상세로 넘어가면서 사라지지 않게 한다. 연결할 실험은 오른쪽 회고 카드가 고른다.
// 운영자(canPin)에게만 "상단에 고정" 칸이 보인다(12/21). 서버도 운영자가 아니면 403 으로 막는다.
interface Props {
  isReview: boolean
  isSaving: boolean
  roles: JobRole[]
  errors: PostFormErrors
  canPin?: boolean
}

defineProps<Props>()
// 칸을 벗어났을 때(blur) 알려서 부모가 그 칸만 검사하게 한다
const emit = defineEmits<{ (e: 'blur', field: PostFormField): void }>()
const form = defineModel<PostForm>('form', { required: true })
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-4 border-0 p-0" :disabled="isSaving">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseSelect
        v-model="form.boardType"
        label="게시판"
        required
        :error="errors.boardType"
        @blur="emit('blur', 'boardType')"
      >
        <option v-for="b in BOARD_TYPES" :key="b.value" :value="b.value">{{ b.label }}</option>
      </BaseSelect>
      <BaseSelect
        v-model="form.jobRoleId"
        label="직무"
        :error="errors.jobRoleId"
        @blur="emit('blur', 'jobRoleId')"
      >
        <option value="">{{ NO_ROLE_LABEL }}</option>
        <option v-for="role in roles" :key="role.id" :value="String(role.id)">
          {{ role.name }}
        </option>
      </BaseSelect>
    </div>
    <p class="-mt-2 text-xs text-text-muted">
      특정 직무가 없으면 "직무 무관"으로 두세요. 직무를 고르면 직무별로 모아 볼 수 있어요.
    </p>

    <BaseInput
      v-model="form.title"
      label="제목"
      required
      placeholder="제목을 적어 주세요"
      :error="errors.title"
      @blur="emit('blur', 'title')"
    />

    <slot name="before-body" />

    <BaseTextarea
      v-model="form.body"
      label="본문"
      required
      rows="8"
      placeholder="내용을 적어 주세요"
      :counter="BODY_MAX"
      :error="errors.body"
      @blur="emit('blur', 'body')"
      @keydown="submitOnShortcut"
    />

    <div v-if="form.boardType !== 'TEAM_RECRUIT'" class="flex flex-col gap-1">
      <BaseCheckbox v-model="form.anonymous" label="익명으로 올리기" />
      <p class="text-xs text-text-muted">
        다른 사람에게 닉네임과 프로필 링크가 보이지 않아요. 댓글은 익명이 아니에요.
      </p>
    </div>

    <div v-if="canPin" class="flex flex-col gap-1">
      <BaseCheckbox v-model="form.pinned" label="상단에 고정하기 (운영자)" />
      <p class="text-xs text-text-muted">
        이 게시판과 전체 목록 맨 위에 압정 표시와 함께 보여요. 수정에서 끄면 고정이 풀려요.
      </p>
    </div>
  </fieldset>
</template>

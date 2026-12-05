<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import ProfileFields from '@/features/account/components/ProfileFields.vue'
import { useSignup } from '@/features/account/composables/useSignup'

// S-02 회원가입. 1단계 계정 만들기, 가입 뒤 2단계 "내 상황 입력(선택)". 규칙은 useSignup 이 맡는다.
const {
  form,
  profile,
  registered,
  submitting,
  formError,
  fieldErrors,
  availability,
  checking,
  checkId,
  submit,
  saveProfile,
  skipProfile,
} = useSignup()
</script>

<template>
  <div class="mx-auto w-full max-w-100">
    <BaseCard title="회원가입">
      <form v-if="!registered" class="flex flex-col gap-4" @submit.prevent="submit">
        <BaseInput
          v-model="form.loginId"
          label="아이디"
          autocomplete="username"
          required
          :error="fieldErrors.loginId"
        />
        <BaseButton variant="secondary" :loading="checking" @click="checkId">
          아이디 중복 확인
        </BaseButton>
        <p v-if="availability" class="text-body-sm text-ink-soft" role="status">
          {{ availability }}
        </p>
        <BaseInput
          v-model="form.password"
          label="비밀번호 (8자 이상)"
          type="password"
          autocomplete="new-password"
          required
          :error="fieldErrors.password"
        />
        <BaseInput
          v-model="form.name"
          label="이름"
          autocomplete="name"
          required
          :error="fieldErrors.name"
        />
        <p class="text-caption text-ink-muted">이름은 계정 관리에만 사용하며 공개하지 않아요.</p>
        <BaseInput v-model="form.nickname" label="닉네임" required :error="fieldErrors.nickname" />
        <p v-if="formError" class="text-body-sm text-danger-ink" role="alert">{{ formError }}</p>
        <BaseButton type="submit" block :loading="submitting">가입하기</BaseButton>
        <RouterLink class="text-body-sm font-semibold text-primary" to="/login">로그인</RouterLink>
      </form>
      <form v-else class="flex flex-col gap-4" @submit.prevent="saveProfile">
        <h2 class="font-heading text-title-sm font-bold text-ink">내 상황 입력 (선택)</h2>
        <ProfileFields v-model="profile" />
        <p v-if="formError" class="text-body-sm text-danger-ink" role="alert">{{ formError }}</p>
        <BaseButton type="submit" :loading="submitting">저장하고 시작</BaseButton>
        <BaseButton variant="secondary" :disabled="submitting" @click="skipProfile">
          건너뛰기
        </BaseButton>
      </form>
    </BaseCard>
  </div>
</template>

<script setup>
/**
 * 글쓰기·수정 (POST /api/posts, PATCH /api/posts/{id})
 * - 새 글: 분류 자유/후기. ?challengeId= 로 오면 챌린지 인증 후기(후기 고정, 챌린지 표시)
 * - 수정: 제목·본문만 (분류·챌린지 연결은 바꿀 수 없음)
 * - 저장하지 않고 나가면 확인
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { createPost, getPost, updatePost } from '@/api/postApi'
import { useRevealErrors } from '@/utils/revealErrors'
import { getChallenge } from '@/api/challengeApi'
import { STATUS_LABEL } from '@/utils/challenge'
import { isServerUnavailable } from '@/api/http'
import LoadError from '@/components/common/LoadError.vue'

const route = useRoute()
const router = useRouter()

const editId = computed(() => route.params.id ?? null)
const isEdit = computed(() => editId.value !== null)

const form = reactive({ category: route.query.category === 'REVIEW' ? 'REVIEW' : 'FREE', title: '', content: '' })
const challenge = ref(null) // 새 인증 후기 또는 수정 중인 글의 챌린지 { challengeId, title, status?, joinedByMe? }
const loading = ref(false)
const loadError = ref('')
const loadRetryable = ref(false) // 서버가 꺼졌던 경우만 [다시 시도]
const saving = ref(false)
const errors = ref([])
useRevealErrors(errors)
const snapshot = ref('')
let saved = false

const current = computed(() => JSON.stringify([form.category, form.title, form.content]))
const dirty = computed(() => !saved && snapshot.value !== '' && current.value !== snapshot.value)

/** 새 인증 후기인데 서버에서 막힐 상황이면 미리 안내 */
const challengeBlock = computed(() => {
  const c = challenge.value
  if (isEdit.value || !c || c.status === undefined) return ''
  if (c.status !== 'ONGOING') return `${STATUS_LABEL[c.status]} 챌린지에는 인증 후기를 남길 수 없어요.`
  if (!c.joinedByMe) return '챌린지에 먼저 참여해야 인증 후기를 남길 수 있어요.'
  return ''
})

async function init() {
  loading.value = true
  loadError.value = ''
  loadRetryable.value = false
  try {
    if (isEdit.value) {
      const post = await getPost(editId.value)
      if (!post.mine) {
        loadError.value = '내가 쓴 글만 수정할 수 있습니다.'
        return
      }
      form.category = post.category
      form.title = post.title
      form.content = post.content
      challenge.value = post.challenge
    } else if (route.query.challengeId) {
      const c = await getChallenge(route.query.challengeId)
      challenge.value = { challengeId: c.challengeId, title: c.title, status: c.status, joinedByMe: c.joinedByMe }
      form.category = 'REVIEW'
    }
  } catch (e) {
    loadError.value = e.apiError?.status === 404 ? '글 또는 챌린지를 찾을 수 없습니다.' : (e.apiError?.message ?? '불러오지 못했습니다.')
    loadRetryable.value = isServerUnavailable(e.apiError)
  } finally {
    loading.value = false
    snapshot.value = current.value
  }
}

function validate() {
  const list = []
  const t = form.title.trim()
  if (!t) list.push('제목을 입력해 주세요.')
  else if (t.length > 100) list.push('제목은 100자 이하로 입력해 주세요.')
  if (!form.content.trim()) list.push('본문을 입력해 주세요.')
  else if (form.content.trim().length > 10000) list.push('본문은 10000자 이하로 입력해 주세요.')
  return list
}

const FIELD_LABEL = { title: '제목', content: '본문', category: '분류' }

async function submit() {
  errors.value = validate()
  if (errors.value.length || challengeBlock.value) return
  saving.value = true
  try {
    const post = isEdit.value
      ? await updatePost(editId.value, { title: form.title.trim(), content: form.content.trim() })
      : await createPost({
          category: form.category,
          title: form.title.trim(),
          content: form.content.trim(),
          challengeId: challenge.value?.challengeId ?? null,
        })
    saved = true
    router.replace({ name: 'post', params: { id: post.postId } })
  } catch (e) {
    const err = e.apiError
    const fields = (err?.fieldErrors ?? []).map((f) => `${FIELD_LABEL[f.field] ?? f.field}: ${f.reason}`)
    errors.value = fields.length ? fields : [err?.message ?? '저장하지 못했습니다.']
  } finally {
    saving.value = false
  }
}

function onBeforeUnload(e) {
  if (dirty.value) e.preventDefault()
}

onBeforeRouteLeave(() => {
  if (dirty.value && !window.confirm('작성 중인 내용이 사라집니다. 나갈까요?')) return false
})

watch(() => [route.params.id, route.query.challengeId], init)
onMounted(() => {
  init()
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
</script>

<template>
  <section class="wrap">
    <p class="crumb">
      <RouterLink v-if="challenge && !isEdit" :to="{ name: 'challenge', params: { id: challenge.challengeId } }">
        ← 챌린지로
      </RouterLink>
      <RouterLink v-else-if="isEdit" :to="{ name: 'post', params: { id: editId } }">← 글로</RouterLink>
      <RouterLink v-else :to="{ name: 'board' }">← 커뮤니티</RouterLink>
    </p>
    <h1>{{ isEdit ? '글 수정' : challenge ? '인증 후기 쓰기' : '글쓰기' }}</h1>

    <p v-if="loading" class="muted">불러오는 중…</p>
    <LoadError v-else-if="loadError" :message="loadError" :retry="loadRetryable" @retry="init" />

    <form v-else class="card" novalidate @submit.prevent="submit">
      <div v-if="errors.length" class="error-box" role="alert">
        <ul>
          <li v-for="(m, i) in errors" :key="i">{{ m }}</li>
        </ul>
      </div>

      <div v-if="challenge" class="linked">
        🏅 <strong>{{ challenge.title }}</strong> 인증 후기
        <p class="muted small">오늘 쓴 후기가 달성도 하루로 인정돼요. 같은 날 여러 번 써도 하루로 셉니다.</p>
        <p v-if="challengeBlock" class="error small">{{ challengeBlock }}</p>
      </div>
      <fieldset v-else-if="!isEdit" class="field cats">
        <legend>분류</legend>
        <label><input v-model="form.category" type="radio" value="FREE" /> 자유</label>
        <label><input v-model="form.category" type="radio" value="REVIEW" /> 후기</label>
      </fieldset>

      <label class="field">
        <span>제목 <em>*</em></span>
        <input v-model="form.title" type="text" maxlength="100" placeholder="제목" />
      </label>

      <label class="field">
        <span>본문 <em>*</em></span>
        <textarea
          v-model="form.content"
          rows="12"
          maxlength="10000"
          :placeholder="challenge ? '무엇을 만들었는지, 어땠는지 들려주세요.' : '내용을 입력하세요.'"
        />
        <small class="muted count">{{ form.content.length }} / 10000</small>
      </label>

      <div class="submit-row">
        <button type="submit" class="primary" :disabled="saving || !!challengeBlock">
          {{ saving ? '저장 중…' : isEdit ? '수정' : '등록' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.wrap {
  max-width: 720px;
  margin-inline: auto; /* 넓은 화면에서 왼쪽에 붙지 않게 가운데로 */
}
.crumb {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
.card {
  display: grid;
  gap: 0.9rem;
  padding: 1.25rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}
.field {
  display: grid;
  gap: 0.3rem;
  font-size: 0.9rem;
}
.field > span,
legend {
  font-weight: 600;
}
.cats {
  display: flex;
  gap: 1rem;
  margin: 0;
  padding: 0;
  border: 0;
}
.cats legend {
  float: left;
  margin-right: 0.5rem;
}
em {
  color: var(--danger);
  font-style: normal;
}
textarea {
  resize: vertical;
}
.count {
  justify-self: end;
}
.linked {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--accent);
  border-radius: 8px;
}
.linked p {
  margin: 0.3rem 0 0;
}
.small {
  font-size: 0.82rem;
}
.error-box {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: #fdf3f2;
  color: var(--danger);
}
.error-box ul {
  margin: 0;
  padding-left: 1.1rem;
}
.submit-row {
  display: flex;
  justify-content: flex-end;
}
.primary {
  min-width: 120px;
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.primary:disabled {
  opacity: 0.6;
}
</style>

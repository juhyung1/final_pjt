import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { listExperiments } from '@/api/experiments'
import { listJobRoles } from '@/api/jobRoles'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { useDraft } from '@/composables/useDraft'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import { draftKey } from '@/utils/draft'
import {
  DEFAULT_BOARD,
  POST_ERROR_FIELDS,
  createPost,
  getPost,
  isBoardType,
  updatePost,
  validatePost,
} from '@/api/posts'
import type { ApiError } from '@/types/api'
import type { PostForm, PostFormErrors, PostFormField } from '@/types/community'
import type { Experiment } from '@/types/experiment'
import type { JobRole } from '@/types/jobRole'

const one = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first : ''
}

function emptyForm(): PostForm {
  return {
    boardType: DEFAULT_BOARD,
    jobRoleId: '',
    experimentId: '',
    title: '',
    body: '',
    anonymous: false,
    pinned: false,
  }
}

const isFormField = (name: string): name is PostFormField =>
  ['boardType', 'jobRoleId', 'experimentId', 'title', 'body'].includes(name)

/**
 * S-25 게시글 작성·수정의 상태 (회원, 후기 부분은 유예린 공동).
 * /community/new?board=&experimentId= 로 열면 그 게시판·실험을 미리 고른다. 회고 화면(S-15)의 "후기 공유하기"가 이 주소로 온다.
 * 실험은 후기(REVIEW)에서만, 내가 회고까지 마친(COMPLETED) 실험만 연결한다(서버 규칙과 같음).
 */
export function usePostForm() {
  const route = useRoute()
  const router = useRouter()

  const editId = computed(() => (route.name === 'PostEdit' ? one(route.params.id) : null))
  const isEdit = computed(() => editId.value !== null)

  const form = ref<PostForm>(emptyForm())
  // 작성 중인 글은 sessionStorage 에 임시저장한다(useDraft). 새 글이면 board·experimentId 쿼리별로, 수정이면 글 번호별로 따로 둔다.
  const auth = useAuthStore()
  let serverUpdatedAt: number | undefined
  const draft = useDraft<PostForm>({
    key: () =>
      auth.user === null
        ? null
        : draftKey(
            'post',
            auth.user.id,
            editId.value ?? `new-${one(route.query.board)}-${one(route.query.experimentId)}`,
          ),
    source: () => ({ ...form.value }),
    apply: (value) => {
      form.value = { ...value }
    },
    serverUpdatedAt: () => serverUpdatedAt,
  })
  const errors = ref<PostFormErrors>({})
  // 칸을 벗어나면 그 칸의 오류를 보이고, 오류가 보이는 칸은 고치는 즉시 지운다(composables/useBlurValidation.ts)
  const validation = useBlurValidation({
    values: () => ({
      boardType: form.value.boardType,
      jobRoleId: form.value.jobRoleId,
      title: form.value.title,
      body: form.value.body,
    }),
    validate: () => validatePost(form.value),
    errors,
  })
  const formError = ref('')
  const saving = ref(false)

  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)
  const notEditable = ref(false)

  const isReview = computed(() => form.value.boardType === 'REVIEW')

  // --- 선택지: 직무, 회고를 마친 내 실험 ---
  const roles = ref<JobRole[]>([])
  const experiments = ref<Experiment[]>([])
  const experimentsLoaded = ref(false)
  onMounted(async () => {
    try {
      roles.value = await listJobRoles()
    } catch {
      formError.value = '직무 목록을 불러오지 못했어요. 새로고침해 주세요.'
    }
  })

  async function loadExperiments() {
    if (experimentsLoaded.value) return
    try {
      const data = await listExperiments({ status: 'COMPLETED', size: 50 })
      experiments.value = data.content
    } catch {
      // 실험 목록을 못 받아도 글은 쓸 수 있다. 연결 선택칸만 비어 있다.
    } finally {
      experimentsLoaded.value = true
    }
  }
  watch(
    isReview,
    (review) => {
      if (review) loadExperiments()
    },
    { immediate: true },
  )

  // 실험을 고르면 직무가 비어 있을 때 그 실험의 직무로 채운다.
  function onExperimentChange(value: string | number) {
    form.value.experimentId = String(value)
    const exp = experiments.value.find((e) => String(e.id) === String(value))
    if (exp && !form.value.jobRoleId && exp.jobRoleId) form.value.jobRoleId = String(exp.jobRoleId)
  }

  // 지금 연결된 실험이 선택지(최근 50개)에 없을 때도 선택칸에 보이게 한다.
  const experimentOptions = computed(() => {
    const list = experiments.value.map((e) => ({ value: String(e.id), label: e.task }))
    const current = form.value.experimentId
    if (current && !list.some((o) => o.value === current)) {
      list.unshift({ value: current, label: `실험 #${current}` })
    }
    return list
  })

  // --- 처음 값: 수정이면 글을 불러오고, 작성이면 쿼리를 쓴다 ---
  // 뒤로·앞으로 가기로 다른 글의 수정 화면으로 옮기면 Vue Router 가 이 화면을 다시 쓰고 init 이 겹쳐 돈다.
  // 부를 때마다 번호를 올리고, 응답이 왔을 때 번호가 바뀌었으면 버린다(늦게 온 이전 글이 폼을 덮지 않게).
  let initSeq = 0
  async function init() {
    const seq = ++initSeq
    const current = () => seq === initSeq
    // 폼 값을 바꾸기 전에 앞 글의 임시저장을 마무리하고 멈춘다(바뀐 값이 앞 글 칸을 덮어쓰지 않게)
    draft.stop()
    saving.value = false
    errors.value = {}
    formError.value = ''
    loadError.value = null
    notEditable.value = false
    serverUpdatedAt = undefined
    const postId = editId.value
    if (postId === null) {
      loading.value = false
      const board = one(route.query.board)
      const experimentId = /^\d+$/.test(one(route.query.experimentId))
        ? one(route.query.experimentId)
        : ''
      form.value = {
        ...emptyForm(),
        boardType: experimentId ? 'REVIEW' : isBoardType(board) ? board : DEFAULT_BOARD,
        experimentId,
      }
      if (experimentId) {
        await loadExperiments()
        if (current()) onExperimentChange(experimentId)
      }
      if (current()) draft.start()
      return
    }
    loading.value = true
    try {
      const post = await getPost(postId)
      if (!current()) return
      // 수정은 작성자만. 서버도 403 으로 막지만 화면은 처음부터 열지 않는다(화면설계서 S-25).
      if (!post.mine) {
        notEditable.value = true
        return
      }
      form.value = {
        boardType: post.boardType,
        jobRoleId: post.jobRoleId ? String(post.jobRoleId) : '',
        experimentId: post.experimentId ? String(post.experimentId) : '',
        title: post.title,
        body: post.body,
        anonymous: post.anonymous,
        pinned: post.pinned,
      }
      const updated = Date.parse(post.updatedAt ?? '')
      serverUpdatedAt = Number.isNaN(updated) ? undefined : updated
      draft.start()
    } catch (e) {
      if (!current()) return
      const err = toApiError(e)
      if (err.status === 404) notEditable.value = true
      else loadError.value = err
    } finally {
      if (current()) loading.value = false
    }
  }
  watch(() => [route.name, route.params.id], init, { immediate: true })

  // --- 저장 ---
  // 저장 응답도 보낼 때의 initSeq 와 비교한다. 저장 중 다른 글 수정 화면으로 옮기거나 화면을 떠났으면
  // 이동·오류 표시를 하지 않는다(B 에 쓰던 내용을 A 상세로 끌고 가 버리지 않게).
  onBeforeUnmount(() => {
    initSeq++
  })

  // 저장에 성공하면 saving 을 풀지 않는다. 상세로 옮겨 가는 동안 버튼이 다시 눌려 같은 글이 둘 생기는 것을 막는다.
  async function submit() {
    if (saving.value) return
    const mySeq = initSeq
    formError.value = ''
    errors.value = validatePost(form.value)
    if (Object.keys(errors.value).length) {
      void focusFirstInvalid()
      return
    }
    saving.value = true
    let savedId: number
    try {
      const postId = editId.value
      const saved =
        postId !== null ? await updatePost(postId, form.value) : await createPost(form.value)
      savedId = saved.id
    } catch (e) {
      if (mySeq !== initSeq) return
      saving.value = false
      const err = toApiError(e)
      // 400 은 입력 아래에 보인다. 서버 코드로 칸을 찾고, 검증 오류는 fieldErrors 로 찾는다.
      const field = POST_ERROR_FIELDS[err.code]
      if (field) errors.value = { [field]: err.message }
      else if (err.fieldErrors.length) errors.value = serverFieldErrors(err.fieldErrors)
      else if (err.code === 'NOT_AUTHOR') formError.value = '작성자만 고칠 수 있어요.'
      else if (err.code === 'POST_NOT_FOUND')
        formError.value = '글을 찾을 수 없어요. 이미 지워졌을 수 있어요.'
      else formError.value = err.message
      void focusFirstInvalid()
      return
    }
    if (mySeq !== initSeq) return
    draft.markSubmitted()
    try {
      await router.push({ name: 'PostDetail', params: { id: savedId } })
    } catch {
      formError.value = '글은 저장했어요. 커뮤니티의 내 활동에서 확인해 주세요.'
    }
  }

  function cancel() {
    if (window.history.state?.back) router.back()
    else
      router.push(
        editId.value !== null
          ? { name: 'PostDetail', params: { id: editId.value } }
          : { name: 'CommunityList' },
      )
  }

  return {
    isEdit,
    form,
    errors,
    formError,
    saving,
    loading,
    loadError,
    notEditable,
    isReview,
    roles,
    experimentOptions,
    init,
    onBlur: validation.onBlur,
    /** 운영자면 "상단에 고정" 칸을 보인다 */
    canPin: computed(() => auth.isAdmin),
    draftRestored: draft.restored,
    discardDraft: draft.discard,
    draftSavedAt: draft.lastSavedAt,
    leaveOpen: draft.leaveOpen,
    confirmLeave: draft.confirmLeave,
    onExperimentChange,
    submit,
    cancel,
  }
}

// 서버 검증 오류({ field, reason }) 중 입력칸이 있는 것만 칸 아래에 보인다.
function serverFieldErrors(fieldErrors: ApiError['fieldErrors']): PostFormErrors {
  const errors: PostFormErrors = {}
  for (const [field, reason] of Object.entries(fieldErrorMap(fieldErrors))) {
    if (isFormField(field)) errors[field] = reason
  }
  return errors
}

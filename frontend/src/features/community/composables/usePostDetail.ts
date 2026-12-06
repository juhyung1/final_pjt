import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { deletePost, getPost } from '@/api/posts'
import type { ApiError } from '@/types/api'
import type { Post } from '@/types/community'

/**
 * S-24 게시글 상세의 상태: 글 불러오기와 글 삭제. 댓글은 useComments 가 맡는다.
 * 수정·삭제 버튼은 서버가 준 mine 으로만 보인다. 익명 글은 작성자 id 가 응답에 없기 때문이다.
 */
export function usePostDetail() {
  const route = useRoute()
  const router = useRouter()
  const idParam = computed(() => route.params.id)
  const id = computed(() =>
    Array.isArray(idParam.value) ? (idParam.value[0] ?? '') : idParam.value,
  )

  const post = ref<Post | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const notFound = computed(() => error.value?.status === 404)

  // 글을 새로 부를 때와 화면을 떠날 때 올려서, 늦게 온 응답(글 삭제 뒤 목록 이동 포함)이 다른 화면의 사용자를 끌고 가지 않게 한다.
  let seq = 0
  async function load() {
    const mySeq = ++seq
    loading.value = true
    error.value = null
    post.value = null
    try {
      const data = await getPost(id.value)
      if (mySeq !== seq) return
      post.value = data
    } catch (e) {
      if (mySeq !== seq) return
      error.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  // --- 글 삭제 ---
  const deleteOpen = ref(false)
  const deleting = ref(false)
  const deleteError = ref('')
  async function onDeletePost() {
    const mySeq = seq
    const target = post.value
    if (!target) return
    deleting.value = true
    deleteError.value = ''
    try {
      await deletePost(id.value)
      if (mySeq !== seq) return
      deleteOpen.value = false
      router.push({ name: 'CommunityList', query: { board: target.boardType } })
    } catch (e) {
      if (mySeq !== seq) return
      deleteError.value = toApiError(e).message
    } finally {
      deleting.value = false
    }
  }

  onBeforeUnmount(() => {
    seq++
  })

  // 뒤로·앞으로 가기로 다른 글로 옮기면 Vue Router 가 이 화면을 다시 쓴다. 이전 글에 묶인 확인창을 닫은 뒤 새 글을 부른다.
  // (확인창이 열린 채 남으면 삭제가 지금 주소의 다른 글로 가고, 진행 중이던 요청 응답은 위 seq 확인으로 버린다.)
  // 댓글 영역은 글이 null 인 동안 치워졌다가 새 글이 오면 다시 만들어지므로 입력·수정 중이던 댓글도 함께 비워진다.
  // immediate watch 는 선언 순간 돌기 때문에 위의 ref 가 모두 만들어진 뒤인 맨 끝에 둔다.
  watch(
    () => (route.name === 'PostDetail' ? id.value : null),
    (value) => {
      if (value === null) return
      deleteOpen.value = false
      deleteError.value = ''
      load()
    },
    { immediate: true },
  )

  return {
    id,
    post,
    loading,
    error,
    notFound,
    load,
    deleteOpen,
    deleting,
    deleteError,
    onDeletePost,
  }
}

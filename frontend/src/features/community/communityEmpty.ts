// 커뮤니티 목록이 비었을 때의 문구. 조건을 건 경우와 글이 아직 없는 경우는 해야 할 일이 달라 문구를 나눈다.
// Vue 를 불러오지 않는 순수 함수라 노드 테스트로 확인한다.
export function communityEmptyCopy(hasFilter: boolean): { title: string; message: string } {
  return hasFilter
    ? { title: '조건에 맞는 글이 없어요', message: '다른 조건으로 찾아보거나 첫 글을 남겨 보세요.' }
    : {
        title: '첫 글을 남겨 보세요',
        message: '아직 올라온 글이 없어요. 실험 후기나 궁금한 점을 가볍게 남겨 보세요.',
      }
}

/**
 * 검수 처리 결과를 알리는 토스트 문구. 서버가 저장한 상태로 정한다(승인 요청이어도 값을 바꿨으면 "수정 승인").
 * 대기로 되돌리는 호출은 API 가 받지 않는다(승인·수정 승인·제외만). 되돌리는 길은 탭에서 다시 승인하는 것이라 문구로 안내한다.
 */
export function reviewToastMessage(
  reviewStatus: string | null | undefined,
  name: string,
): { title: string; description: string } {
  const target = name ? `"${name}"` : '이 항목'
  if (reviewStatus === 'EXCLUDED')
    return { title: '제외했어요', description: `${target}은 "제외" 탭에서 다시 승인할 수 있어요.` }
  if (reviewStatus === 'EDITED')
    return { title: '수정해서 승인했어요', description: `${target}은 "수정 승인" 탭에서 볼 수 있어요.` }
  return { title: '승인했어요', description: `${target}은 "승인" 탭에서 볼 수 있어요.` }
}

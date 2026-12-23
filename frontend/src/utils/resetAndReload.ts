/**
 * 검색창의 핏루트 표시를 눌렀을 때: 조건을 지우고 목록을 새로 받는다.
 * 목록은 조건(주소)이 바뀔 때만 스스로 다시 받으므로, 지울 것이 없어 조건이 그대로면 직접 부른다.
 */
export async function resetAndReload(
  conditions: () => unknown,
  reset: () => unknown,
  load: () => unknown,
): Promise<void> {
  const before = JSON.stringify(conditions())
  await reset()
  if (JSON.stringify(conditions()) === before) await load()
}

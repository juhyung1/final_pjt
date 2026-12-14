// AI 대기 중 새로고침해도 같은 작업을 이어서 기다리게 하는 주소 쿼리 규칙(순수 함수).
// 작업을 서버가 접수하면 주소에 ?aiJobId= 를 남기고, 화면이 열릴 때 이 값이 있으면 그 작업을 GET 으로 읽어 이어서 기다린다.
// 알림이 AI 작업 화면으로 보낼 때 쓰는 쿼리(notificationView 의 aiJobTarget)와 같은 이름이라 같은 열기 경로를 쓴다.

/** 쿼리 값에서 작업 id 를 읽는다. 숫자 문자열이 아니면 빈 문자열(= 이어 볼 작업이 없다). */
export function aiJobIdFromQuery(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' && /^\d+$/.test(first) ? first : ''
}

/**
 * 서버가 접수한 작업 id 를 주소에 남길 때의 새 쿼리. 이미 같은 값이면 null(주소를 바꾸지 않는다).
 * 다른 쿼리(직무·탭 등)는 그대로 둔다.
 */
export function queryWithAiJobId<T extends object>(
  query: T,
  jobId: number | null,
): (Omit<T, 'aiJobId'> & { aiJobId: string }) | null {
  if (jobId === null) return null
  const id = String(jobId)
  if (aiJobIdFromQuery((query as { aiJobId?: unknown }).aiJobId) === id) return null
  return { ...query, aiJobId: id }
}

/** 이어 볼 작업이 없어졌을 때(404·다른 사람 작업·다른 기능의 작업) aiJobId 만 뺀 새 쿼리. */
export function queryWithoutAiJobId<T extends object>(query: T): Omit<T, 'aiJobId'> {
  const rest = { ...query } as Record<string, unknown>
  delete rest.aiJobId
  return rest as Omit<T, 'aiJobId'>
}

/**
 * 주소의 aiJobId 가 지금 화면이 들고 있는 작업과 다른지. 같으면 이 화면이 방금 접수해 주소에 남긴 값이라
 * 다시 열면(버리고 GET) 대기 화면이 깜박이므로 다시 열지 않는다. 비어 있으면 열 작업이 없다.
 */
export function shouldOpenAiJob(queryValue: string, currentJobId: number | null): boolean {
  return queryValue !== '' && String(currentJobId) !== queryValue
}

import type { CoverQuestionInput } from '../../types/cover.ts'

/** 기다리는 동안 문항 또는 글이 바뀌었다면 늦게 온 초안이 사용자 글을 덮으면 안 된다. */
export function mayReplaceQuestions(
  snapshot: string | null,
  questions: CoverQuestionInput[],
): boolean {
  return snapshot === null
    ? questions.every((q) => !q.question.trim() && !q.text.trim())
    : snapshot === JSON.stringify(questions)
}

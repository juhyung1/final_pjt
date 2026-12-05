import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * 조건부 클래스를 합치고, 충돌하는 Tailwind 클래스는 뒤에 온 것으로 정리한다.
 * 템플릿 리터럴로 클래스를 이어 붙이지 말고 이 함수를 쓴다. (frontend/CLAUDE.md 3절)
 * 예: cn('px-4 py-2', isActive && 'bg-primary', props.class)
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

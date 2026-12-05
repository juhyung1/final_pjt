import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// tailwind-merge 는 text-caption 과 text-ink-soft 처럼 text- 로 시작하는 클래스가 글자 크기인지 색인지
// 이름만으로 알 수 없어 둘 중 앞의 것을 지워 버린다. styles/main.css 의 @theme 에 정의한 토큰 이름을
// 여기에 알려 준다. 토큰을 추가·변경하면 이 목록도 함께 고친다.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'caption',
        'label',
        'body-sm',
        'body-md',
        'body-lg',
        'title-sm',
        'title-md',
        'display',
      ],
      color: [
        'primary',
        'primary-soft',
        'primary-ink',
        'ink',
        'ink-soft',
        'ink-muted',
        'ink-faint',
        'white',
        'required',
        'line',
        'line-card',
        'surface-soft',
        'chip-neutral',
        'scrim',
        'danger-ink',
        'danger-line',
        'notice-soft',
        'notice-line',
        'notice-ink',
        'success-soft',
        'success-ink',
      ],
      font: ['heading', 'body', 'number'],
      radius: ['control', 'row', 'card', 'chip', 'modal', 'full'],
      shadow: ['modal'],
    },
  },
})

/**
 * 조건부 클래스를 합치고, 충돌하는 Tailwind 클래스는 뒤에 온 것으로 정리한다.
 * 템플릿 리터럴로 클래스를 이어 붙이지 말고 이 함수를 쓴다. (frontend/CLAUDE.md 3절)
 * 예: cn('px-4 py-2', isActive && 'bg-primary', props.class)
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

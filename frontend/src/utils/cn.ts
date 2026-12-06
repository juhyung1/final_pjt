import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// tailwind-merge 는 text-caption 과 text-ink-soft 처럼 text- 로 시작하는 클래스가 글자 크기인지 색인지
// 이름만으로 알 수 없어 둘 중 앞의 것을 지워 버린다. styles/main.css 의 @theme 에 정의한 토큰 이름을
// 여기에 알려 준다. 토큰을 추가·변경하면 이 목록도 함께 고친다.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'xs',
        'sm',
        'md',
        'lg',
        'xl',
        '2xl',
        'micro',
        'label',
        'body-md',
        'title-sm',
        'title-lg',
        'display',
      ],
      color: [
        'primary-50',
        'primary-100',
        'blue-300',
        'blue-400',
        'primary-500',
        'primary-600',
        'primary-700',
        'blue-800',
        'indigo-500',
        'purple-300',
        'coral-50',
        'coral-500',
        'coral-600',
        'coral-700',
        'mint-50',
        'mint-600',
        'amber-50',
        'amber-400',
        'amber-600',
        'black',
        'white',
        'neutral-0',
        'neutral-50',
        'neutral-100',
        'neutral-200',
        'neutral-300',
        'neutral-500',
        'neutral-700',
        'neutral-900',
        'success-50',
        'success-600',
        'danger-50',
        'danger-600',
        'danger-700',
        'warning-50',
        'warning-600',
        'text',
        'text-muted',
        'text-inverse',
        'bg',
        'surface',
        'border',
        'border-strong',
        'link',
        'focus',
        'notify-feedback',
        'notify-team',
        'notify-comment',
        'notify-follow',
        'notify-ai-success',
        'notify-ai-fail',
        'notify-deadline',
        'ink',
        'ink-soft',
        'ink-muted',
        'ink-faint',
        'line',
        'line-card',
        'line-soft',
        'surface-soft',
        'chip-neutral',
        'chip-idle',
        'danger-ink',
        'danger-line',
        'notice-line',
        'scrim',
      ],
      font: ['heading', 'body', 'component'],
      radius: ['sm', 'md', 'lg', 'full', 'control', 'row', 'chip', 'dialog', 'modal', 'fab'],
      shadow: ['sm', 'md', 'lg', 'modal', 'confirm', 'dialog', 'toast', 'fab'],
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

// 모바일 전체 메뉴의 한 줄 모양. 메뉴 목록(AppMobileMenu)과 계정 구역(AppMobileMenuAccount)이 같이 쓴다.
import { cn } from '@/utils/cn'

export const MOBILE_MENU_ITEM =
  'flex min-h-11 items-center rounded-md px-4 py-2 font-component text-md font-semibold no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100'

export const mobileMenuItemClass = (active: boolean) =>
  cn(MOBILE_MENU_ITEM, active ? 'bg-primary-50 text-primary-800' : 'text-text')

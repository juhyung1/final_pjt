// 멘토 신청 API (WT-07, API 명세 2.18). 회원: 신청·내 최근 신청. 운영자: 목록·승인·반려.
import http from './http'
import type {
  AdminMentorApplicationPage,
  MentorApplicationForm,
  MentorApplicationStatus,
  MyMentorApplication,
} from '@/types/mentor'

export const MENTOR_FIELD_MAX = 30
export const MENTOR_CAREER_MAX = 100
export const MENTOR_INTRO_MAX = 500
export const MENTOR_REJECT_REASON_MAX = 200

/** 신청한 적이 없으면 서버가 204 를 주므로 null. */
export async function fetchMyMentorApplication(): Promise<MyMentorApplication | null> {
  const { data } = await http.get<MyMentorApplication | ''>('/mentor-applications/me')
  return data === '' || data == null ? null : data
}

export async function applyForMentor(form: MentorApplicationForm): Promise<MyMentorApplication> {
  return (await http.post<MyMentorApplication>('/mentor-applications', form)).data
}

export async function listMentorApplications(
  status: MentorApplicationStatus,
  page = 0,
  size = 20,
): Promise<AdminMentorApplicationPage> {
  return (
    await http.get<AdminMentorApplicationPage>('/admin/mentor-applications', {
      params: { status, page, size },
    })
  ).data
}

export async function approveMentorApplication(id: number): Promise<void> {
  await http.post(`/admin/mentor-applications/${id}/approve`)
}

export async function rejectMentorApplication(id: number, reason: string): Promise<void> {
  await http.post(
    `/admin/mentor-applications/${id}/reject`,
    reason.trim() ? { reason: reason.trim() } : undefined,
  )
}

import { apiRequest, MessengerApiError } from './messenger-api'
import type { ChatSummary } from './messenger-api'

type GroupResponse = Pick<ChatSummary, 'id' | 'title' | 'members'>

function failure(error: unknown, fallback: string) {
  if (error instanceof MessengerApiError) {
    if (error.status === 403) return new Error('У вас нет прав на это действие.')
    if (error.status === 400) return new Error('В группе может быть не больше 200 участников.')
    if (error.status === 422) return new Error('Проверьте название: от 1 до 100 символов.')
  }
  return new Error(fallback)
}

const json = { 'Content-Type': 'application/json' }

export async function createGroup(title: string, memberIds: string[]) {
  try {
    return await apiRequest<GroupResponse>('/chat/group', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ title, member_ids: memberIds }),
    })
  } catch (error) {
    throw failure(error, 'Не удалось создать группу. Попробуйте ещё раз.')
  }
}

export async function renameGroup(chatId: string, title: string) {
  try {
    return await apiRequest<GroupResponse>(`/chat/group/${encodeURIComponent(chatId)}`, {
      method: 'PATCH',
      headers: json,
      body: JSON.stringify({ title }),
    })
  } catch (error) {
    throw failure(error, 'Не удалось переименовать группу.')
  }
}

export async function addGroupMembers(chatId: string, userIds: string[]) {
  try {
    return await apiRequest<GroupResponse>(`/chat/group/${encodeURIComponent(chatId)}/members`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ user_ids: userIds }),
    })
  } catch (error) {
    throw failure(error, 'Не удалось добавить участников.')
  }
}

/** Removes a member, or leaves the group when the id is your own. */
export async function removeGroupMember(chatId: string, userId: string) {
  try {
    await apiRequest<void>(`/chat/group/${encodeURIComponent(chatId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' })
  } catch (error) {
    throw failure(error, 'Не удалось выполнить действие.')
  }
}

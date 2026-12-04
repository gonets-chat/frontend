export type ChatDraft = { text: string; clientId?: string }

const memory = new Map<string, ChatDraft>()
const empty: ChatDraft = { text: '' }

function draftKey(userId: string, chatId: string) {
  return 'gonets-chat-draft-v1:' + userId + ':' + chatId
}

export function readChatDraft(userId: string | undefined, chatId: string): ChatDraft {
  if (!userId) return empty
  const key = draftKey(userId, chatId)
  const fallback = memory.get(key)
  if (fallback) return fallback
  try {
    const draft: Partial<ChatDraft> | null = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof draft?.text === 'string') {
      return { text: draft.text, clientId: typeof draft.clientId === 'string' ? draft.clientId : undefined }
    }
    return empty
  } catch {
    return empty
  }
}

export function writeChatDraft(userId: string | undefined, chatId: string, draft: ChatDraft) {
  if (!userId) return
  const key = draftKey(userId, chatId)
  try {
    if (draft.text) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
    memory.delete(key)
  } catch {
    memory.set(key, draft)
  }
}

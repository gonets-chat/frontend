import { useEffect, useState } from 'react'
import { decryptFile, useE2E } from '../app/e2e'
import { attachmentPath, readMessage } from './messenger-api'
import type { ChatMessage } from './messenger-api'

/** The message as shown, re-rendered when it gets decrypted. */
export function useShownMessage(message: ChatMessage) {
  useE2E()
  return readMessage(message)
}

const fileUrls = new Map<string, Promise<string>>()

/**
 * A link to the attachment: the server's for a plain file; for an encrypted one, the file
 * downloaded, decrypted here and kept as a blob link.
 */
export function useFileUrl(message: ChatMessage) {
  const plain = message.localFile ?? (message.attachment && !message.e2e && !message.pending ? attachmentPath(message) : undefined)
  const k = message.fileKey?.k
  const i = message.fileKey?.i
  const path = attachmentPath(message)
  const id = message.id
  const type = message.attachment?.media_type ?? 'application/octet-stream'
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    if (plain || !k || !i) return
    let alive = true
    let loading = fileUrls.get(id)
    if (!loading) {
      loading = fetch(path, { credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error(String(response.status))
          return response.arrayBuffer()
        })
        .then((data) => decryptFile(data, { k, i }, type))
        .then((blob) => URL.createObjectURL(blob))
      loading.catch(() => fileUrls.delete(id))
      fileUrls.set(id, loading)
    }
    loading.then((value) => { if (alive) setUrl(value) }, () => undefined)
    return () => { alive = false }
  }, [plain, k, i, type, path, id])

  return plain ?? url
}

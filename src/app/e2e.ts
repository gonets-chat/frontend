/**
 * End-to-end encryption of messages, in the browser only.
 *
 * Each person has an ECDH P-256 key pair. The public key is on the server; the private key
 * lives in this browser (IndexedDB, not extractable) and, for other devices, on the server
 * as a backup encrypted with a password the server never sees (PBKDF2 → AES-GCM).
 *
 * A message is encrypted with a fresh random AES-GCM key. That key is wrapped for every
 * member of the chat, sender included: ECDH between a one-time key (epk) and the member's
 * public key, then HKDF → AES-GCM. A file gets its own key, kept inside the message cipher,
 * so a forwarded file needs no re-encryption.
 */
import { useSyncExternalStore } from 'react'
import { apiRequest, MessengerApiError } from '../pages/messenger-api'

export type E2EPayload = { v: 1; epk: string; iv: string; data: string; keys: Record<string, string> }
type Backup = { salt: string; iv: string; data: string; iterations: number }
type ServerKey = { public_key: string; backup: Backup }
type MemberKey = { user_id: string; public_key: string | null }

/** What a message holds inside its cipher. */
export type SecretContent = {
  /** Text. */
  t: string
  /** Quote of the message replied to. */
  r?: string
  /** File: real name, its key and iv. */
  f?: { n: string; k: string; i: string }
}

/**
 * none: encryption isn't on for this account; locked: it is, but this browser has no key yet
 * (password needed); ready: messages can be read here.
 */
export type E2EStatus = 'loading' | 'none' | 'locked' | 'ready'

const ITERATIONS = 600_000
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
const INFO = new TextEncoder().encode('openverse-e2e-v1')

let state: { status: E2EStatus; userId?: string; publicKey?: string; privateKey?: CryptoKey; backup?: Backup } = { status: 'loading' }
let version = 0
const listeners = new Set<() => void>()
let snapshot = { status: state.status, version }

function changed() {
  version += 1
  snapshot = { status: state.status, version }
  listeners.forEach((listener) => listener())
}

let changeQueued = false

/** Many messages decrypt at once: one re-render for the lot. */
function scheduleChange() {
  if (changeQueued) return
  changeQueued = true
  setTimeout(() => {
    changeQueued = false
    changed()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Encryption status; re-renders when it changes or more messages have been decrypted. */
export function useE2E() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function e2eStatus() {
  return state.status
}

// --- base64url ---

export function toB64(bytes: ArrayBuffer | Uint8Array) {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binary = ''
  for (let index = 0; index < array.length; index += 0x8000) binary += String.fromCharCode(...array.subarray(index, index + 0x8000))
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function fromB64(text: string) {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

const random = (length: number) => crypto.getRandomValues(new Uint8Array(length))

// --- the key kept in this browser ---

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('openverse-e2e', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('keys')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function store<T>(mode: IDBTransactionMode, run: (keys: IDBObjectStore) => IDBRequest<T>) {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction('keys', mode).objectStore('keys'))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

type LocalKey = { publicKey: string; privateKey: CryptoKey }

const readLocal = (userId: string) => store<LocalKey | undefined>('readonly', (keys) => keys.get(userId))
const writeLocal = (userId: string, key: LocalKey) => store('readwrite', (keys) => keys.put(key, userId))

/** Forgets this browser's copy of the key (on sign-out). The backup on the server stays. */
export async function forgetE2E() {
  const userId = state.userId
  state = { status: 'loading' }
  opened.clear()
  changed()
  if (userId) await store('readwrite', (keys) => keys.delete(userId)).catch(() => undefined)
}

/** Finds out whether this account uses encryption and whether this browser holds its key. */
export async function startE2E(userId: string) {
  if (state.userId === userId && state.status !== 'loading') return
  state = { status: 'loading', userId }
  changed()
  let server: ServerKey | undefined
  try {
    server = await apiRequest<ServerKey>('/users/me/e2e-key', {})
  } catch (error) {
    if (!(error instanceof MessengerApiError && error.status === 404)) throw error
  }
  if (state.userId !== userId) return
  if (!server) {
    state = { status: 'none', userId }
  } else {
    const local = await readLocal(userId).catch(() => undefined)
    // A key replaced on another device makes this browser's copy useless.
    state = local?.publicKey === server.public_key
      ? { status: 'ready', userId, publicKey: local.publicKey, privateKey: local.privateKey, backup: server.backup }
      : { status: 'locked', userId, publicKey: server.public_key, backup: server.backup }
  }
  opened.clear()
  changed()
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

async function keepPrivate(userId: string, publicKey: string, pkcs8: ArrayBuffer, backup: Backup) {
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, ECDH, false, ['deriveBits'])
  await writeLocal(userId, { publicKey, privateKey })
  state = { status: 'ready', userId, publicKey, privateKey, backup }
  opened.clear()
  changed()
}

/**
 * Turns encryption on, or replaces the key (`replace`): a new pair, its backup under the
 * password. With a new key, messages encrypted for the old one can't be read any more.
 */
export async function createE2EKey(password: string) {
  const userId = state.userId
  if (!userId) throw new Error('Сначала войдите в аккаунт.')
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])
  const publicKey = toB64(await crypto.subtle.exportKey('raw', pair.publicKey))
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey)
  const salt = random(16)
  const iv = random(12)
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await passwordKey(password, salt, ITERATIONS), pkcs8)
  const backup: Backup = { salt: toB64(salt), iv: toB64(iv), data: toB64(secret), iterations: ITERATIONS }
  await apiRequest<ServerKey>('/users/me/e2e-key', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ public_key: publicKey, backup }),
  })
  chatKeys.clear()
  await keepPrivate(userId, publicKey, pkcs8, backup)
}

/** Opens the backup with the password, on a new device or after signing in again. */
export async function unlockE2E(password: string) {
  const { userId, publicKey, backup } = state
  if (!userId || !publicKey || !backup) throw new Error('Шифрование ещё не включено.')
  let pkcs8: ArrayBuffer
  try {
    const key = await passwordKey(password, fromB64(backup.salt), backup.iterations)
    pkcs8 = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(backup.iv) }, key, fromB64(backup.data))
  } catch {
    throw new Error('Неверный пароль ключа.')
  }
  await keepPrivate(userId, publicKey, pkcs8, backup)
}

// --- keys of a chat's members ---

const chatKeys = new Map<string, Promise<MemberKey[]>>()

function membersOf(chatId: string, fresh = false) {
  if (fresh) chatKeys.delete(chatId)
  let keys = chatKeys.get(chatId)
  if (!keys) {
    keys = apiRequest<MemberKey[]>(`/chat/${encodeURIComponent(chatId)}/keys`, {})
    keys.catch(() => chatKeys.delete(chatId))
    chatKeys.set(chatId, keys)
  }
  return keys
}

/** Whether new messages in this chat are encrypted: every member has turned it on. */
export async function chatEncrypted(chatId: string, fresh = false) {
  const members = await membersOf(chatId, fresh)
  return members.length > 0 && members.every(({ public_key }) => public_key)
}

async function wrapKey(epk: CryptoKey, publicKey: string) {
  const peer = await crypto.subtle.importKey('raw', fromB64(publicKey), ECDH, false, [])
  return sharedKey(epk, peer)
}

async function sharedKey(privateKey: CryptoKey, publicKey: CryptoKey) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256)
  const hkdf = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: INFO }, hkdf, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/**
 * Encrypts for every member of the chat, or returns null when someone hasn't turned
 * encryption on (then the message goes as plain text, as before).
 */
export async function encryptFor(chatId: string, content: SecretContent, fresh = false): Promise<E2EPayload | null> {
  const members = await membersOf(chatId, fresh)
  if (!members.length || members.some(({ public_key }) => !public_key)) return null
  const messageKey = random(32)
  const iv = random(12)
  const aes = await crypto.subtle.importKey('raw', messageKey, 'AES-GCM', false, ['encrypt'])
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(content)))
  const once = await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])
  const keys: Record<string, string> = {}
  for (const { user_id, public_key } of members) {
    const wrapIv = random(12)
    const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wrapIv }, await wrapKey(once.privateKey, public_key!), messageKey)
    keys[user_id] = toB64(new Uint8Array([...wrapIv, ...new Uint8Array(wrapped)]))
  }
  return { v: 1, epk: toB64(await crypto.subtle.exportKey('raw', once.publicKey)), iv: toB64(iv), data: toB64(data), keys }
}

/** Runs `send` with a cipher for the chat; if the members changed meanwhile, once more with fresh keys. */
export async function withCipher<T>(chatId: string, content: SecretContent, send: (e2e: E2EPayload | null) => Promise<T>) {
  try {
    return await send(await encryptFor(chatId, content))
  } catch (error) {
    if (!isKeysChanged(error)) throw error
    return send(await encryptFor(chatId, content, true))
  }
}

export class KeysChangedError extends Error {}

function isKeysChanged(error: unknown) {
  return error instanceof KeysChangedError || error instanceof MessengerApiError && error.status === 409
}

export async function decrypt(e2e: E2EPayload): Promise<SecretContent> {
  const { userId, privateKey } = state
  const wrapped = userId ? e2e.keys[userId] : undefined
  if (!privateKey || !wrapped) throw new Error('no key')
  const bytes = fromB64(wrapped)
  const epk = await crypto.subtle.importKey('raw', fromB64(e2e.epk), ECDH, false, [])
  const unwrap = await sharedKey(privateKey, epk)
  const messageKey = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, unwrap, bytes.slice(12))
  const aes = await crypto.subtle.importKey('raw', messageKey, 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(e2e.iv) }, aes, fromB64(e2e.data))
  const content = JSON.parse(new TextDecoder().decode(plain)) as SecretContent
  if (typeof content?.t !== 'string') throw new Error('bad content')
  return content
}

// --- files ---

export async function encryptFile(file: Blob) {
  const key = random(32)
  const iv = random(12)
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, await file.arrayBuffer())
  return { blob: new Blob([data], { type: 'application/octet-stream' }), key: toB64(key), iv: toB64(iv) }
}

export async function decryptFile(data: ArrayBuffer, file: { k: string; i: string }, type: string) {
  const aes = await crypto.subtle.importKey('raw', fromB64(file.k), 'AES-GCM', false, ['decrypt'])
  return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(file.i) }, aes, data)], { type })
}

// --- decrypted messages, kept for rendering ---

/** 'open': decrypted; 'locked': this browser has no key yet; 'unreadable': not for this key. */
export type Opened = { state: 'open'; content: SecretContent } | { state: 'pending' | 'locked' | 'unreadable' }

const opened = new Map<string, Opened>()

/** The decrypted content of a message; starts decrypting and re-renders users of useE2E when done. */
export function opening(id: string, e2e: E2EPayload): Opened {
  if (state.status === 'locked' || state.status === 'none') return { state: 'locked' }
  if (state.status !== 'ready') return { state: 'pending' }
  const cacheKey = id + ':' + e2e.iv
  const known = opened.get(cacheKey)
  if (known) return known
  const pending: Opened = { state: 'pending' }
  opened.set(cacheKey, pending)
  void decrypt(e2e).then(
    (content) => opened.set(cacheKey, { state: 'open', content }),
    () => opened.set(cacheKey, { state: 'unreadable' }),
  ).finally(scheduleChange)
  return pending
}

/** Decrypts now (for notifications, which aren't rendered by React). */
export async function openNow(e2e: E2EPayload) {
  if (state.status !== 'ready') return undefined
  return decrypt(e2e).catch(() => undefined)
}

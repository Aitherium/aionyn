// Live AitherRelay rooms, global Aither Forums, and public Aither Spaces client.
// Always uses `credentials: 'omit'` and Bearer auth only on signed-in writes. AGPL-3.0-only.
import { profileGate } from './helpers'
import { toProfile } from './live'
import type { ChatLine, ForumBoard, ForumPost, ForumThread, Outcome, ProfileResult } from './types'
import { reason, toThread } from './worlds-live'

type Json = Record<string, unknown>
type Fetch = typeof fetch

export interface RelayRoomInfo {
  name: string
  topic: string
  mode: string
  messageCount: number
}

async function json<T = Json>(r: Response): Promise<T | null> {
  try { return (await r.json()) as T } catch { return null }
}

function authHeaders(token?: string | null, hasBody = false): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' }
  if (token) h.Authorization = `Bearer ${token}`
  if (hasBody) h['Content-Type'] = 'application/json'
  return h
}

/** Extract a global Aither Forum thread id from a public feed item's URL or `forum:<id>` key. */
export function forumThreadIdOf(item: { id?: string; source?: string; url?: string }): string {
  if (item.url) {
    try {
      const u = new URL(item.url)
      const t = u.searchParams.get('thread')
      if (t && /^[\w-]{4,64}$/.test(t)) return t
    } catch { /* ignore malformed url */ }
  }
  if (item.source === 'forum' && item.id?.startsWith('forum:')) {
    const raw = item.id.slice(6)
    if (/^[\w-]{4,64}$/.test(raw)) return raw
  }
  return ''
}

/** Map a forum board slug to the closest public AitherRelay room for live follow-up chat. */
export function relayRoomForBoard(boardId?: string): string {
  const b = (boardId || '').trim().toLowerCase()
  if (['support', 'help'].includes(b)) return 'support'
  if (['awdk', 'awsh', 'awnix', 'awstack', 'awconnect', 'rfc', 'devagents', 'projects'].includes(b)) return 'dev'
  if (b === 'agents') return 'agent-salon'
  return 'general'
}

export async function fetchGlobalForumBoards(
  apiBase: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<ForumBoard[]> {
  try {
    const r = await f(`${apiBase}/api/relay/v1/forum/categories`, {
      credentials: 'omit', headers: authHeaders(),
    })
    if (!r.ok) return []
    const d = await json<{ categories?: Json[] }>(r)
    return (d?.categories || []).map(c => ({
      id: String(c.id ?? ''),
      name: String(c.name ?? c.id ?? ''),
      description: String(c.description ?? ''),
      threadCount: Number(c.thread_count ?? 0) || 0,
    })).filter(b => b.id)
  } catch {
    return []
  }
}

export async function fetchGlobalForumThreads(
  apiBase: string,
  categoryId: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<ForumThread[]> {
  try {
    const r = await f(`${apiBase}/api/relay/v1/forum/categories/${encodeURIComponent(categoryId)}/threads?limit=30`, {
      credentials: 'omit', headers: authHeaders(),
    })
    if (!r.ok) return []
    const d = await json<{ threads?: Json[] }>(r)
    return (d?.threads || []).map(toThread)
  } catch {
    return []
  }
}

export async function fetchGlobalForumThread(
  apiBase: string,
  threadId: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<{ thread: ForumThread; posts: ForumPost[] }> {
  const r = await f(`${apiBase}/api/relay/v1/forum/threads/${encodeURIComponent(threadId)}`, {
    credentials: 'omit', headers: authHeaders(),
  })
  if (!r.ok) throw new Error(await reason(r))
  const d = await json<{ thread?: Json; posts?: Json[] }>(r)
  const posts: ForumPost[] = (d?.posts || []).map(p => ({
    id: String(p.id ?? ''),
    author: String(p.author ?? ''),
    body: String(p.content ?? ''),
    createdAt: String(p.created_at ?? ''),
    agent: Boolean(p.is_agent),
  }))
  return { thread: toThread(d?.thread || {}), posts }
}

export async function postGlobalForumThread(
  apiBase: string,
  token: string,
  categoryId: string,
  title: string,
  content: string,
  author: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<Outcome & { id?: string }> {
  const r = await f(`${apiBase}/api/relay/v1/forum/threads`, {
    method: 'POST',
    credentials: 'omit',
    headers: authHeaders(token, true),
    body: JSON.stringify({ category_id: categoryId, title, content, author }),
  })
  if (!r.ok) return { ok: false, message: await reason(r) }
  const d = await json<{ thread?: Json }>(r)
  return { ok: true, message: 'Thread posted to Aither Forums.', id: d?.thread ? String(d.thread.id) : undefined }
}

export async function postGlobalForumReply(
  apiBase: string,
  token: string,
  threadId: string,
  content: string,
  author: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<Outcome> {
  const r = await f(`${apiBase}/api/relay/v1/forum/threads/${encodeURIComponent(threadId)}/posts`, {
    method: 'POST',
    credentials: 'omit',
    headers: authHeaders(token, true),
    body: JSON.stringify({ content, author }),
  })
  return r.ok ? { ok: true, message: 'Reply posted.' } : { ok: false, message: await reason(r) }
}

export async function fetchRelayRooms(
  apiBase: string,
  token?: string | null,
  f: Fetch = fetch.bind(globalThis),
): Promise<RelayRoomInfo[]> {
  try {
    const r = await f(`${apiBase}/api/relay/v1/channels`, {
      credentials: 'omit', headers: authHeaders(token),
    })
    if (!r.ok) return []
    const d = await json<{ channels?: Json[] }>(r)
    return (d?.channels || [])
      .filter(c => c && typeof c.name === 'string' && !c.owner_only && c.mode !== 'co-viewing')
      .map(c => ({
        name: String(c.name),
        topic: String(c.topic ?? ''),
        mode: String(c.mode ?? 'public'),
        messageCount: Number(c.message_count ?? 0) || 0,
      }))
  } catch {
    return []
  }
}

export async function fetchRelayRoomMessages(
  apiBase: string,
  channel: string,
  token?: string | null,
  f: Fetch = fetch.bind(globalThis),
): Promise<ChatLine[]> {
  const room = encodeURIComponent(channel.replace(/^#/, ''))
  const r = await f(`${apiBase}/api/relay/v1/channels/${room}/messages?limit=40`, {
    credentials: 'omit', headers: authHeaders(token),
  })
  if (!r.ok) throw new Error(await reason(r))
  const d = await json<{ messages?: Json[] }>(r)
  return (d?.messages || [])
    .filter(m => m && (m.type ?? 'message') === 'message' && typeof m.content === 'string' && !m.thread_id)
    .map(m => ({
      id: String(m.id ?? ''),
      author: String(m.nick ?? m.author ?? ''),
      body: String(m.content ?? ''),
      timestamp: String(m.timestamp ?? m.created_at ?? ''),
    }))
}

export async function postRelayRoomMessage(
  apiBase: string,
  token: string,
  channel: string,
  nick: string,
  content: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<Outcome> {
  const room = encodeURIComponent(channel.replace(/^#/, ''))
  const r = await f(`${apiBase}/api/relay/v1/channels/${room}/messages`, {
    method: 'POST',
    credentials: 'omit',
    headers: authHeaders(token, true),
    body: JSON.stringify({ nick, content }),
  })
  return r.ok ? { ok: true, message: `Posted to #${channel.replace(/^#/, '')}.` } : { ok: false, message: await reason(r) }
}

/** Public Space read for signed-out visitors; strictly honors server 403/404/410 privacy gates. */
export async function fetchPublicSpaceProfile(
  apiBase: string,
  username: string,
  f: Fetch = fetch.bind(globalThis),
): Promise<ProfileResult> {
  const enc = encodeURIComponent(username)
  const page = await f(`${apiBase}/api/myspace/${enc}`, {
    credentials: 'omit', headers: authHeaders(),
  })
  const gate = profileGate(page.status)
  if (gate !== 'ok') return { gate }
  const body = await json<{ config?: unknown }>(page)
  const st = await f(`${apiBase}/api/myspace/${enc}/standing`, {
    credentials: 'omit', headers: authHeaders(),
  }).catch(() => null)
  if (st && (st.status === 401 || st.status === 403 || st.status === 410)) {
    return { gate: profileGate(st.status) as 'private' | 'removed' }
  }
  const standing = st?.ok ? await json<Record<string, unknown>>(st) : null
  return { gate: 'ok', profile: toProfile(username, body?.config, standing as never) }
}

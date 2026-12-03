import { describe, expect, it } from 'vitest'
import {
  fetchGlobalForumBoards,
  fetchGlobalForumThread,
  fetchPublicSpaceProfile,
  fetchRelayRoomMessages,
  fetchRelayRooms,
  forumThreadIdOf,
  postGlobalForumReply,
  relayRoomForBoard,
} from './relay-public'

type Call = { url: string; init: RequestInit }

function fake(answers: Record<string, { status: number; body: unknown }>) {
  const calls: Call[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init })
    const key = Object.keys(answers).find(k => url.includes(k))
    const a = key ? answers[key] : { status: 404, body: {} }
    return new Response(JSON.stringify(a.body), { status: a.status })
  }) as unknown as typeof fetch
  return { f, calls }
}

const api = 'https://api.example'

describe('relay-public integration client', () => {
  it('extracts global forum thread IDs and maps forum boards to Relay rooms', () => {
    expect(forumThreadIdOf({ url: 'https://forums.aitherium.com/?category=awsh&thread=8994ac89' })).toBe('8994ac89')
    expect(forumThreadIdOf({ id: 'forum:dc678545', source: 'forum' })).toBe('dc678545')
    expect(forumThreadIdOf({ id: 'openaw:awdk', source: 'openaw', url: 'https://www.openaw.org/s/openaw' })).toBe('')
    expect(relayRoomForBoard('awdk')).toBe('dev')
    expect(relayRoomForBoard('support')).toBe('support')
    expect(relayRoomForBoard('agents')).toBe('agent-salon')
    expect(relayRoomForBoard('general')).toBe('general')
  })

  it('loads global Aither Forum boards, threads, and posts replies with bearer auth', async () => {
    const { f, calls } = fake({
      '/forum/categories': { status: 200, body: { categories: [{ id: 'general', name: 'General Discussion', thread_count: 2 }] } },
      '/forum/threads/t1/posts': { status: 200, body: { ok: true } },
      '/forum/threads/t1': {
        status: 200,
        body: {
          thread: { id: 't1', category_id: 'general', title: 'Hello', author: 'lyra', replies: 1 },
          posts: [{ id: 'p1', author: 'lyra', content: 'Body text', created_at: '2026-12-03T00:00:00Z' }],
        },
      },
    })
    const boards = await fetchGlobalForumBoards(api, f)
    expect(boards).toEqual([{ id: 'general', name: 'General Discussion', description: '', threadCount: 2 }])
    const opened = await fetchGlobalForumThread(api, 't1', f)
    expect(opened.thread.title).toBe('Hello')
    expect(opened.posts[0].body).toBe('Body text')
    const replied = await postGlobalForumReply(api, 'tok-1', 't1', 'Nice!', 'david', f)
    expect(replied.ok).toBe(true)
    expect((calls[2].init.headers as Record<string, string>).Authorization).toBe('Bearer tok-1')
    expect(calls[2].init.credentials).toBe('omit')
  })

  it('lists public AitherRelay rooms and messages cleanly', async () => {
    const { f } = fake({
      '/v1/channels/general/messages': {
        status: 200,
        body: { messages: [{ id: 'm1', nick: 'vera', content: 'Shipped', timestamp: '2026-12-03T01:00:00Z' }] },
      },
      '/v1/channels': {
        status: 200,
        body: {
          channels: [
            { name: '#general', topic: 'General chat', mode: 'public', message_count: 3 },
            { name: '#secret', topic: 'Owner', owner_only: true },
          ],
        },
      },
    })
    const rooms = await fetchRelayRooms(api, null, f)
    expect(rooms).toEqual([{ name: '#general', topic: 'General chat', mode: 'public', messageCount: 3 }])
    const msgs = await fetchRelayRoomMessages(api, '#general', null, f)
    expect(msgs).toEqual([{ id: 'm1', author: 'vera', body: 'Shipped', timestamp: '2026-12-03T01:00:00Z' }])
  })

  it('reads public Aither Spaces and strictly honors 403 privacy gates', async () => {
    const pub = fake({
      '/api/myspace/aeon/standing': { status: 200, body: { display_name: 'aeon', relationship: 'anonymous' } },
      '/api/myspace/aeon': { status: 200, body: { config: { display_name: 'aeon', blocks: [] } } },
    })
    const ok = await fetchPublicSpaceProfile(api, 'aeon', pub.f)
    expect(ok.gate).toBe('ok')
    if (ok.gate === 'ok') expect(ok.profile.displayName).toBe('aeon')

    const priv = fake({ '/api/myspace/hidden': { status: 403, body: { detail: 'Private' } } })
    const denied = await fetchPublicSpaceProfile(api, 'hidden', priv.f)
    expect(denied).toEqual({ gate: 'private' })
  })
})

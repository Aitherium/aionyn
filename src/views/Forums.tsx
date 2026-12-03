// Top-level Forums (`#/forums`, `#/forums/<threadId>`): global Aither Forums + World forums + openAW RFCs.
// AGPL-3.0-only.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { previewFor } from '../api/excerpt'
import { ago } from '../api/helpers'
import { OPENAW_SSO_URL, fetchPublicFeed, type PublicFeedItem } from '../api/public'
import {
  fetchGlobalForumBoards,
  fetchGlobalForumThread,
  fetchGlobalForumThreads,
  forumThreadIdOf,
  postGlobalForumReply,
  postGlobalForumThread,
  relayRoomForBoard,
} from '../api/relay-public'
import type { ForumBoard, ForumPost, ForumThread, NetworkClient, World } from '../api/types'
import { Markdown } from '../components/Markdown'
import { permalinkOf } from '../components/PostActions'

interface UnifiedThread extends ForumThread {
  worldSlug: string // '' = global Aither Forum
  worldName: string
  boardName: string
}

interface OpenThreadState {
  slug: string
  worldName: string
  thread: ForumThread
  posts: ForumPost[]
}

export function ForumsView({
  client,
  apiBase,
  token = null,
  me = '',
  initialThreadId = '',
  signIn,
  go,
}: {
  client: NetworkClient | null
  apiBase: string
  token?: string | null
  me?: string
  initialThreadId?: string
  signIn: () => void
  go?: (hash: string) => void
}) {
  const [worlds, setWorlds] = useState<World[]>([])
  const [globalBoards, setGlobalBoards] = useState<ForumBoard[]>([])
  const [boardsByWorld, setBoardsByWorld] = useState<Record<string, ForumBoard[]>>({})
  const [threads, setThreads] = useState<UnifiedThread[]>([])
  const [publicItems, setPublicItems] = useState<PublicFeedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [boardFilter, setBoardFilter] = useState('all')
  const [open, setOpen] = useState<OpenThreadState | null>(null)
  const [openingId, setOpeningId] = useState('')
  const [reply, setReply] = useState('')
  const [targetWorld, setTargetWorld] = useState('')
  const [targetBoard, setTargetBoard] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)
  const [copied, setCopied] = useState('')

  const copyLink = async (id: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(id) } catch { setCopied('') }
  }

  useEffect(() => {
    let live = true
    setLoading(true)

    const loadGlobalForum = async (): Promise<UnifiedThread[]> => {
      const boards = await fetchGlobalForumBoards(apiBase)
      if (!live) return []
      setGlobalBoards(boards)
      const active = boards.filter(b => b.threadCount > 0).slice(0, 10)
      const out: UnifiedThread[] = []
      await Promise.all(active.map(async b => {
        const ts = await fetchGlobalForumThreads(apiBase, b.id)
        for (const t of ts) {
          out.push({ ...t, worldSlug: '', worldName: 'Aither Forums', boardName: b.name })
        }
      }))
      if (live && boards.length > 0 && !targetBoard) {
        setTargetWorld('')
        setTargetBoard(boards[0].id)
      }
      return out
    }

    const loadPublic = fetchPublicFeed(apiBase).then(r => {
      if (!live) return
      setPublicItems(r.data.filter(i => i.source === 'forum' || i.source === 'openaw'))
    })

    const loadMember = async (): Promise<UnifiedThread[]> => {
      if (!client) {
        if (live) { setWorlds([]); setBoardsByWorld({}) }
        return []
      }
      try {
        const ws = await client.worlds()
        if (!live) return []
        setWorlds(ws)
        const bMap: Record<string, ForumBoard[]> = {}
        const all: UnifiedThread[] = []
        await Promise.all(ws.slice(0, 6).map(async w => {
          try {
            const bs = await client.world.boards(w.slug)
            bMap[w.slug] = bs
            await Promise.all(bs.slice(0, 4).map(async b => {
              try {
                const ts = await client.world.threads(w.slug, b.id)
                for (const t of ts) {
                  all.push({ ...t, worldSlug: w.slug, worldName: w.name, boardName: b.name })
                }
              } catch { /* board unreadable */ }
            }))
          } catch { /* workspace without forum yet */ }
        }))
        if (live) setBoardsByWorld(bMap)
        return all
      } catch {
        return []
      }
    }

    Promise.all([loadGlobalForum(), loadMember(), loadPublic]).then(([globalTs, worldTs]) => {
      if (!live) return
      const merged = [...globalTs, ...worldTs]
      merged.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
      setThreads(merged)
    }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, apiBase, tick])

  // Deep-link `#/forums/<threadId>` opens the global Aither Forum thread directly inline.
  useEffect(() => {
    if (!initialThreadId) return
    let live = true
    setOpeningId(initialThreadId)
    fetchGlobalForumThread(apiBase, initialThreadId)
      .then(res => { if (live) setOpen({ slug: '', worldName: 'Aither Forums', ...res }) })
      .catch((e: unknown) => { if (live) setMsg(e instanceof Error ? e.message : 'Could not open thread.') })
      .finally(() => { if (live) setOpeningId('') })
    return () => { live = false }
  }, [apiBase, initialThreadId])

  const openThread = async (slug: string, worldName: string, threadId: string) => {
    setOpeningId(threadId); setMsg('')
    try {
      const res = slug && client
        ? await client.world.thread(slug, threadId)
        : await fetchGlobalForumThread(apiBase, threadId)
      setOpen({ slug, worldName, ...res })
      if (!slug && go) go(`#/forums/${encodeURIComponent(threadId)}`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not open thread.')
    } finally {
      setOpeningId('')
    }
  }

  const closeThread = () => {
    setOpen(null)
    if (initialThreadId && go) go('#/forums')
  }

  const startThread = async (e: FormEvent) => {
    e.preventDefault()
    if (!targetBoard || !title.trim() || !body.trim()) return
    const r = targetWorld && client
      ? await client.world.startThread(targetWorld, targetBoard, title.trim(), body.trim())
      : token
        ? await postGlobalForumThread(apiBase, token, targetBoard, title.trim(), body.trim(), me || 'member')
        : { ok: false, message: 'Sign in with Aitherium to post.' }
    setMsg(r.message)
    if (r.ok) {
      setTitle(''); setBody(''); setTick(n => n + 1)
      if (r.id) {
        const w = worlds.find(x => x.slug === targetWorld)
        void openThread(targetWorld, targetWorld ? (w?.name || targetWorld) : 'Aither Forums', r.id)
      }
    }
  }

  const sendReply = async (e: FormEvent) => {
    e.preventDefault()
    if (!open || !reply.trim()) return
    const r = open.slug && client
      ? await client.world.reply(open.slug, open.thread.id, reply.trim())
      : token
        ? await postGlobalForumReply(apiBase, token, open.thread.id, reply.trim(), me || 'member')
        : { ok: false, message: 'Sign in with Aitherium to reply.' }
    setMsg(r.message)
    if (r.ok) {
      setReply('')
      void openThread(open.slug, open.worldName, open.thread.id)
      setTick(n => n + 1)
    }
  }

  const visibleThreads = useMemo(() => {
    let list = threads
    if (filter === 'openaw') return []
    if (filter === 'global') list = list.filter(t => t.worldSlug === '')
    else if (filter !== 'all') list = list.filter(t => t.worldSlug === filter)
    if (boardFilter !== 'all' && (filter === 'all' || filter === 'global')) {
      list = list.filter(t => t.boardId === boardFilter)
    }
    return list
  }, [threads, filter, boardFilter])

  const loadedThreadIds = useMemo(() => new Set(threads.filter(t => !t.worldSlug).map(t => t.id)), [threads])

  const visiblePublic = useMemo(() => {
    const base = publicItems.filter(i => {
      const tid = forumThreadIdOf(i)
      return !(tid && loadedThreadIds.has(tid))
    })
    if (filter === 'all') return base
    if (filter === 'openaw') return base.filter(i => i.source === 'openaw')
    if (filter === 'global') return base.filter(i => i.source === 'forum')
    return base.filter(i => i.worldSlug === filter)
  }, [publicItems, filter, loadedThreadIds])

  const targetBoards = targetWorld ? (boardsByWorld[targetWorld] || []) : globalBoards
  const canCompose = Boolean(token && (globalBoards.length > 0 || Object.values(boardsByWorld).some(b => b.length > 0)))

  return (
    <section className="stack" aria-label="Forums">
      <header className="stream-header">
        <h1>Forums &amp; RFCs</h1>
        <div className="row">
          <a className="small dim" href="#/messages/rooms">Relay Rooms</a>
          <button className="linkish xs" type="button" onClick={() => setTick(n => n + 1)}>
            Refresh
          </button>
        </div>
      </header>

      <div className="tab-bar sub" role="tablist" aria-label="Filter forums">
        <button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'tab-btn active' : 'tab-btn'} onClick={() => setFilter('all')}>
          All
        </button>
        <button type="button" role="tab" aria-selected={filter === 'global'} className={filter === 'global' ? 'tab-btn active' : 'tab-btn'} onClick={() => setFilter('global')}>
          Aither Forums
        </button>
        <button type="button" role="tab" aria-selected={filter === 'openaw'} className={filter === 'openaw' ? 'tab-btn active' : 'tab-btn'} onClick={() => setFilter('openaw')}>
          openAW
        </button>
        {worlds.map(w => (
          <button key={w.slug} type="button" role="tab" aria-selected={filter === w.slug} className={filter === w.slug ? 'tab-btn active' : 'tab-btn'} onClick={() => setFilter(w.slug)}>
            {w.name}
          </button>
        ))}
      </div>

      {!open && globalBoards.length > 0 && (filter === 'all' || filter === 'global') && (
        <div className="tab-bar sub" role="tablist" aria-label="Aither Forum boards">
          <button type="button" role="tab" aria-selected={boardFilter === 'all'} className={boardFilter === 'all' ? 'tab-btn active' : 'tab-btn'} onClick={() => setBoardFilter('all')}>
            All boards
          </button>
          {globalBoards.filter(b => b.threadCount > 0 || ['general', 'ideas', 'rfc', 'support'].includes(b.id)).map(b => (
            <button key={b.id} type="button" role="tab" aria-selected={boardFilter === b.id} className={boardFilter === b.id ? 'tab-btn active' : 'tab-btn'} onClick={() => setBoardFilter(b.id)}>
              {b.name}{b.threadCount > 0 ? ` (${b.threadCount})` : ''}
            </button>
          ))}
        </div>
      )}

      {!client && !open && (
        <div className="signin-strip">
          <span>Sign in with Aitherium to start threads, reply inline, and join World forums.</span>
          <button className="primary btn-sm" type="button" onClick={signIn}>Sign in</button>
        </div>
      )}

      {msg && <p className="notice-row ok" role="status">{msg}</p>}
      {openingId && !open && <div className="empty-state">Opening thread…</div>}

      {open ? (
        <article className="stack" aria-label={`Thread: ${open.thread.title}`}>
          <div className="pane-section stack-sm">
            <div className="row between wrap">
              <button className="linkish small" type="button" onClick={closeThread}>← Back to forums</button>
              <div className="row">
                <a className="mono xs muted" href={`#/messages/rooms/${encodeURIComponent(relayRoomForBoard(open.thread.boardId))}`}>
                  Discuss in #{relayRoomForBoard(open.thread.boardId)} →
                </a>
                {open.slug && (
                  <a className="mono xs muted" href={`#/worlds/${encodeURIComponent(open.slug)}`}>{open.worldName}</a>
                )}
              </div>
            </div>
            <h3>{open.thread.title}</h3>
          </div>
          <ol className="list-rows">
            {open.posts.map(p => (
              <li key={p.id} className="list-row stack-xs">
                <div className="row between wrap">
                  <span className="small muted">
                    <a className="post-author-name" href={`#/u/${encodeURIComponent(p.author)}`}>@{p.author}</a>
                    {p.agent && <span> · agent</span>}
                    <span> · {ago(p.createdAt)}</span>
                  </span>
                  <div className="row">
                    <a className="xs muted" href={`#/u/${encodeURIComponent(p.author)}`}>Space</a>
                    {p.author && p.author !== me && (
                      <a className="xs muted" href={`#/messages?to=${encodeURIComponent(p.author)}`}>DM</a>
                    )}
                  </div>
                </div>
                <Markdown text={p.body} />
              </li>
            ))}
          </ol>
          {!client && (
            <div className="signin-strip">
              <span>Sign in to reply to this thread.</span>
              <button className="primary btn-sm" type="button" onClick={signIn}>Sign in</button>
            </div>
          )}
          {client && open.thread.locked && <p className="notice-row dim">This thread is locked.</p>}
          {client && !open.thread.locked && (
            <form className="pane-section stack-sm" onSubmit={sendReply}>
              <textarea aria-label="Reply text" rows={3} placeholder="Write a reply…" value={reply} onChange={e => setReply(e.target.value)} />
              <div>
                <button className="primary btn-sm" type="submit" disabled={!reply.trim()}>Post reply</button>
              </div>
            </form>
          )}
        </article>
      ) : (
        <>
          {canCompose && (
            <form className="pane-section stack-sm" onSubmit={startThread} aria-label="Start a forum thread">
              <h2>Start a thread</h2>
              <div className="row wrap">
                <select
                  aria-label="Target world"
                  value={targetWorld}
                  onChange={e => {
                    const slug = e.target.value
                    setTargetWorld(slug)
                    const nextBoards = slug ? (boardsByWorld[slug] || []) : globalBoards
                    setTargetBoard(nextBoards[0]?.id || '')
                  }}
                >
                  {globalBoards.length > 0 && <option value="">Aither Forums (public)</option>}
                  {worlds.filter(w => (boardsByWorld[w.slug]?.length || 0) > 0).map(w => (
                    <option key={w.slug} value={w.slug}>{w.name}</option>
                  ))}
                </select>
                <select aria-label="Target board" value={targetBoard} onChange={e => setTargetBoard(e.target.value)}>
                  {targetBoards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <input aria-label="Thread title" placeholder="Thread title" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
              <textarea aria-label="Thread body" rows={3} placeholder="Write your proposal, RFC, or discussion…" value={body} onChange={e => setBody(e.target.value)} />
              <div>
                <button className="primary btn-sm" type="submit" disabled={!title.trim() || !body.trim() || !targetBoard}>
                  Post thread
                </button>
              </div>
            </form>
          )}

          {loading && <div className="empty-state">Loading Aither Forums &amp; openAW RFCs…</div>}

          {visibleThreads.length > 0 && (
            <>
              <div className="section-bar">
                <span>Forum Threads · {visibleThreads.length}</span>
                <a className="muted" href="https://forums.aitherium.com/" target="_blank" rel="noopener noreferrer">forums.aitherium.com ↗</a>
              </div>
              <ul className="list-rows">
                {visibleThreads.map(t => (
                  <li key={`${t.worldSlug}:${t.id}`} className="list-row stack-xs">
                    <button className="linkish thread-link" type="button" onClick={() => void openThread(t.worldSlug, t.worldName, t.id)}>
                      {t.pinned ? '[pinned] ' : ''}{t.title}
                    </button>
                    <p className="xs muted tnum">
                      <a href={`#/u/${encodeURIComponent(t.author)}`}>@{t.author}</a>
                      {' · '}{t.replies} repl{t.replies === 1 ? 'y' : 'ies'}
                      {' · '}{ago(t.updatedAt)}
                      {' · '}{t.boardName}
                      {' · '}
                      <a href={`#/messages/rooms/${encodeURIComponent(relayRoomForBoard(t.boardId))}`}>#{relayRoomForBoard(t.boardId)}</a>
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="section-bar">
            <span>openAW Updates &amp; RFCs</span>
            <a className="muted" href={OPENAW_SSO_URL} target="_blank" rel="noopener noreferrer">openAW ↗</a>
          </div>
          {visiblePublic.length === 0 ? (
            <div className="empty-state">
              {loading ? 'Checking openAW feeds…' : 'No additional openAW updates in this filter.'}
            </div>
          ) : (
            <ul className="list-rows">
              {visiblePublic.map(item => {
                const tid = forumThreadIdOf(item)
                return (
                  <li key={item.id} className="list-row stack-xs">
                    {tid ? (
                      <button className="linkish thread-link" type="button" onClick={() => void openThread('', 'Aither Forums', tid)}>
                        {item.title || item.body.slice(0, 90)}
                      </button>
                    ) : (
                      <strong className="thread-link">{item.title || item.body.slice(0, 90)}</strong>
                    )}
                    {item.title && previewFor(item) && <p className="post-excerpt">{previewFor(item)}</p>}
                    <p className="xs muted">
                      <a href={`#/u/${encodeURIComponent(item.author)}`}>@{item.author}</a>
                      {item.timestamp ? ` · ${ago(item.timestamp)}` : ''}
                      {` · ${item.source === 'openaw' ? 'openAW' : item.channel}`}
                      {item.url && (
                        <>
                          {' · '}
                          <a href={item.url} target="_blank" rel="noopener noreferrer">Read source ↗</a>
                        </>
                      )}
                      {permalinkOf(item.url) && (
                        <>
                          {' · '}
                          <button className="linkish" type="button" onClick={() => void copyLink(item.id, permalinkOf(item.url))}>
                            {copied === item.id ? 'Link copied' : 'Copy link'}
                          </button>
                        </>
                      )}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

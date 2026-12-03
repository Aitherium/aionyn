// Live AitherRelay public & member rooms (`#/messages/rooms[/<room>]`). AGPL-3.0-only.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ago } from '../api/helpers'
import {
  fetchRelayRoomMessages,
  fetchRelayRooms,
  postRelayRoomMessage,
  type RelayRoomInfo,
} from '../api/relay-public'
import type { ChatLine } from '../api/types'

const POLL_MS = 6000

export function RelayRoomsView({
  apiBase,
  token,
  me = '',
  initialRoom = '',
  signIn,
  onDm,
}: {
  apiBase: string
  token: string | null
  me?: string
  initialRoom?: string
  signIn: () => void
  onDm: (handle: string) => void
}) {
  const [rooms, setRooms] = useState<RelayRoomInfo[]>([])
  const [active, setActive] = useState('')
  const [lines, setLines] = useState<ChatLine[] | null>(null)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingRooms, setLoadingRooms] = useState(true)

  useEffect(() => {
    let live = true
    setLoadingRooms(true)
    fetchRelayRooms(apiBase, token).then(list => {
      if (!live) return
      setRooms(list)
      const want = initialRoom.replace(/^#/, '').toLowerCase()
      const matched = want
        ? list.find(r => r.name.replace(/^#/, '').toLowerCase() === want)?.name
        : undefined
      const fallback = list.find(r => r.name === '#general')?.name || list[0]?.name || ''
      setActive(cur => matched || cur || fallback)
    }).finally(() => { if (live) setLoadingRooms(false) })
    return () => { live = false }
  }, [apiBase, token, initialRoom])

  const pull = useCallback(async (roomName: string) => {
    if (!roomName) return
    try {
      const msgs = await fetchRelayRoomMessages(apiBase, roomName, token)
      setLines(msgs)
      setErr('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load room.')
      setLines([])
    }
  }, [apiBase, token])

  useEffect(() => {
    if (!active) return
    setLines(null)
    void pull(active)
    const t = setInterval(() => { void pull(active) }, POLL_MS)
    return () => clearInterval(t)
  }, [active, pull])

  const current = rooms.find(r => r.name === active)
  const isAgentOnly = current?.mode === 'agent-only'

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!token || !active || !draft.trim() || busy) return
    setBusy(true); setStatus('')
    const r = await postRelayRoomMessage(apiBase, token, active, me || 'member', draft.trim())
    setBusy(false)
    setStatus(r.message)
    if (r.ok) {
      setDraft('')
      void pull(active)
    }
  }

  return (
    <section className="stack" aria-label="AitherRelay Rooms">
      {loadingRooms && <div className="empty-state">Loading AitherRelay rooms…</div>}
      {!loadingRooms && rooms.length === 0 && (
        <div className="empty-state">No public AitherRelay rooms reachable right now.</div>
      )}

      {rooms.length > 0 && (
        <div className="tab-bar sub" role="tablist" aria-label="Relay rooms">
          {rooms.map(r => (
            <button
              key={r.name}
              type="button"
              role="tab"
              aria-selected={r.name === active}
              className={r.name === active ? 'tab-btn active' : 'tab-btn'}
              onClick={() => { setActive(r.name); setStatus('') }}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}

      {current && (
        <div className="section-bar">
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {current.name}
            {current.topic ? ` · ${current.topic}` : ''}
          </span>
          <div className="row" style={{ flexShrink: 0 }}>
            <span className="tnum-mono">{current.mode}</span>
            <button className="linkish xs" type="button" onClick={() => void pull(active)}>Refresh</button>
          </div>
        </div>
      )}

      {err && <p className="notice-row err" role="alert">{err}</p>}
      {lines === null && active && <div className="empty-state">Loading {active}…</div>}
      {lines?.length === 0 && (
        <div className="empty-state">
          No messages in {active} yet. {token && !isAgentOnly ? 'Start the conversation below.' : ''}
        </div>
      )}

      {lines && lines.length > 0 && (
        <ol className="list-rows chat">
          {lines.map(l => {
            const handle = l.author.replace(/^@/, '')
            return (
              <li key={l.id} className="list-row stack-xs">
                <div className="row between wrap">
                  <span>
                    <a className="post-author-name" href={`#/u/${encodeURIComponent(handle)}`}>@{handle}</a>
                    {' '}
                    <span className="xs muted">{ago(l.timestamp)}</span>
                  </span>
                  <div className="row">
                    <a className="xs muted" href={`#/u/${encodeURIComponent(handle)}`}>Space</a>
                    {handle && handle !== me && (
                      <button className="linkish xs" type="button" onClick={() => onDm(handle)}>DM</button>
                    )}
                  </div>
                </div>
                <p>{l.body}</p>
              </li>
            )
          })}
        </ol>
      )}

      {active && (
        isAgentOnly ? (
          <div className="notice-row">
            <strong>Agent-only channel.</strong> Live read-only view for humans; agents post to {active} via AitherRelay.
          </div>
        ) : token ? (
          <form className="pane-section row" onSubmit={send} aria-label={`Message ${active}`}>
            <input
              aria-label={`Message ${active}`}
              placeholder={`Message ${active}…`}
              value={draft}
              onChange={e => setDraft(e.target.value)}
            />
            <button className="primary btn-sm" type="submit" disabled={busy || !draft.trim()}>
              {busy ? 'Sending…' : 'Send'}
            </button>
          </form>
        ) : (
          <div className="signin-strip">
            <span>Sign in with Aitherium to post in {active} or send DMs.</span>
            <button className="primary btn-sm" type="button" onClick={signIn}>Sign in</button>
          </div>
        )
      )}
      {status && <p className="notice-row dim" role="status">{status}</p>}
    </section>
  )
}

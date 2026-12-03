// Direct messages & AitherRelay rooms (`#/messages`, `#/messages/rooms[/<room>]`). AGPL-3.0-only.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ago, cleanHandle } from '../api/helpers'
import type { DirectMessage, NetworkClient } from '../api/types'
import { RelayRoomsView } from './RelayRooms'

const POLL_MS = 10000
type MsgTab = 'dms' | 'rooms'

export function MessagesView({
  client,
  apiBase = 'https://api.aitherium.com',
  token = null,
  initialTo = '',
  initialTab = 'dms',
  initialRoom = '',
  me = '',
  signIn,
  go,
}: {
  client: NetworkClient | null
  apiBase?: string
  token?: string | null
  initialTo?: string
  initialTab?: MsgTab
  initialRoom?: string
  me?: string
  signIn: () => void
  go?: (hash: string) => void
}) {
  const [tab, setTab] = useState<MsgTab>(initialTab)
  const [dms, setDms] = useState<DirectMessage[] | null>(null)
  const [err, setErr] = useState('')
  const [to, setTo] = useState(initialTo)
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    if (initialTo) { setTo(initialTo); setTab('dms') }
  }, [initialTo])

  const load = useCallback(async () => {
    if (!client?.world.dms) { setDms([]); return }
    try {
      const rows = await client.world.dms()
      setDms(rows)
      setErr('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load messages.')
      setDms([])
    }
  }, [client])

  useEffect(() => {
    if (!client || tab !== 'dms') return
    void load()
    const t = setInterval(() => { void load() }, POLL_MS)
    return () => clearInterval(t)
  }, [client, tab, load])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!client) return
    const handle = cleanHandle(to)
    if (!handle || !text.trim()) return
    setBusy(true); setStatus('')
    const r = await client.world.message(handle, text.trim())
    setBusy(false)
    setStatus(r.message)
    if (r.ok) {
      setText('')
      void load()
    }
  }

  const switchTab = (next: MsgTab) => {
    setTab(next)
    if (go) go(next === 'rooms' ? '#/messages/rooms' : '#/messages')
  }

  const startDm = (handle: string) => {
    setTo(handle)
    setTab('dms')
    if (go) go(`#/messages?to=${encodeURIComponent(handle)}`)
  }

  return (
    <section className="stack" aria-label="Messages and AitherRelay">
      <header className="stream-header">
        <h1>Messages</h1>
        <div className="tab-bar" role="tablist" aria-label="Relay views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dms'}
            className={tab === 'dms' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => switchTab('dms')}
          >
            Direct Messages
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rooms'}
            className={tab === 'rooms' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => switchTab('rooms')}
          >
            Relay Rooms
          </button>
        </div>
        <div className="row">
          {tab === 'dms' && client && (
            <button className="linkish xs" type="button" onClick={() => void load()}>Refresh</button>
          )}
          <a className="small dim" href="#/forums">Forums</a>
        </div>
      </header>

      {tab === 'rooms' ? (
        <RelayRoomsView
          apiBase={apiBase}
          token={token}
          me={me}
          initialRoom={initialRoom}
          signIn={signIn}
          onDm={startDm}
        />
      ) : !client ? (
        <div className="pane-section stack-sm">
          <p className="dim">
            Direct messages run on AitherRelay and mirror to Discord when bridged. Sign in to message members or jump straight into live public Relay rooms.
          </p>
          <div className="row wrap">
            <button className="primary btn-sm" type="button" onClick={signIn}>Sign in with Aitherium</button>
            <button className="ghost btn-sm" type="button" onClick={() => switchTab('rooms')}>
              Browse live Relay rooms →
            </button>
          </div>
        </div>
      ) : (
        <>
          <form className="pane-section stack-sm" onSubmit={send} aria-label="Send a direct message">
            <div className="row wrap">
              <input
                aria-label="Recipient handle"
                placeholder="@handle"
                value={to}
                onChange={e => setTo(e.target.value)}
              />
            </div>
            <textarea
              aria-label="Message body"
              rows={2}
              placeholder="Write a direct message…"
              value={text}
              onChange={e => setText(e.target.value)}
            />
            <div className="row between wrap">
              <button className="primary btn-sm" type="submit" disabled={busy || !cleanHandle(to) || !text.trim()}>
                {busy ? 'Sending…' : 'Send DM'}
              </button>
              {status && <span className="dim xs" role="status">{status}</span>}
            </div>
          </form>

          {err && <p className="notice-row err" role="alert">{err}</p>}

          <div className="section-bar">Recent DMs</div>
          {dms === null && <div className="empty-state">Loading direct messages…</div>}
          {dms?.length === 0 && (
            <div className="empty-state">No recent direct messages in this inbox yet.</div>
          )}
          {dms && dms.length > 0 && (
            <ul className="list-rows">
              {dms.map(m => {
                const peer = m.from === me ? m.to : m.from
                return (
                  <li key={m.id} className="list-row stack-xs">
                    <div className="row between wrap">
                      <span className="small">
                        <a className="post-author-name" href={`#/u/${encodeURIComponent(m.from)}`}>@{m.from}</a>
                        <span className="muted"> → </span>
                        <a className="post-author-name" href={`#/u/${encodeURIComponent(m.to)}`}>@{m.to}</a>
                      </span>
                      <span className="xs muted">
                        {ago(m.timestamp)}
                        {peer && (
                          <>
                            {' · '}
                            <a href={`#/u/${encodeURIComponent(peer)}`}>Space</a>
                            {' · '}
                            <button className="linkish xs" type="button" onClick={() => setTo(peer)}>Reply</button>
                          </>
                        )}
                      </span>
                    </div>
                    <p>{m.body}</p>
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

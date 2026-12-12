// Public Builder Passport & Credential Verifier (#/verify). Never fabricates standing. AGPL-3.0-only.
import { useEffect, useState, type FormEvent } from 'react'

interface StandingResponse {
  username?: string
  display_name?: string
  verified?: boolean
  badges?: Array<{ id?: string; name?: string; label?: string; kind?: string; issued_at?: string }>
  verified_identities?: Array<{ provider?: string; login?: string; handle?: string }>
  contributions?: number
  tier?: string
  detail?: string
}

interface CertVerifyResponse {
  valid?: boolean
  status?: string
  subject?: string
  credential_id?: string
  issuer?: string
  issued_at?: string
  reason?: string
  detail?: string
}

type VerifyTab = 'handle' | 'credential'

export function VerifyView({
  apiBase,
  initialHandle = '',
  fetchImpl,
}: {
  apiBase: string
  initialHandle?: string
  fetchImpl?: typeof fetch
}) {
  const fetcher = fetchImpl || fetch.bind(globalThis)
  const [tab, setTab] = useState<VerifyTab>('handle')
  const [handle, setHandle] = useState(initialHandle.replace(/^@/, ''))
  const [loading, setLoading] = useState(false)
  const [standing, setStanding] = useState<StandingResponse | null>(null)
  const [standingErr, setStandingErr] = useState('')
  const [checkedHandle, setCheckedHandle] = useState('')

  const [payload, setPayload] = useState('')
  const [certResult, setCertResult] = useState<CertVerifyResponse | null>(null)
  const [certErr, setCertErr] = useState('')
  const [certLoading, setCertLoading] = useState(false)

  const runHandleLookup = async (raw: string) => {
    const clean = raw.trim().replace(/^@/, '')
    if (!clean) return
    setLoading(true)
    setStanding(null)
    setStandingErr('')
    setCheckedHandle(clean)
    try {
      const url = `${apiBase.replace(/\/$/, '')}/api/myspace/${encodeURIComponent(clean)}/standing`
      const res = await fetcher(url, { credentials: 'omit' })
      if (res.status === 403) {
        setStandingErr(`@${clean} is private. Private passports reveal no standing data.`)
        return
      }
      if (res.status === 404) {
        setStandingErr(`No public Builder Passport found for @${clean}.`)
        return
      }
      if (!res.ok) {
        setStandingErr(`Standing check returned HTTP ${res.status}. Try again later.`)
        return
      }
      const data = (await res.json()) as StandingResponse
      setStanding(data)
    } catch {
      setStandingErr('Could not reach the Aitherium standing service.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialHandle.trim()) {
      void runHandleLookup(initialHandle)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHandle])

  const onHandleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void runHandleLookup(handle)
  }

  const onCertSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const raw = payload.trim()
    if (!raw) return
    setCertLoading(true)
    setCertResult(null)
    setCertErr('')
    try {
      let body: Record<string, unknown>
      if (raw.startsWith('{')) {
        body = { credential: JSON.parse(raw) }
      } else {
        body = { token: raw }
      }
      const url = `${apiBase.replace(/\/$/, '')}/v1/certifications/verify`
      const res = await fetcher(url, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.status === 404 || res.status === 501 || res.status === 503) {
        setCertErr('Public Ed25519 certificate verification endpoint is not enabled on this API node yet.')
        return
      }
      const data = (await res.json()) as CertVerifyResponse
      if (!res.ok) {
        setCertErr(data.detail || data.reason || `Verification failed (HTTP ${res.status}).`)
        return
      }
      setCertResult(data)
    } catch (err) {
      setCertErr(err instanceof SyntaxError ? 'Invalid JSON credential payload.' : 'Could not reach the certificate verifier.')
    } finally {
      setCertLoading(false)
    }
  }

  return (
    <section className="stack" aria-label="Credential and Standing Verifier">
      <header className="stream-header account-header">
        <h1>Verify</h1>
        <div className="tab-bar" role="tablist" aria-label="Verification modes">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'handle'}
            className={tab === 'handle' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => setTab('handle')}
          >
            Builder Standing
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'credential'}
            className={tab === 'credential' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => setTab('credential')}
          >
            Signed Credential
          </button>
        </div>
      </header>

      {tab === 'handle' ? (
        <div className="pane-section stack-sm">
          <p className="dim small">
            Check any Aitherium builder handle for live verified standing, linked identities, and trust badges.
          </p>
          <form className="row wrap" onSubmit={onHandleSubmit}>
            <input
              type="text"
              value={handle}
              onChange={e => setHandle(e.target.value)}
              placeholder="@handle (e.g. david)"
              aria-label="Builder handle"
              style={{ flex: '1 1 220px' }}
            />
            <button className="primary btn-sm" type="submit" disabled={loading || !handle.trim()}>
              {loading ? 'Checking…' : 'Verify standing'}
            </button>
          </form>

          {standingErr && <p className="notice-row err" role="alert">{standingErr}</p>}

          {standing && (
            <div className="stack-xs">
              <div className="section-bar">Passport record — @{checkedHandle}</div>
              <ul className="list-rows">
                <li className="kv-row">
                  <span className="kv-label">Status</span>
                  <span className="kv-value">
                    {standing.verified ? 'Verified Builder Passport' : 'Unverified public passport'}
                  </span>
                  <span className="kv-action">
                    <a className="small" href={`#/u/${encodeURIComponent(checkedHandle)}`}>Open Passport →</a>
                  </span>
                </li>
                {standing.tier && (
                  <li className="kv-row">
                    <span className="kv-label">Standing tier</span>
                    <span className="kv-value">{standing.tier}</span>
                    <span className="kv-action" />
                  </li>
                )}
                <li className="kv-row">
                  <span className="kv-label">Trust badges</span>
                  <span className="kv-value dim">
                    {standing.badges && standing.badges.length > 0
                      ? standing.badges.map(b => b.label || b.name || b.id).filter(Boolean).join(' · ')
                      : 'No public badges issued yet'}
                  </span>
                  <span className="kv-action" />
                </li>
                <li className="kv-row">
                  <span className="kv-label">Linked identities</span>
                  <span className="kv-value dim">
                    {standing.verified_identities && standing.verified_identities.length > 0
                      ? standing.verified_identities
                          .map(i => `${i.provider || 'id'}:${i.login || i.handle || ''}`)
                          .join(' · ')
                      : 'None listed publicly'}
                  </span>
                  <span className="kv-action" />
                </li>
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="pane-section stack-sm">
          <p className="dim small">
            Paste an Ed25519-signed Aitherium certificate token or JSON payload to verify authenticity and revocation status.
          </p>
          <form className="stack-sm" onSubmit={onCertSubmit}>
            <textarea
              rows={5}
              value={payload}
              onChange={e => setPayload(e.target.value)}
              placeholder='Paste signed credential token or {"credential_id": "...", "signature": "..."}'
              aria-label="Signed credential payload"
            />
            <div>
              <button className="primary btn-sm" type="submit" disabled={certLoading || !payload.trim()}>
                {certLoading ? 'Verifying…' : 'Verify signature'}
              </button>
            </div>
          </form>

          {certErr && <p className="notice-row err" role="alert">{certErr}</p>}

          {certResult && (
            <div className="stack-xs">
              <div className="section-bar">Verification result</div>
              <ul className="list-rows">
                <li className="kv-row">
                  <span className="kv-label">Signature</span>
                  <span className="kv-value">{certResult.valid ? 'Valid Ed25519 signature' : 'Invalid or revoked'}</span>
                  <span className="kv-action" />
                </li>
                {certResult.subject && (
                  <li className="kv-row">
                    <span className="kv-label">Subject</span>
                    <span className="kv-value">{certResult.subject}</span>
                    <span className="kv-action" />
                  </li>
                )}
                {certResult.credential_id && (
                  <li className="kv-row">
                    <span className="kv-label">Credential ID</span>
                    <span className="kv-value mono">{certResult.credential_id}</span>
                    <span className="kv-action" />
                  </li>
                )}
                {certResult.issuer && (
                  <li className="kv-row">
                    <span className="kv-label">Issuer</span>
                    <span className="kv-value">{certResult.issuer}</span>
                    <span className="kv-action" />
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

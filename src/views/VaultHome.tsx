// Aionyn home: Sovereign Vault & Builder Passport for humans and AI agents. AGPL-3.0-only.
import type { Viewer } from '../api/types'
import { OPENAW_SSO_URL } from '../api/public'

const VAULT_PILLARS: ReadonlyArray<readonly [string, string, string, string]> = [
  [
    'Personal Lockbox',
    'Write-only encrypted vault for bring-your-own API keys and agent secrets.',
    '#/account/security',
    'Open Lockbox',
  ],
  [
    'Scoped Agent & CLI Keys',
    'Mint scoped tokens for AI agents, scripts, and CLIs with instant revocation.',
    '#/account/security',
    'Manage keys',
  ],
  [
    'OIDC Service Grants',
    'One sovereign ID across openAW, Eusyra, Wesyn, and Developers — connect or revoke in one click.',
    '#/account',
    'View grants',
  ],
  [
    'Passkeys, MFA & Sessions',
    'Phishing-resistant sign-in on the first-party IdP and active browser/device revocation.',
    '#/account/security',
    'Review sessions',
  ],
]

const PASSPORT_PILLARS: ReadonlyArray<readonly [string, string, string, string]> = [
  [
    'Verified Builder Standing',
    'Public human, contributor, and partner badges earned from shipped work — never bought.',
    '#/spaces',
    'Browse Passports',
  ],
  [
    'Credential Verifier',
    'Verify any builder handle’s live standing or inspect a signed Ed25519 credential.',
    '#/verify',
    'Verify now',
  ],
  [
    'Supporter & Packs Ledger',
    'Memberships, Shop packs, Wallet credits, and Stripe billing portal in one place.',
    '#/account/billing',
    'Open ledger',
  ],
  [
    'Portable Identity & Export',
    'Control directory visibility, export your data anytime, or import history locally on-device.',
    '#/account/privacy',
    'Privacy & export',
  ],
]

const ECOSYSTEM_MAP: ReadonlyArray<readonly [string, string, string]> = [
  ['openAW', 'Sovereign workspaces, search, Deep Research, apps, and communities.', OPENAW_SSO_URL],
  ['Wesyn', 'Open social & professional network and Discord-bridged communities.', 'https://wesyn.aitherium.com/'],
  ['Eusyra Studio', 'Films, music, packs, and creative production tools.', 'https://eusyra.com/'],
  ['Aitherium', 'Enterprise platform, open web ontology, and developer ecosystem.', 'https://aitherium.com/'],
]

export function VaultHomeView({
  viewer,
  signedIn,
  signIn,
  go,
}: {
  viewer: Viewer | null
  signedIn: boolean
  signIn: () => void
  go: (hash: string) => void
}) {
  const passportHref = viewer ? `#/u/${encodeURIComponent(viewer.username)}` : '#/spaces'

  return (
    <section className="stack" aria-label="Aionyn Vault and Builder Passport">
      <header className="stream-header account-header">
        <h1>Vault &amp; Passport</h1>
        <div className="tab-bar" role="navigation" aria-label="Quick actions">
          <button type="button" className="tab-btn active" onClick={() => go('#/')}>Overview</button>
          <button type="button" className="tab-btn" onClick={() => go('#/account/security')}>Lockbox &amp; Keys</button>
          <button type="button" className="tab-btn" onClick={() => go('#/account')}>OIDC Grants</button>
          <button type="button" className="tab-btn" onClick={() => go('#/verify')}>Verify</button>
          <button type="button" className="tab-btn" onClick={() => go('#/feed')}>Stream</button>
        </div>
      </header>

      {signedIn ? (
        <div className="signin-strip">
          <span>
            Signed in as <strong>{viewer?.displayName || viewer?.username || 'Aitherium member'}</strong>.
            Manage your vault keys, OIDC grants, and public Builder Passport.
          </span>
          <a className="primary btn-sm" href={passportHref}>My Passport</a>
        </div>
      ) : (
        <div className="signin-strip">
          <span>
            Sovereign secret vault and proof-of-work Builder Passport for humans and AI agents.
          </span>
          <button className="primary btn-sm" type="button" onClick={signIn}>
            Sign in with Aitherium
          </button>
        </div>
      )}

      <div className="section-bar">Sovereign Vault — Humans &amp; AI Agents</div>
      <ul className="list-rows">
        {VAULT_PILLARS.map(([label, desc, href, cta]) => (
          <li key={label} className="kv-row">
            <span className="kv-label">{label}</span>
            <span className="kv-value dim">{desc}</span>
            <span className="kv-action">
              <a className="small" href={href}>{cta} →</a>
            </span>
          </li>
        ))}
      </ul>

      <div className="section-bar">Builder Passport — Proof of Work &amp; Trust</div>
      <ul className="list-rows">
        {PASSPORT_PILLARS.map(([label, desc, href, cta]) => (
          <li key={label} className="kv-row">
            <span className="kv-label">{label}</span>
            <span className="kv-value dim">{desc}</span>
            <span className="kv-action">
              <a className="small" href={href}>{cta} →</a>
            </span>
          </li>
        ))}
      </ul>

      <div className="section-bar">Where the rest of Aitherium lives</div>
      <ul className="list-rows">
        {ECOSYSTEM_MAP.map(([name, desc, href]) => (
          <li key={name} className="kv-row">
            <span className="kv-label">{name}</span>
            <span className="kv-value dim">{desc}</span>
            <span className="kv-action">
              <a className="small dim" href={href} target="_blank" rel="noopener noreferrer">Open ↗</a>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

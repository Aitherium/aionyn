import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { VerifyView } from './Verify'

async function mountVerify(fetchImpl: typeof fetch, initialHandle = '') {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(<VerifyView apiBase="https://api.aitherium.com" initialHandle={initialHandle} fetchImpl={fetchImpl} />)
  })
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)) })
  return {
    container,
    unmount: () => {
      act(() => { root.unmount() })
      document.body.removeChild(container)
    },
  }
}

describe('VerifyView (#/verify)', () => {
  it('renders verified standing and badges for a public handle', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      username: 'david',
      verified: true,
      tier: 'founding',
      badges: [{ id: 'human', label: 'Verified human' }, { id: 'contrib', label: 'Contributor' }],
      verified_identities: [{ provider: 'github', login: 'aither-wzns' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch

    const { container, unmount } = await mountVerify(fetchMock, 'david')
    expect(container.textContent).toContain('Verified Builder Passport')
    expect(container.textContent).toContain('Verified human')
    expect(container.textContent).toContain('github:aither-wzns')
    expect(container.querySelector('a[href="#/u/david"]')).not.toBeNull()
    unmount()
  })

  it('refuses private passports cleanly on 403 without leaking data', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ detail: 'private' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch

    const { container, unmount } = await mountVerify(fetchMock, 'hiddenuser')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('private')
    expect(container.textContent).not.toContain('Verified Builder Passport')
    unmount()
  })
})

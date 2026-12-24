import { render, screen, waitFor } from '@testing-library/react'
import { OperationsWorkspace } from '@/components/ops/OperationsWorkspace'

jest.mock('@clerk/nextjs', () => ({
  useClerk: () => ({ signOut: jest.fn() }),
}))

describe('OperationsWorkspace footer', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Operations database is unavailable' }),
    })
  })

  it('renders the server-provided environment in the footer', async () => {
    render(
      <OperationsWorkspace
        slug="dminti"
        commit="e8dafdf2065e0e9476560f13869c6296ac9d7838"
        environment="preview"
      />
    )

    expect(
      screen.getByText('0.1.0-ops · e8dafdf2065e0e9476560f13869c6296ac9d7838 · preview · schema institutional-ops-0')
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getAllByText('Operations database is unavailable').length).toBeGreaterThan(0)
    })
  })
})

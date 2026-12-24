import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import SmartSignSurveyPage from '@/app/o/bakehouse/surveys/smart-sign/page'
import { OrganizationThemeProvider } from '@/components/carousel/OrganizationThemeContext'

jest.mock('@/components/tenant/TenantProvider', () => ({
  useTenant: () => ({
    tenantId: 'bakehouse',
    tenantConfig: { name: 'Bakehouse Art Complex' },
    isLoading: false,
    error: null,
  }),
}))

jest.mock('@/components/tenant/TenantLayout', () => ({
  TenantLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => ({ get: () => null }),
}))

describe('Bakehouse Smart Sign survey page', () => {
  it('shows an unsubmitted empty state with Start Survey available', () => {
    render(
      <OrganizationThemeProvider>
        <SmartSignSurveyPage />
      </OrganizationThemeProvider>
    )

    expect(screen.getByText('Not Started')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start Survey' })).toBeInTheDocument()
    expect(screen.getByText('Not set')).toBeInTheDocument()
    expect(screen.getByText('No survey responses yet. Take a survey to get started!')).toBeInTheDocument()
    expect(screen.queryByText('Completed')).not.toBeInTheDocument()
    expect(screen.queryByText(/Submitted on/i)).not.toBeInTheDocument()
  })

  it('opens SurveyForm from Start Survey', async () => {
    render(
      <OrganizationThemeProvider>
        <SmartSignSurveyPage />
      </OrganizationThemeProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start Survey' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    })
  })

  it('opens SurveyForm when the hosted Bakehouse theme has no colors.primary', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        theme: {
          primary: '#FF6B6B',
          secondary: '#4ECDC4',
          accent: '#FFE66D',
          background: '#F7FFF7',
          text: '#2C3E50',
        },
      }),
    })
    global.fetch = fetchMock as unknown as typeof fetch

    render(
      <OrganizationThemeProvider initialSlug="bakehouse">
        <SmartSignSurveyPage />
      </OrganizationThemeProvider>
    )

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/organizations/by-slug/bakehouse/theme')
    })
    await fetchMock.mock.results[0].value
    await Promise.resolve()

    fireEvent.click(screen.getByRole('button', { name: 'Start Survey' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Next/i })).toBeInTheDocument()
    })
  })
})

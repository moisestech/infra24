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
})

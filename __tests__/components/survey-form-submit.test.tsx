import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import toast from 'react-hot-toast'
import { SurveyForm } from '@/components/survey/SurveyForm'
import { OrganizationThemeProvider } from '@/components/carousel/OrganizationThemeContext'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => ({ get: () => null }),
}))

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    loading: jest.fn(() => 'toast-id'),
    success: jest.fn(),
    error: jest.fn(),
    dismiss: jest.fn(),
  },
}))

const survey = {
  id: 'smart-sign-feedback-2024',
  title: 'Smart Sign System Feedback',
  description: 'Demo survey',
  category: 'general',
  form_schema: {
    title: 'Smart Sign System Feedback',
    description: 'Demo survey',
    questions: [
      {
        id: 'notes',
        question: 'Any notes?',
        type: 'textarea',
        required: false,
      },
    ],
  },
  submission_settings: {
    allow_anonymous: false,
    require_authentication: true,
    max_submissions_per_user: 1,
  },
}

function jsonResponse({
  ok,
  status,
  body,
}: {
  ok: boolean
  status: number
  body: Record<string, unknown>
}) {
  return {
    ok,
    status,
    type: 'basic',
    redirected: false,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
  }
}

function renderSurveyForm() {
  render(
    <OrganizationThemeProvider>
      <SurveyForm
        survey={survey}
        organization={{ id: 'bakehouse', name: 'Bakehouse Art Complex', slug: 'bakehouse' }}
      />
    </OrganizationThemeProvider>
  )
}

describe('SurveyForm submit errors', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    global.fetch = jest.fn()
  })

  it('surfaces the API JSON error instead of a generic failure', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue(
      jsonResponse({
        ok: false,
        status: 400,
        body: { error: 'A valid survey ID is required' },
      })
    )

    renderSurveyForm()
    fireEvent.click(screen.getByRole('button', { name: /submit survey/i }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('A valid survey ID is required')
    })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/surveys/submit',
      expect.objectContaining({
        method: 'POST',
        redirect: 'manual',
        credentials: 'same-origin',
      })
    )
    expect(screen.queryByText(/successfully submitted/i)).not.toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('does not treat an opaque auth redirect as a successful submit', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 0,
      type: 'opaqueredirect',
      redirected: false,
      headers: { get: () => null },
      json: async () => {
        throw new Error('redirect body is not JSON')
      },
    })

    renderSurveyForm()
    fireEvent.click(screen.getByRole('button', { name: /submit survey/i }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Please sign in to submit this survey.')
    })
    expect(screen.queryByText(/successfully submitted/i)).not.toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('does not treat a followed sign-in redirect as a successful submit', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      type: 'basic',
      redirected: true,
      headers: {
        get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html' : null),
      },
      json: async () => {
        throw new Error('sign-in HTML is not JSON')
      },
    })

    renderSurveyForm()
    fireEvent.click(screen.getByRole('button', { name: /submit survey/i }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Please sign in to submit this survey.')
    })
    expect(screen.queryByText(/successfully submitted/i)).not.toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})

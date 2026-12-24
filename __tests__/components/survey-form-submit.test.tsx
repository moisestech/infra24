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

describe('SurveyForm submit errors', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    global.fetch = jest.fn()
  })

  it('surfaces the API JSON error instead of a generic failure', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'A valid survey ID is required' }),
    })

    render(
      <OrganizationThemeProvider>
        <SurveyForm
          survey={survey}
          organization={{ id: 'bakehouse', name: 'Bakehouse Art Complex', slug: 'bakehouse' }}
        />
      </OrganizationThemeProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /submit survey/i }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('A valid survey ID is required')
    })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/surveys/submit',
      expect.objectContaining({ method: 'POST' })
    )
  })
})

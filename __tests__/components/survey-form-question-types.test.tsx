import { fireEvent, render, screen } from '@testing-library/react'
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
  category: 'feedback',
  form_schema: {
    title: 'Smart Sign System Feedback',
    description: 'Demo survey',
    questions: [
      {
        id: 'sign_visibility',
        type: 'rating',
        question: 'How visible and noticeable is the Smart Sign?',
        required: true,
        scale: 5,
      },
      {
        id: 'sign_usage_frequency',
        type: 'radio',
        question: 'How often do you look at the Smart Sign?',
        required: true,
        choices: [
          'Every time I pass by',
          'Most of the time',
          'Sometimes',
          'Rarely',
          'Never',
        ],
      },
      {
        id: 'useful_information',
        type: 'checkbox',
        question: 'What information do you find most useful on the Smart Sign? (Select all that apply)',
        required: false,
        choices: ['Upcoming events', 'Workshop schedules'],
      },
      {
        id: 'content_preferences',
        type: 'select',
        question: 'What type of content would you like to see more of?',
        required: false,
        choices: ['More event announcements', 'Current content is good'],
      },
      {
        id: 'technical_issues',
        type: 'boolean',
        question: 'Have you noticed any technical issues with the Smart Sign?',
        required: false,
      },
      {
        id: 'additional_comments',
        type: 'textarea',
        question: 'Any additional comments about the Smart Sign system?',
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

function renderSurvey() {
  return render(
    <OrganizationThemeProvider>
      <SurveyForm
        survey={survey}
        organization={{ id: 'bakehouse', name: 'Bakehouse Art Complex', slug: 'bakehouse' }}
      />
    </OrganizationThemeProvider>
  )
}

describe('SurveyForm Smart Sign question types', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('renders radio choices for the frequency question and lets Next continue', async () => {
    renderSurvey()

    fireEvent.click(screen.getByRole('button', { name: '5' }))
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByText(/How often do you look at the Smart Sign/)).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: 'Every time I pass by' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Most of the time' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Sometimes' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Rarely' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Never' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Sometimes' }))
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByText(/What information do you find most useful/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upcoming events' })).toBeInTheDocument()
  })

  it('renders select, boolean, and textarea controls on later Smart Sign steps', async () => {
    renderSurvey()

    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Rarely' }))
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))
    await screen.findByText(/What information do you find most useful/)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByRole('combobox')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Current content is good' } })
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByRole('button', { name: 'Yes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByPlaceholderText('Please share your thoughts...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Submit Survey/i })).toBeInTheDocument()
  })
})

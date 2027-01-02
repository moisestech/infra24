import type { ClerkAppearanceTheme, LocalizationResource } from '@clerk/shared/types'
import { tenantSelectionCreatesMembership, type PassportTenant } from '@/lib/dcc/passport/tenant'
import {
  hostAuthTenantHint,
  sanitizeAuthRedirectPath,
} from '@/lib/auth/auth-redirect'

export type AuthPresentationTenant = PassportTenant | 'smart-sign'
export type AuthPresentationMode = 'sign-in' | 'sign-up'
export type ResolvedTheme = 'light' | 'dark'

export type AuthPresentation = {
  tenant: AuthPresentationTenant
  brand: string
  outerTitle: string | null
  outerSubtitle: string | null
  hideOuterHeading: boolean
  poweredBy: string | null
  localization: LocalizationResource | undefined
  grantsMembership: false
}

const DCC_COPY = {
  brand: 'Digital Culture Center',
  signInTitle: 'Welcome back',
  signInSubtitle: 'Sign in to access your Passport and explore the DCC network',
  signUpTitle: 'Create your Passport',
  signUpSubtitle: 'Join DCC',
  verifyTitle: 'Verify your email',
  poweredBy: 'Powered by Infra24',
} as const

const LAB_COPY = {
  brand: 'Synthetic Lab',
  signInTitle: 'Welcome back',
  signInSubtitle: 'Sign in to the synthetic Lab workspace',
  signUpTitle: 'Create a Lab account',
  signUpSubtitle: 'Join Synthetic Lab',
  verifyTitle: 'Verify your email',
  poweredBy: 'Powered by Infra24',
} as const

function passportRedirectPath(redirectUrl: string | null | undefined): string | null {
  const sanitized = sanitizeAuthRedirectPath(redirectUrl)
  if (!sanitized) return null
  const path = sanitized.split('?')[0]?.split('#')[0] || ''
  if (path === '/passport' || path.startsWith('/passport/')) return path
  return null
}

export function resolveAuthPresentationTenant(input: {
  tenantQuery?: string | null
  redirectUrl?: string | null
  hostname?: string | null
}): AuthPresentationTenant {
  const rawTenant = input.tenantQuery?.trim().toLowerCase() || ''
  const hostHint = hostAuthTenantHint(input.hostname)
  if (rawTenant === 'dcc' || rawTenant === 'lab') {
    if (hostHint && rawTenant !== hostHint) return 'smart-sign'
    return rawTenant
  }
  if (rawTenant) return 'smart-sign'
  if (passportRedirectPath(input.redirectUrl)) return 'dcc'
  if (hostHint && !input.redirectUrl) return hostHint
  return 'smart-sign'
}

export function authPresentationGrantsMembership(tenant: AuthPresentationTenant): boolean {
  if (tenant === 'smart-sign') return false
  return tenantSelectionCreatesMembership(tenant)
}

export function getAuthPresentation(
  tenant: AuthPresentationTenant,
  mode: AuthPresentationMode,
): AuthPresentation {
  if (tenant === 'dcc' || tenant === 'lab') {
    const copy = tenant === 'dcc' ? DCC_COPY : LAB_COPY
    return {
      tenant,
      brand: copy.brand,
      outerTitle: copy.brand,
      outerSubtitle: null,
      hideOuterHeading: true,
      poweredBy: copy.poweredBy,
      grantsMembership: false,
      localization: {
        signIn: {
          start: {
            title: copy.signInTitle,
            subtitle: copy.signInSubtitle,
          },
          emailCode: {
            title: copy.verifyTitle,
          },
        },
        signUp: {
          start: {
            title: copy.signUpTitle,
            subtitle: copy.signUpSubtitle,
          },
          emailCode: {
            title: copy.verifyTitle,
          },
        },
      },
    }
  }

  return {
    tenant: 'smart-sign',
    brand: 'Smart Sign',
    outerTitle: 'Smart Sign',
    outerSubtitle: mode === 'sign-in' ? 'Sign in to your account' : 'Create your account',
    hideOuterHeading: false,
    poweredBy: null,
    localization: undefined,
    grantsMembership: false,
  }
}

export function getAuthAppearance(
  tenant: AuthPresentationTenant,
  resolvedTheme: ResolvedTheme,
  logoUrl = '/',
): ClerkAppearanceTheme {
  const dark = resolvedTheme === 'dark'

  if (tenant === 'dcc') {
    return {
      options: {
        unsafe_disableDevelopmentModeWarnings: false,
        logoLinkUrl: logoUrl,
      },
      variables: {
        colorPrimary: dark ? '#d3e7d6' : '#21573a',
        colorBackground: dark ? '#12221e' : '#fffefa',
        colorForeground: dark ? '#eef4ec' : '#172c22',
        colorMutedForeground: dark ? '#bfd1c4' : '#415a4c',
        colorInput: dark ? '#1c3229' : '#f2f5ef',
        colorInputForeground: dark ? '#eef4ec' : '#172c22',
      },
      elements: {
        rootBox: 'mx-auto',
        card: dark
          ? 'bg-[#12221e] border border-[rgb(230_248_234_/_17%)] rounded-lg shadow-none'
          : 'bg-[#fffefa] border border-[rgb(22_66_42_/_21%)] rounded-lg shadow-none',
      },
    }
  }

  if (tenant === 'lab') {
    return {
      options: {
        unsafe_disableDevelopmentModeWarnings: false,
        logoLinkUrl: logoUrl,
      },
      variables: {
        colorPrimary: dark ? '#93c5fd' : '#1d4ed8',
        colorBackground: dark ? '#0f172a' : '#f8fafc',
        colorForeground: dark ? '#e2e8f0' : '#0f172a',
        colorMutedForeground: dark ? '#94a3b8' : '#475569',
        colorInput: dark ? '#1e293b' : '#ffffff',
        colorInputForeground: dark ? '#e2e8f0' : '#0f172a',
      },
      elements: {
        rootBox: 'mx-auto',
        card: dark
          ? 'bg-[#0f172a] border border-slate-700 rounded-lg shadow-none'
          : 'bg-white border border-slate-200 rounded-lg shadow-none',
      },
    }
  }

  return {
    options: {
      unsafe_disableDevelopmentModeWarnings: false,
      logoLinkUrl: logoUrl,
    },
    variables: {
      colorPrimary: '#3b82f6',
      colorBackground: dark ? '#000000' : '#ffffff',
      colorForeground: dark ? '#ffffff' : '#111827',
      colorMutedForeground: dark ? '#9ca3af' : '#4b5563',
      colorInput: dark ? '#111827' : '#f9fafb',
      colorInputForeground: dark ? '#ffffff' : '#111827',
    },
    elements: {
      rootBox: 'mx-auto',
      card: dark
        ? 'bg-black/80 backdrop-blur-sm border border-gray-800 rounded-lg p-8 shadow-2xl'
        : 'bg-white border border-gray-200 rounded-lg p-8 shadow-xl',
      headerTitle: dark ? 'text-2xl font-bold text-white text-center' : 'text-2xl font-bold text-gray-900 text-center',
      headerSubtitle: dark ? 'text-gray-400 text-sm text-center' : 'text-gray-500 text-sm text-center',
      formButtonPrimary:
        'w-full bg-blue-600 text-white hover:bg-blue-700 font-semibold py-3 px-4 rounded-md transition-all duration-300',
      formFieldInput: dark
        ? 'w-full bg-gray-900 border border-gray-700 text-white placeholder-gray-500 py-3 px-4 rounded-md focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
        : 'w-full bg-white border border-gray-300 text-gray-900 placeholder-gray-400 py-3 px-4 rounded-md focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500',
      footerActionLink: 'text-blue-400 hover:text-blue-300 transition-colors',
    },
  }
}

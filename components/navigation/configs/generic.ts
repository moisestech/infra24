import {
  Home,
  GraduationCap,
  Bell,
  Users,
  Calendar,
  ClipboardList,
} from 'lucide-react'
import { NavigationConfig } from '../types'

export function genericOrgConfig(slug: string, name?: string | null): NavigationConfig {
  const label = name?.trim() || slug

  return {
    organization: {
      id: slug,
      name: label,
      slug,
      brandDisplay: { title: label },
    },
    colors: {
      primary: '#5b21b6',
      primaryLight: '#7c3aed',
      primaryDark: '#4c1d95',
      primaryAlpha: 'rgba(91, 33, 182, 0.1)',
      primaryAlphaLight: 'rgba(91, 33, 182, 0.05)',
      primaryAlphaDark: 'rgba(91, 33, 182, 0.15)',
    },
    features: {
      adminTools: true,
      surveys: true,
      analytics: true,
      digitalLab: false,
      workshops: true,
      announcements: true,
      members: true,
      submissions: false,
      roadmap: false,
      budget: false,
      impactRoi: false,
      aiTools: false,
      bookings: true,
    },
    navigation: {
      userItems: [
        {
          name: 'Overview',
          href: `/o/${slug}`,
          icon: Home,
          description: `${label} overview`,
          category: 'user',
        },
        {
          name: 'Operations',
          href: `/o/${slug}/operations`,
          icon: ClipboardList,
          description: 'Institutional operations',
          category: 'user',
        },
        {
          name: 'Workshops',
          href: `/o/${slug}/workshops`,
          icon: GraduationCap,
          description: 'Programs and training',
          category: 'user',
        },
        {
          name: 'Announcements',
          href: `/o/${slug}/announcements`,
          icon: Bell,
          description: 'Latest updates',
          category: 'user',
        },
        {
          name: 'Artists',
          href: `/o/${slug}/artists`,
          icon: Users,
          description: 'Community artists',
          category: 'user',
        },
        {
          name: 'Bookings',
          href: `/o/${slug}/bookings`,
          icon: Calendar,
          description: 'Book resources',
          category: 'user',
        },
      ],
      adminItems: [],
    },
  }
}

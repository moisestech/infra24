'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getThemeForOrganization, OrganizationTheme } from '@/lib/themes';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asColor(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

export function normalizeOrganizationTheme(
  raw: unknown,
  slug: string | null
): OrganizationTheme | null {
  const theme = asRecord(raw);
  if (!theme) return null;

  const template = getThemeForOrganization(slug || 'default');
  const templateColors = template.colors;
  const templateTypography = template.typography;
  const templateSpacing = template.spacing;
  const templateShadows = template.shadows;
  if (
    !templateColors?.primary ||
    !templateTypography ||
    !templateSpacing ||
    !templateShadows
  ) {
    return null;
  }

  const nestedColors = asRecord(theme.colors);
  const nestedPrimary = asColor(nestedColors?.primary);
  const flatPrimary = asColor(theme.primary);
  if (!nestedPrimary && !flatPrimary) return null;

  const colors = {
    ...templateColors,
    ...(nestedColors || {}),
    primary: nestedPrimary || flatPrimary || templateColors.primary,
    secondary:
      asColor(nestedColors?.secondary) ||
      asColor(theme.secondary) ||
      templateColors.secondary,
    accent:
      asColor(nestedColors?.accent) ||
      asColor(theme.accent) ||
      templateColors.accent,
    background:
      asColor(nestedColors?.background) ||
      asColor(theme.background) ||
      templateColors.background,
    text:
      asColor(nestedColors?.text) ||
      asColor(theme.text) ||
      templateColors.text,
  };

  return {
    id: typeof theme.id === 'string' ? theme.id : slug || 'unknown',
    name:
      typeof theme.name === 'string'
        ? theme.name
        : template.name || slug || 'Organization',
    colors,
    typography: templateTypography,
    spacing: templateSpacing,
    borderRadius:
      typeof theme.borderRadius === 'string'
        ? theme.borderRadius
        : template.borderRadius || '0.5rem',
    shadows: templateShadows,
    customStyles: asRecord(theme.customStyles) || undefined,
    createdAt:
      typeof theme.createdAt === 'string' ? theme.createdAt : new Date(0).toISOString(),
    updatedAt:
      typeof theme.updatedAt === 'string' ? theme.updatedAt : new Date(0).toISOString(),
  };
}

interface OrganizationThemeContextType {
  theme: OrganizationTheme | null;
  setTheme: (theme: OrganizationTheme | null) => void;
  organizationSlug: string | null;
  setOrganizationSlug: (slug: string | null) => void;
}

const OrganizationThemeContext = createContext<OrganizationThemeContextType | undefined>(undefined);

interface OrganizationThemeProviderProps {
  children: ReactNode;
  initialSlug?: string;
  initialTheme?: OrganizationTheme;
}

export function OrganizationThemeProvider({ 
  children, 
  initialSlug, 
  initialTheme 
}: OrganizationThemeProviderProps) {
  const [theme, setTheme] = useState<OrganizationTheme | null>(initialTheme || null);
  const [organizationSlug, setOrganizationSlug] = useState<string | null>(initialSlug || null);

  // Load theme based on organization slug
  useEffect(() => {
    if (organizationSlug) {
      // Load organization-specific theme from API
      const loadTheme = async () => {
        try {
          const response = await fetch(`/api/organizations/by-slug/${organizationSlug}/theme`);
          if (response.ok) {
            const data = await response.json();
            setTheme(normalizeOrganizationTheme(data.theme, organizationSlug));
          } else {
            console.error('Failed to load organization theme:', response.statusText);
            setTheme(null);
          }
        } catch (error) {
          console.error('Failed to load organization theme:', error);
          setTheme(null);
        }
      };

      loadTheme();
    } else {
      setTheme(null);
    }
  }, [organizationSlug]);

  return (
    <OrganizationThemeContext.Provider 
      value={{ 
        theme, 
        setTheme, 
        organizationSlug, 
        setOrganizationSlug 
      }}
    >
      {children}
    </OrganizationThemeContext.Provider>
  );
}

export function useOrganizationTheme() {
  const context = useContext(OrganizationThemeContext);
  if (context === undefined) {
    throw new Error('useOrganizationTheme must be used within an OrganizationThemeProvider');
  }
  return context;
}

'use client';

import { Button, ButtonProps } from '@/components/ui/button';
import { useOrganizationTheme } from '@/components/carousel/OrganizationThemeContext';
import { cn } from '@/lib/utils';

interface ThemeButtonProps extends Omit<ButtonProps, 'variant'> {
  variant?: 'primary' | 'secondary' | 'accent' | 'default' | 'destructive' | 'outline' | 'ghost' | 'link';
}

export function ThemeButton({ 
  variant = 'primary', 
  className, 
  children, 
  ...props 
}: ThemeButtonProps) {
  const { theme } = useOrganizationTheme();

  const getThemeStyles = () => {
    if (!theme?.colors?.primary) return {};

    const primary = theme.colors.primary;
    const secondary = theme.colors.secondary || primary;
    const accent = theme.colors.accent || primary;
    const background = theme.colors.background || '#ffffff';

    switch (variant) {
      case 'primary':
        return {
          backgroundColor: primary,
          color: background,
          borderColor: primary,
        };
      case 'secondary':
        return {
          backgroundColor: secondary,
          color: background,
          borderColor: secondary,
        };
      case 'accent':
        return {
          backgroundColor: accent,
          color: background,
          borderColor: accent,
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          color: primary,
          borderColor: primary,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          color: primary,
          borderColor: 'transparent',
        };
      default:
        return {};
    }
  };

  const themeStyles = getThemeStyles();

  return (
    <Button
      className={cn(
        'transition-colors duration-200',
        className
      )}
      style={themeStyles}
      {...props}
    >
      {children}
    </Button>
  );
}

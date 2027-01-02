'use client'

import { Suspense } from 'react'
import { TenantAuthPresenter } from '@/components/auth/TenantAuthPresenter'

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-current border-t-transparent" />
        </div>
      }
    >
      <TenantAuthPresenter mode="sign-in" />
    </Suspense>
  )
}

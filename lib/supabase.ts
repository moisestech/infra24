import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function requireEnv(name: string) {
  const value = process.env[name]
  if (!value) throw new Error('Supabase client is unavailable')
  return value
}

function lazyClient(urlName: string, keyName: string, options?: { persistSession?: boolean }): SupabaseClient {
  let client: SupabaseClient | undefined
  return new Proxy({} as SupabaseClient, {
    get(_target, prop, receiver) {
      if (!client) {
        client = createClient(requireEnv(urlName), requireEnv(keyName), {
          auth: { autoRefreshToken: false, persistSession: options?.persistSession ?? false },
        })
      }
      const value = Reflect.get(client, prop, receiver)
      return typeof value === 'function' ? value.bind(client) : value
    },
  })
}

// Server-side Supabase client (for API routes). Safe to call at import time.
export function getSupabaseAdmin() {
  if (typeof window !== 'undefined') {
    throw new Error('supabaseAdmin can only be used on the server side');
  }

  return lazyClient('NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', { persistSession: false });
}

// Export createClient for API routes that need it
export { createClient };

// Client-side Supabase client (for components)
export function createSupabaseClient(token?: string) {
  return createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'), {
    global: {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    },
  });
}

// Default client-side Supabase client (for components that don't need auth).
// The client is created on first use so importing this module does not require credentials.
export const supabaseClient = lazyClient('NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', { persistSession: true });

// Hook for use in components
export function useSupabase() {
  // This will be used in components that need Supabase access
  // The token will be passed from the Clerk session
  return {
    createClient: (token: string) => createSupabaseClient(token),
  };
}

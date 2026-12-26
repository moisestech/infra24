import { Webhook } from 'svix'
import { headers } from 'next/headers'
import type { WebhookEvent } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import {
  clerkMembershipCaptureConfig, normalizeClerkMembershipEvent,
} from '@/lib/dcc/membership/clerk-event'
import { passportDatabaseUrl, queryPassport } from '@/lib/dcc/passport/store'

export const dynamic = 'force-dynamic'

function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Server database is not configured')
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function POST(req: Request) {
  const h = await headers()
  const messageId = h.get('svix-id')
  const timestamp = h.get('svix-timestamp')
  const signature = h.get('svix-signature')
  const secret = process.env.CLERK_WEBHOOK_SECRET
  if (!messageId || !timestamp || !signature) return new Response('Missing webhook signature', { status: 400 })
  if (!secret) return new Response('Webhook is not configured', { status: 503 })

  const rawBody = await req.text()
  let evt: WebhookEvent
  try {
    evt = new Webhook(secret).verify(rawBody, {
      'svix-id': messageId, 'svix-timestamp': timestamp, 'svix-signature': signature,
    }) as WebhookEvent
  } catch {
    return new Response('Invalid webhook signature', { status: 400 })
  }

  try {
    const legacyEnabled = process.env.CLERK_LEGACY_ORG_MEMBERSHIP_ENABLED !== 'false'
    let config: ReturnType<typeof clerkMembershipCaptureConfig>
    try {
      config = clerkMembershipCaptureConfig(process.env)
    } catch {
      return new Response('Membership capture is not configured', { status: 503 })
    }
    const event = normalizeClerkMembershipEvent(evt, messageId, config)
    let dccState: string | null = null

    if (event && passportDatabaseUrl()) {
      const captured = await queryPassport<{ dcc_capture_clerk_membership_event: string }>(
        `select public.dcc_capture_clerk_membership_event($1,$2,$3,$4,$5,$6,$7) as dcc_capture_clerk_membership_event`,
        [
          event.p_instance,
          event.p_event_id,
          event.p_subject,
          event.p_event_type,
          event.p_account_created_at,
          event.p_email_verified,
          event.p_cutover,
        ],
      )
      dccState = captured.rows[0]?.dcc_capture_clerk_membership_event ?? null
    }

    if (!legacyEnabled) return new Response(event ? 'DCC event handled' : 'Webhook ignored', { status: 200 })

    const supabase = getServerSupabase()

    if (evt.type === 'user.created') {
      if (dccState === 'deleted') return new Response('Previously deleted account', { status: 200 })
      const userId = evt.data.id
      const primary = evt.data.email_addresses?.find(
        (e) => e.id === evt.data.primary_email_address_id
      )
      if (primary) {
        const { data: existing, error: existingError } = await supabase
          .from('org_memberships')
          .select('id')
          .eq('clerk_user_id', userId)
          .is('org_id', null)
          .limit(1)
        if (existingError) throw new Error('Organization membership lookup failed')
        if (!existing?.length) {
          const { error } = await supabase.from('org_memberships').insert({
            clerk_user_id: userId,
            role: 'resident',
            org_id: null,
            joined_at: new Date().toISOString(),
          })
          if (error && error.code !== '23505') throw new Error('Organization membership insert failed')
        }
      }
      return new Response('Account creation handled', { status: 200 })
    }

    if (evt.type === 'user.updated') {
      return new Response('Account update handled', { status: 200 })
    }

    if (evt.type === 'user.deleted') {
      if (typeof evt.data.id !== 'string' || !evt.data.id) {
        return new Response('Deleted account identifier missing', { status: 400 })
      }
      const { error } = await supabase
        .from('org_memberships')
        .delete()
        .eq('clerk_user_id', evt.data.id)
      if (error) throw new Error('Organization membership removal failed')
      return new Response('Account deletion handled', { status: 200 })
    }

    return new Response('Webhook processed successfully', { status: 200 })
  } catch {
    return new Response('Webhook persistence unavailable', { status: 503 })
  }
}

import { Resend } from 'resend'

export function lazyResend() {
  let client: Resend | undefined
  return new Proxy({} as Resend, {
    get(_target, prop, receiver) {
      if (!client) {
        const key = process.env.RESEND_API_KEY
        if (!key) throw new Error('Email client is unavailable')
        client = new Resend(key)
      }
      const value = Reflect.get(client, prop, receiver)
      return typeof value === 'function' ? value.bind(client) : value
    },
  })
}

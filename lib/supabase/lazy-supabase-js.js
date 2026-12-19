const real = require('../../node_modules/@supabase/supabase-js/dist/main/index.js')

function createClient(url, key, options) {
  let client
  return new Proxy(
    {},
    {
      get(_target, prop, receiver) {
        if (!client) {
          if (!url || !key) throw new Error('Supabase client is unavailable')
          client = real.createClient(url, key, options)
        }
        const value = Reflect.get(client, prop, receiver)
        return typeof value === 'function' ? value.bind(client) : value
      },
    }
  )
}

module.exports = { ...real, createClient }

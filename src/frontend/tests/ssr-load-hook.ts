import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// SSR component tests ignore stylesheet imports. Explicitly load React's
// CommonJS entry points because Node 22.16's synchronous hook rejects the
// null source returned by its default CommonJS loader for tsx namespaces.
export function registerSsrHooks() {
  return registerHooks({ load(url, context, next) {
    if (url.startsWith('file:')) {
      const path = new URL(url).pathname
      if (path.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
      if (/\/node_modules\/react(?:-dom)?\/.*\.js$/.test(path)) return { format: 'commonjs', source: readFileSync(new URL(url)), shortCircuit: true }
    }
    return next(url, context)
  } })
}

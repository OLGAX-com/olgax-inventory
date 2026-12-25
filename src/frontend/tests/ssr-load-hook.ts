import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// SSR component tests ignore stylesheet imports. Explicitly load React's
// CommonJS entry points because Node 22.16's synchronous hook rejects the
// null source returned by its default CommonJS loader for tsx namespaces.
export function registerSsrHooks() {
  return registerHooks({
    load(url, context, next) {
      if (url.startsWith('file:')) {
        const path = new URL(url).pathname
        // Vite replaces this build-time value in production; Node SSR does not have import.meta.env.
        // Default to Real just like the application; sessions remain explicit test fixtures.
        if (path.endsWith('/src/app/config.ts')) {
          const result = next(url, context)
          if (result.source != null)
            return {
              ...result,
              source: String(result.source).replace(
                /import\.meta\.env\.VITE_APP_MODE/g,
                'undefined',
              ),
            }
          return result
        }
        if (path.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
        if (/\/node_modules\/react(?:-dom)?\/.*\.js$/.test(path))
          return { format: 'commonjs', source: readFileSync(new URL(url)), shortCircuit: true }
      }
      return next(url, context)
    },
  })
}

import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { graduationApiPath } from './src/graduation-api.js'
import worker from './src/worker.js'

// Run the release archive and public figure roster against Wrangler's persistent local D1.
function graduationDevelopmentApi() {
  return {
    name: 'graduation-development-api',
    configureServer(server) {
      let platform
      server.httpServer?.once('close', () => platform?.then(instance => instance.dispose()).catch(() => {}))
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'))
        if (url.pathname !== '/api/claims' && url.pathname !== graduationApiPath && !url.pathname.startsWith(graduationApiPath + '/')) return next()
        try {
          platform ??= import('wrangler').then(({ getPlatformProxy }) => getPlatformProxy({ remoteBindings: false }))
          const { env, ctx } = await platform
          const response = await worker.fetch(new Request(url, { method: req.method }), env, ctx)
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(await response.text())
        } catch (error) {
          platform = undefined
          next(error)
        }
      })
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: './',
    plugins: [graduationDevelopmentApi(), {
      name: 'public-profile-styles',
      apply: 'build',
      buildStart() {
        for (const file of ['tokens.css', 'site-navigation.css']) {
          this.emitFile({ type: 'asset', fileName: `brand/${file}`, source: readFileSync(new URL(`./src/${file}`, import.meta.url), 'utf8') })
        }
      }
    }],
    build: {
      rolldownOptions: {
        input: { index: resolve('index.html'), graduation: resolve('graduation.html'), 'profile-viewer': resolve('src/profile-viewer.js') },
        output: {
          entryFileNames: chunk => chunk.name === 'profile-viewer' ? 'assets/profile-viewer.js' : 'assets/[name]-[hash].js',
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /three[.]core[.]js$/ },
              { name: 'three-renderer', test: /three[.]module[.]js$/ }
            ]
          }
        }
      }
    },
    define: {
      __SOURCE_REPOSITORY__: JSON.stringify(env.SOURCE_REPOSITORY || 'langgenius/dify')
    }
  }
})

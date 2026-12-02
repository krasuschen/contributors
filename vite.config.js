import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: './',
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

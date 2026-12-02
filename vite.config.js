import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: './',
    build: {
      rolldownOptions: {
        output: {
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

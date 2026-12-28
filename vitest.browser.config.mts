import { defineConfig } from 'vitest/config'
import { webdriverio } from '@vitest/browser-webdriverio'
import typescript from '@rollup/plugin-typescript'
import * as transformer from './packages/cheap/build/transformer.mjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { preCompile } from './vitest.node.config.mts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    tsconfigPaths: true
  },
  build: {
    sourcemap: process.env.GENERATE_SOURCEMAP === 'true'
  },
  optimizeDeps: {
    rolldownOptions: {
      plugins: [
        preCompile(false)
      ]
    }
  },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['test/browser/**/*.test.ts'],
          browser: {
            enabled: true,
            provider: webdriverio({
              capabilities: {
                // macOS periodically purges files (but not folders) from the default os.tmpdir() cache,
                // leaving a gutted install that bricks the chromedriver setup - so keep the cache
                // somewhere persistent
                'wdio:chromedriverOptions': {
                  cacheDir: path.resolve(__dirname, 'node_modules/.cache/webdriver')
                },
                'goog:chromeOptions': {
                  args: ['--autoplay-policy=no-user-gesture-required']
                }
              }
            }),
            instances: [{ browser: 'chrome' }],
            // A bunch of features need the head
            headless: false,
            screenshotFailures: false
          }
        }
      }
    ]
  },
  plugins: [
    {
      name: 'raw-shader',
      enforce: 'pre',
      transform(code, id) {
        if (/\.(glsl|vert|frag|wgsl)$/.test(id)
          && !id.includes('node_modules')
        ) {
          return {
            code: `export default ${JSON.stringify(code)};`,
            map: null
          }
        }
      }
    },
    typescript({
      tsconfig: './tsconfig.browser.json',
      transformers: {
        before: [
          {
            type: 'program',
            factory: (program) => {
              return transformer.before(program, {
                tmpPath: path.resolve(__dirname, './dist'),
                cheapSourcePath: path.resolve(__dirname, './packages/cheap/src'),
                defined: {
                  ENV_NODE: false,
                  ENABLE_THREADS: false
                }
              })
            }
          }
        ]
      }
    })
  ]
})

import { defineConfig } from 'vitest/config'
import typescript from '@rollup/plugin-typescript'
import * as transformer from './packages/cheap/build/transformer.mjs'
import path from 'node:path'
import ts from 'typescript'

export function preCompile(nodeEnv: boolean) {
  return {
    name: 'typescript-scan-transform',

    transform(code: string, id: string) {
      const file = id.split('?')[0]

      if (!/[WebAssemblyRunner|getRandomValues|thread|heap|runThread]\.ts$/.test(file)) {
        return null
      }

      const result = ts.transpileModule(code, {
        fileName: file,
        compilerOptions: {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext
        },
        transformers: {
          before: [transformer.preCompile({
            projectPath: __dirname,
            defined: {
              ENV_NODE: nodeEnv
            }
          })]
        }
      })

      return {
        code: result.outputText,
        map: result.sourceMapText
      }
    }
  }
}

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
        preCompile(true)
      ]
    }
  },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['test/node/**/*.test.ts'],
          environment: 'node',
          // Run after the browser tests instead of alongside them so the two don't fight over CPU
          sequence: { groupOrder: 1 }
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
      tsconfig: './tsconfig.node.json',
      transformers: {
        before: [
          {
            type: 'program',
            factory: (program) => {
              return transformer.before(program, {
                tmpPath: path.resolve(__dirname, './dist'),
                cheapSourcePath: path.resolve(__dirname, './packages/cheap/src'),
                defined: {
                  ENV_NODE: true
                }
              })
            }
          }
        ]
      }
    })
  ]
})

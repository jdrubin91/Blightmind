import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

const RUNTIME_ASSET_DIRS = ['sprites', 'tiles', 'ui', 'audio', 'palette']
const RUNTIME_ASSET_FILES = ['style/style_board.png']
const EXCLUDED_LEGACY_FILES = new Set([
  'childv2.png',
  'childv2_resized_64.png',
  'childv2_walking_east.png',
  'childv2_walking_north.png',
  'childv2_walking_south.png',
  'spider_botv2.png',
  'spider_botv2_resized_64.png',
  'metadata.json'
])

function copyDirFiltered(src: string, dest: string) {
  if (!fs.existsSync(src)) return
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (
      entry.name === '.DS_Store' ||
      entry.name === '_raw' ||
      entry.name.endsWith('.py') ||
      EXCLUDED_LEGACY_FILES.has(entry.name)
    ) {
      continue
    }
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDirFiltered(srcPath, destPath)
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

function copyRuntimeAssetsPlugin() {
  return {
    name: 'blightmind-copy-runtime-assets',
    closeBundle() {
      const rootDir = process.cwd()
      const distAssetsDir = path.join(rootDir, 'dist', 'assets')
      for (const dir of RUNTIME_ASSET_DIRS) {
        copyDirFiltered(path.join(rootDir, 'assets', dir), path.join(distAssetsDir, dir))
      }
      for (const relFile of RUNTIME_ASSET_FILES) {
        const srcFile = path.join(rootDir, 'assets', relFile)
        const destFile = path.join(distAssetsDir, relFile)
        if (fs.existsSync(srcFile)) {
          fs.mkdirSync(path.dirname(destFile), { recursive: true })
          fs.copyFileSync(srcFile, destFile)
        }
      }
    }
  }
}

export default defineConfig({
  base: './',
  plugins: [copyRuntimeAssetsPlugin()],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) {
            return 'vendor-phaser';
          }
          return undefined;
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./vitest.setup.ts'],
  }
})

// scripts/build-icon.mjs
// Render assets/app-icon.svg → assets/app-icon.png at 1024×1024.
// `pnpm run icon` chains this with `tauri icon`, which then explodes
// the PNG into all the per-platform sizes Tauri ships (.icns / .ico /
// 32x32.png / 128x128.png / 128x128@2x.png).

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SVG_PATH = resolve(ROOT, 'assets/app-icon.svg')
const PNG_PATH = resolve(ROOT, 'assets/app-icon.png')

const svg = readFileSync(SVG_PATH, 'utf8')

const resvg = new Resvg(svg, {
  fitTo: { mode: 'width', value: 1024 },
  // System fonts cover PingFang SC (mac) and 寻's other fallbacks.
  font: {
    loadSystemFonts: true,
    defaultFontFamily: 'PingFang SC',
  },
  // Transparent area outside the squircle.
  background: 'rgba(0,0,0,0)',
})

const png = resvg.render().asPng()
writeFileSync(PNG_PATH, png)

console.log(`✓ wrote ${PNG_PATH} (${png.byteLength.toLocaleString()} bytes)`)

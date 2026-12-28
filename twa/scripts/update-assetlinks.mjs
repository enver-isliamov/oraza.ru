#!/usr/bin/env node
// Updates public/.well-known/assetlinks.json with validated SHA-256 cert fingerprints.
// Usage:
//   node twa/scripts/update-assetlinks.mjs AA:BB:...:FF [CC:DD:...:11 ...]
//   Optional flags: --out <path>  --package <id>

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = path.resolve(__dirname, '../../public/.well-known/assetlinks.json')
const DEFAULT_PACKAGE = 'ru.oraza.app'
const SHA256_RE = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/

const args = process.argv.slice(2)
let outPath = DEFAULT_OUT
let packageName = DEFAULT_PACKAGE
const fingerprints = []

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--out' && args[i + 1]) {
    outPath = path.resolve(args[++i])
  } else if (arg === '--package' && args[i + 1]) {
    packageName = args[++i].trim()
  } else if (arg.startsWith('--')) {
    console.error(`Unknown flag: ${arg}`)
    process.exit(1)
  } else {
    fingerprints.push(arg.trim().toUpperCase())
  }
}

if (fingerprints.length === 0) {
  console.error('Provide at least one SHA-256 certificate fingerprint (format AA:BB:...:FF).')
  process.exit(1)
}

if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(packageName)) {
  console.error(`Invalid Android package name: ${packageName}`)
  process.exit(1)
}

const unique = []
for (const fp of fingerprints) {
  if (!SHA256_RE.test(fp)) {
    console.error(`Invalid SHA-256 fingerprint format (expected 32 hex pairs separated by colons): ${fp}`)
    process.exit(1)
  }
  if (!unique.includes(fp)) unique.push(fp)
}

const payload = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: packageName,
      sha256_cert_fingerprints: unique,
    },
  },
]

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
console.log(`Updated ${outPath} with ${unique.length} fingerprint(s) for ${packageName}`)

#!/usr/bin/env node
/**
 * One release step: bump the version, commit everything, tag it, and print the
 * publish commands. Keeps every version in git so a plugin update always has a
 * matching tag and CHANGELOG entry.
 *
 *   node scripts/release.mjs patch "fix: …"
 *   node scripts/release.mjs minor "feat: …"
 *   node scripts/release.mjs 0.3.0 "feat: …"
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const manifestPath = join(root, 'package.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

const [bump = 'patch', message] = process.argv.slice(2)
const current = manifest.version.split('.').map(Number)

function nextVersion(kind) {
  if (/^\d+\.\d+\.\d+$/.test(kind)) return kind
  const [major, minor, patch] = current
  if (kind === 'major') return `${major + 1}.0.0`
  if (kind === 'minor') return `${major}.${minor + 1}.0`
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`
  throw new Error(`unknown bump "${kind}" (use major, minor, patch, or an explicit x.y.z)`)
}

const version = nextVersion(bump)
manifest.version = version
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

const run = (...args) => execFileSync('git', args, { cwd: root, stdio: 'inherit' })
const subject = message ?? `release: v${version}`
run('add', '-A')
run('commit', '-m', subject)
run('tag', '-a', `v${version}`, '-m', `v${version}`)

console.log(`\n✔ v${version} committed and tagged\n`)
console.log('Next steps:')
console.log(`  npm publish            # publishes dsh-usage-stats@${version}`)
console.log(`  git push --follow-tags # pushes the commit and the tag`)
console.log('  add the version to the community catalog entry, if you list the plugin there')

#!/usr/bin/env node
// Electron is a devDependency, so `npm audit --omit=dev` never looks at it even
// though it ships inside the app. This fails on an advisory against it, or when
// its major falls out of the three lines Electron supports.
const { spawnSync } = require('child_process')

const SUPPORTED_LINES = 3
const BLOCKING = ['moderate', 'high', 'critical']

// npm audit exits non-zero when it finds something, so judge by the output
function npmJson(args) {
  const { stdout, stderr } = spawnSync('npm', [...args, '--json'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  })
  try {
    return JSON.parse(stdout)
  } catch (e) {
    throw new Error(`npm ${args.join(' ')} failed: ${stderr || e.message}`)
  }
}

const major = version => Number(version.split('.')[0])

const installed = require('../package-lock.json').packages['node_modules/electron'].version
const latest = npmJson(['view', 'electron', 'dist-tags.latest'])
const report = npmJson(['audit'])

if (typeof latest !== 'string' || !report.vulnerabilities) {
  throw new Error('Could not read the npm registry, refusing to pass')
}

const failures = []
const oldest = major(latest) - SUPPORTED_LINES + 1

if (major(installed) < oldest) {
  failures.push(`electron ${installed} is out of support (supported: ${oldest} to ${major(latest)})`)
}

const advisory = report.vulnerabilities.electron
if (advisory && BLOCKING.includes(advisory.severity)) {
  const details = advisory.via.map(v => (typeof v === 'string' ? v : `${v.title} ${v.url}`))
  failures.push(`electron ${installed} has a ${advisory.severity} advisory: ${details.join('; ')}`)
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log(`electron ${installed}: supported line, no advisories`)

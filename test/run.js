#!/usr/bin/env node
// Runs every test/*.test.js file.
//
//   npm install   (once, for adhan-js, the tests' reference)
//   npm test
//
// Expected times depend on the time zone: Europe/Paris is pinned before any
// Date is created, restarting node if needed.

const TZ = "Europe/Paris"
if (process.env.TZ !== TZ) {
  const { spawnSync } = require("child_process")
  const result = spawnSync(process.execPath, [__filename], {
    stdio: "inherit",
    env: { ...process.env, TZ }
  })
  process.exit(result.status === null ? 1 : result.status)
}

const fs = require("fs")
const path = require("path")

let failures = 0
for (const file of fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js")).sort()) {
  console.log(`\n${file}`)
  try {
    require(path.join(__dirname, file))((line) => console.log(`  ✓ ${line}`))
  } catch (error) {
    failures++
    console.log(`  ✗ ${error.message}`)
  }
}

console.log(failures === 0 ? "\nAll tests pass." : `\n${failures} file(s) failing.`)
process.exit(failures === 0 ? 0 : 1)

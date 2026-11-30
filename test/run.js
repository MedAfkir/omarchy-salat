#!/usr/bin/env node
// Lance tous les fichiers test/*.test.js.
//
//   npm install   (une fois, pour adhan-js, la référence des tests)
//   npm test
//
// Les horaires attendus dépendent du fuseau horaire pour les tests du modèle :
// on fixe Europe/Paris avant de créer la moindre Date, quitte à relancer node.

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

console.log(failures === 0 ? "\nTous les tests passent." : `\n${failures} fichier(s) en échec.`)
process.exit(failures === 0 ? 0 : 1)

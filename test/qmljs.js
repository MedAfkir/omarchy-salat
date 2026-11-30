// Loads under node the JavaScript libraries written for QML.
//
// They start with `.pragma library` and import their neighbours with
// `.import "X.js" as X`, two directives node does not understand: they are
// stripped and the imports are supplied by hand.

const fs = require("fs")
const path = require("path")

const ROOT = path.join(__dirname, "..")
const cache = new Map()

function load(relative) {
  const file = path.join(ROOT, relative)
  if (cache.has(file)) return cache.get(file)

  const imports = {}
  const source = fs.readFileSync(file, "utf8")
    .replace(/^\s*\.pragma\s+library\s*$/m, "")
    .replace(/^\s*\.import\s+"([^"]+)"\s+as\s+(\w+)\s*$/gm, (line, dependency, name) => {
      imports[name] = path.join(path.dirname(relative), dependency)
      return ""
    })

  const names = Object.keys(imports)
  const values = names.map((name) => load(imports[name]))
  const mod = { exports: {} }
  new Function("module", "exports", ...names, source)(mod, mod.exports, ...values)
  cache.set(file, mod.exports)
  return mod.exports
}

module.exports = { load }

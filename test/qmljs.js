// Charge sous node les bibliothèques JavaScript écrites pour QML.
//
// Elles commencent par `.pragma library` et importent leurs voisines avec
// `.import "X.js" as X`, deux directives que node ne comprend pas : on les
// retire et on fournit les imports à la main.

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

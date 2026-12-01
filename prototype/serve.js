// PROTOTYPE, throwaway: serves the repository so prototype/panel-header.html
// can load the real lib/*.js and i18n/*.json. Not part of the plugin.
//
//   npm run prototype

const http = require("http")
const fs = require("fs")
const path = require("path")

const ROOT = path.join(__dirname, "..")
const PORT = Number(process.env.PORT) || 4317
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
}

http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split("?")[0])
  if (url === "/") url = "/prototype/panel-header.html"
  const file = path.normalize(path.join(ROOT, url))
  if (!file.startsWith(ROOT)) {
    res.writeHead(403)
    return res.end()
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404)
      return res.end("not found")
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store"
    })
    res.end(data)
  })
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Panel header prototype: http://localhost:${PORT}/?variant=all`)
})

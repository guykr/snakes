import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

// Keep the production build playable directly from file://, even offline.
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 100000, modulePreload: false },
  plugins: [
    {
      name: 'offline-game',
      apply: 'build',
      transformIndexHtml(html, ctx) {
        const license = readFileSync('node_modules/@fontsource-variable/fredoka/LICENSE', 'utf8')
        const inline = html
          .replace(
            /"\.\/(icon|title|gulp|reef)\.svg"/g,
            (_, name) =>
              '"data:image/svg+xml;base64,' + readFileSync('public/' + name + '.svg', 'base64') + '"',
          )
          .replace(
            /<script [^>]*src="\.\/([^"]+)"><\/script>/,
            (_, path) => '<script type="module">' + ctx.bundle[path].code + '</script>',
          )
          .replace(
            /<link rel="stylesheet" [^>]*href="\.\/([^"]+)">/,
            (_, path) => '<style>' + ctx.bundle[path].source + '</style>',
          )
        return inline + '\n<!-- Fredoka font\n' + license + '\n-->'
      },
    },
  ],
})

// usage: node examples/pretty-print.js file.xml
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { SAXStream } from 'sax'

const file = process.argv[2]
if (!file) throw new Error('usage: node pretty-print.js file.xml')

const escape = s =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

let level = 0
const print = s => console.log('  '.repeat(level) + s)

const printer = new SAXStream(false, { lowercase: true, trim: true })
printer.onopentag = tag => {
  const attributes = Object.entries(tag.attributes)
  print(
    `<${tag.name}${attributes.map(([k, v]) => ` ${k}="${escape(v)}"`).join('')}>`,
  )
  level++
}
printer.onclosetag = name => {
  level--
  print(`</${name}>`)
}
printer.ontext = text => print(escape(text))
printer.oncdata = data => print(`<![CDATA[${data}]]>`)
printer.oncomment = comment => print(`<!--${comment}-->`)
printer.ondoctype = doctype => print(`<!DOCTYPE${doctype}>`)

await Readable.toWeb(createReadStream(file)).pipeTo(printer)

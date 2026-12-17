// Print each event, with its place in the document.
import { readFileSync } from 'node:fs'
import { EVENTS, parser } from 'sax'

const xml = readFileSync(new URL('./test.xml', import.meta.url), 'utf8')
const loose = parser(false, { trim: true })

for (const event of EVENTS) {
  loose['on' + event] = data => {
    console.log(`${loose.line}:${loose.column} ${event}`, data ?? '')
  }
}

// The chunks can be split at any place.
for (let i = 0; i < xml.length;) {
  const size = Math.ceil(Math.random() * 1000)
  loose.write(xml.slice(i, i + size))
  i += size
}
loose.close()

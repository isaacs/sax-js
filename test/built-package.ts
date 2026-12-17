// Tests of the files that programs load. `npm run build` makes them.
import { createRequire } from 'node:module'
import { assert, test } from 'ubqtest'
import * as source from '../src/index.ts'

const require = createRequire(import.meta.url)
const load: [string, () => unknown][] = [
  ['import', () => import('sax')],
  ['require()', () => require('sax')],
  ['import of sax/raw', () => import('sax/raw')],
  ['require() of sax/raw', () => require('sax/raw')],
]

for (const [name, fn] of load) {
  test(`the built package works with ${name}`, async () => {
    const sax = (await fn()) as typeof source
    const names = Object.keys(sax).filter(key => key !== '__esModule')
    assert.deepEqual(names.sort(), Object.keys(source).sort())
    assert.deepEqual(
      Object.keys(sax.default).sort(),
      Object.keys(source.default).sort(),
    )

    const p = sax.parser(true)
    const log: string[] = []
    p.onopentag = tag => log.push(tag.name)
    p.ontext = text => log.push(text)
    p.write('<a>b &amp; c</a>').close()
    assert.deepEqual(log, ['a', 'b & c'])
  })
}

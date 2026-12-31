import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'
import type { SAXLocation, SAXOptions } from '../src/index.ts'

const place = (xml: string, position: number): SAXLocation => {
  const before = xml.slice(0, position)
  return {
    position,
    line: before.split('\n').length - 1,
    column: position - (before.lastIndexOf('\n') + 1),
  }
}

// Each thing that has a location, for each way to split the document.
const read = (xml: string, strict: boolean, opt: SAXOptions = {}) => {
  const logs = new Set<string>()
  for (let i = 0; i <= xml.length; i++) {
    const p = sax.parser(strict, { ...opt, locations: true })
    const log: [string, SAXLocation | null | undefined][] = []
    p.onerror = () => p.resume()
    p.onopentagstart = t => log.push([`<${t.name}`, t.start])
    p.onattribute = a => {
      log.push([a.name, a.start])
      if (a.valueStart) log.push([a.value, a.valueStart])
    }
    p.onclosetag = () => log.push(['<', p.tokenStart])
    p.oncomment = s => log.push([`<!--${s}`, p.tokenStart])
    p.write(xml.slice(0, i)).write(xml.slice(i)).close()
    logs.add(JSON.stringify(log))
  }
  assert.equal(logs.size, 1, [...logs].join('\n'))
  const log = JSON.parse([...logs][0]!) as [string, SAXLocation][]
  for (const [source, start] of log) {
    assert.deepEqual(start, place(xml, start.position))
    const found = xml.slice(start.position, start.position + source.length)
    assert.equal(found, source)
  }
  return log.map(([source]) => source)
}

const xml = `<!--x-->
<root
      foo="one"
  a:bar = 'two' xmlns:a="u"
     >Hello
<b c="" d="3"/> <!--y-->
  </root>`

for (const strict of [true, false]) {
  for (const xmlns of [true, false]) {
    for (const eol of ['\n', '\r\n']) {
      const name = JSON.stringify({ strict, xmlns, eol })
      test(`locations are exact, ${name}`, () => {
        assert.deepEqual(
          read(xml.replaceAll('\n', eol), strict, {
            xmlns,
            keepCase: true,
          }),
          [
            '<!--x',
            '<root',
            'foo',
            'one',
            'a:bar',
            'two',
            'xmlns:a',
            'u',
            '<b',
            'c',
            '',
            'd',
            '3',
            '<',
            '<!--y',
            '<',
          ],
        )
      })
    }
  }
}

test('locations of attributes that are not valid XML', () => {
  for (const xmlns of [true, false]) {
    assert.deepEqual(
      read('<a\nb=1 c\r\nd e="2"f="3"\r\n g/>', false, {
        xmlns,
        keepCase: true,
      }),
      ['<a', 'b', '1', 'c', 'd', 'e', '2', 'f', '3', 'g', '<'],
    )
  }
})

test('without the option there are no locations', () => {
  for (const opt of [{}, { locations: true, position: false }]) {
    const p = sax.parser(true, opt)
    p.onopentag = tag => assert.equal('start' in tag, false)
    p.onattribute = a => assert.deepEqual(a, { name: 'b', value: '1' })
    p.write('<a b="1">')
    assert.equal(p.tokenStart, null)
  }
})

test('time is linear for a long line', { timeout: 60_000 }, () => {
  const xml = '<r>' + '<a/>x'.repeat(400_000) + '</r>'
  for (const locations of [true, false]) {
    const p = sax.parser(true, { locations })
    let column = 0
    p.onopentag = () => {
      column = p.column
    }
    const start = Date.now()
    p.write(xml)
    const ms = Date.now() - start
    assert.equal(p.line, 0)
    assert.equal(p.column, xml.length)
    assert.equal(column, xml.length - 'x</r>'.length)
    // less than 100 ms, or many seconds if it is not linear
    assert(ms < 2000, `took ${ms} ms`)
    p.close()
  }
})

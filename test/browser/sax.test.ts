// Tests of the built ESM files in a real browser page (Chromium). Run
// `npm run build` first. `npm run test:browser` does both.
//
// The function of each `page.evaluate()` call runs in the page. It
// cannot use a name of this file. It gets `sax` from the page, and
// returns plain data for the assertions.
import { assert, test } from 'ubqtest'
import { browser } from 'ubqtest/browser'

type Sax = typeof import('../../src/index.ts')
type Kinds = Record<'Buffer' | 'process' | 'require' | 'module', string>
type PageGlobals = {
  sax: Sax
  globals: { before: Kinds; after: Kinds }
}

// The first test of a run starts the browser.
const timeout = 30_000

const open = async () => {
  const page = await browser()
  await page.goto('/test/browser/page.html')
  await page.waitForFunction(() => 'sax' in globalThis)
  return page
}

test('it loads with no global of Node.js', { timeout }, async () => {
  const page = await open()
  const res = await page.evaluate(() => {
    const { sax, globals } = globalThis as unknown as PageGlobals
    return { globals, names: Object.keys(sax).sort() }
  })
  const none = {
    Buffer: 'undefined',
    process: 'undefined',
    require: 'undefined',
    module: 'undefined',
  }
  assert.deepEqual(res.globals, { before: none, after: none })
  for (const name of ['parser', 'SAXParser', 'SAXStream', 'events']) {
    assert.contains(res.names, name)
  }
})

test('the parser gives events for a string', { timeout }, async () => {
  const page = await open()
  const log = await page.evaluate(() => {
    const { sax } = globalThis as unknown as PageGlobals
    const log: unknown[] = []
    const p = sax.parser(true)
    p.onopentag = t => log.push(['open', t.name, { ...t.attributes }])
    p.onclosetag = n => log.push(['close', n])
    p.ontext = s => log.push(['text', s])
    p.oncdata = s => log.push(['cdata', s])
    p.oncomment = s => log.push(['comment', s])
    p.onprocessinginstruction = pi => log.push(['pi', pi.name, pi.body])
    p.onerror = er => {
      log.push(['error', er.message, p.line, p.column])
      p.resume()
    }
    p.write('<?x y?><a b="1 &amp; 2">t&lt;<!--c--><![CDATA[d]]>\n')
    p.write('<e/></f></a>').close()
    return log
  })
  assert.deepEqual(log, [
    ['pi', 'x', 'y'],
    ['open', 'a', { b: '1 & 2' }],
    ['text', 't<'],
    ['comment', 'c'],
    ['cdata', 'd'],
    ['text', '\n'],
    ['open', 'e', {}],
    ['close', 'e'],
    ['error', 'Unexpected close tag\nLine: 1\nColumn: 8\nChar: >', 1, 8],
    [
      'error',
      'Unmatched closing tag: f\nLine: 1\nColumn: 8\nChar: >',
      1,
      8,
    ],
    ['close', 'a'],
  ])
})

test('the parser reads bytes', { timeout }, async () => {
  const page = await open()
  const res = await page.evaluate(() => {
    const { sax } = globalThis as unknown as PageGlobals
    const read = (chunks: Uint8Array[]) => {
      const text: string[] = []
      const p = sax.parser(true)
      p.ontext = s => text.push(s)
      for (const c of chunks) p.write(c)
      p.close()
      return text.join('')
    }
    // UTF-8, split in a character
    const utf8 = new TextEncoder().encode('<a>é書😀</a>')
    const split = [
      utf8.subarray(0, 5),
      utf8.subarray(5, 9),
      utf8.subarray(9),
    ]
    // UTF-16, little end first, with a BOM
    const s = '\ufeff<a>é書😀</a>'
    const utf16 = new Uint8Array(s.length * 2)
    for (let i = 0; i < s.length; i++) {
      utf16[i * 2] = s.charCodeAt(i) & 0xff
      utf16[i * 2 + 1] = s.charCodeAt(i) >> 8
    }
    return [read(split), read([utf16.subarray(0, 7), utf16.subarray(7)])]
  })
  assert.deepEqual(res, ['é書😀', 'é書😀'])
})

test('a web stream pipes to SAXStream', { timeout }, async () => {
  const page = await open()
  const res = await page.evaluate(async () => {
    const { sax } = globalThis as unknown as PageGlobals
    const names: string[] = []
    const ok = new sax.SAXStream(true)
    ok.onopentag = t => names.push(t.name)
    await new Response('<a><b/><c>x</c></a>').body!.pipeTo(ok)

    // With no onerror handler, an error fails the stream.
    let failure = ''
    const bad = new sax.SAXStream(true)
    await new Response('<a></b>')
      .body!.pipeTo(bad)
      .catch((er: Error) => (failure = er.message.split('\n')[0]!))
    return { names, failure }
  })
  assert.deepEqual(res, {
    names: ['a', 'b', 'c'],
    failure: 'Unexpected close tag',
  })
})

test('events() reads a web stream', { timeout }, async () => {
  const page = await open()
  const res = await page.evaluate(async () => {
    const { sax } = globalThis as unknown as PageGlobals
    const seen: string[] = []
    const body = new Response('<a x="1">t<b/></a>').body!
    for await (const list of sax.events(body, {
      strict: true,
      events: ['opentag', 'text', 'closetag'],
    })) {
      for (const e of list) {
        seen.push(
          e.type === 'opentag'
            ? `<${e.data.name}>`
            : `${e.type}:${e.data}`,
        )
      }
    }
    let thrown = ''
    try {
      for await (const _ of sax.events('<a>', { strict: true })) {
      }
    } catch (er) {
      thrown = (er as Error).message.split('\n')[0]!
    }
    return { seen, thrown }
  })
  assert.deepEqual(res, {
    seen: ['<a>', 'text:t', '<b>', 'closetag:b', 'closetag:a'],
    thrown: 'Unclosed root tag',
  })
})

import { createRequire } from 'node:module'
import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// Parse random documents with sax 1.8 and this version. Each event, error
// and position must be the same. For more documents, set FUZZ=1000000. To
// run the documents of a failure again, set SEED to its seed.
const v1 = createRequire(import.meta.url)('sax-v1')
const count = Number(process.env.FUZZ || 20_000)
const firstSeed = Number(process.env.SEED || Date.now() % 1e9)

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

type Rand = () => number
const int = (r: Rand, n: number) => Math.floor(r() * n)
const pick = <T>(r: Rand, list: readonly T[]): T =>
  list[int(r, list.length)]!

const names = [
  'a',
  'b',
  'B',
  'a:b',
  'x:y:z',
  'script',
  'SCRIPT',
  'constructor',
  '__proto__',
  'long-name.1',
  '書',
  '_',
]
const entities =
  '&amp; &lt; &gt; &quot; &#65; &#x41; &#X41; &#0; &#xD800; &#; &AMP; &eacute; &nope; &e1; &e2; &e3; &e4; &; & &x &x< &1; &#065; &#e5; &#E5; &#65x; &a#b; &constructor;'.split(
    ' ',
  )
const junk =
  '< > </ /> <! <!- <!-- -- --> ---> <![CDATA[ ]] ]]> ]]]> <? ?> ?? " \' = / & ; [ ] ! - \n \r \r\n \t   ﻿ 0 é 😀 <!DOCTYPE <!doctype <!ENTITY </script> <script> <a <b/ xmlns'.split(
    ' ',
  )
const words = [
  'x',
  'hello world',
  ' ',
  '\n',
  '  \n ',
  ' \r\n x',
  'x\ry',
  'é書',
  '1 2',
  '-',
  ']',
]

const attribute = (r: Rand): string => {
  const name = pick(r, [
    ...names,
    'xmlns',
    'xmlns:a',
    'xmlns:x',
    'xmlns:xml',
  ])
  const value = () =>
    pick(r, [
      'v',
      '',
      'a b',
      'urn:x',
      '>',
      '<',
      '\n',
      'x\ty\r\nz',
      pick(r, entities),
      'x' + pick(r, entities) + 'y',
    ])
  const space = () => pick(r, ['', '', '', ' ', '\n '])
  return (
    pick(r, [' ', ' ', ' ', '\n', '']) +
    (r() < 0.85
      ? name + space() + '=' + space() + pick(r, ['"', "'"]) + value()
      : r() < 0.5
        ? name + '=' + value()
        : name + space()
    ).replace(/(["'])((?:(?!\1)[^])*)$/, (_, q, v) =>
      r() < 0.97 ? q + v + q : q + v,
    )
  )
}

const node = (r: Rand, depth: number): string => {
  const n = r()
  if (n < 0.45 && depth < 5) {
    const name = pick(r, names)
    let s = '<' + name
    for (let i = int(r, 4); i > 0; i--) s += attribute(r)
    if (r() < 0.2) return s + pick(r, ['/>', ' />', '/ >'])
    s += pick(r, ['>', '>', '>', ' >'])
    for (let i = int(r, 4); i > 0; i--) s += node(r, depth + 1)
    if (r() < 0.95) s += '</' + (r() < 0.95 ? name : pick(r, names))
    return s + pick(r, ['>', '>', '>', ' >', '\n>'])
  }
  if (n < 0.65) return pick(r, words)
  if (n < 0.75) return pick(r, entities)
  if (n < 0.8) return `<!--${pick(r, words)}${pick(r, ['', '-', '--'])}-->`
  if (n < 0.85) return `<![CDATA[${pick(r, words)}${pick(r, ['', ']'])}]]>`
  if (n < 0.9) return `<?${pick(r, ['pi', 'xml', ''])} ${pick(r, words)}?>`
  return pick(r, junk)
}

const doctype = (r: Rand) =>
  pick(r, [
    '<!DOCTYPE a>',
    '<!doctype a "x>y" \'z\'>\n',
    '<!DOCTYPE a [<!ENTITY e "]>"> <!-- c --> <?pi x?> ]>',
    '<!DOCTYPE a [ <!ELEMENT a (b)> <b> ]>',
  ])

const documentOf = (r: Rand) => {
  let s = ''
  if (r() < 0.1) s += '﻿'
  if (r() < 0.3) s += '<?xml version="1.0" encoding="utf-8"?>\n'
  if (r() < 0.3) s += doctype(r)
  for (let i = r() < 0.8 ? 1 : int(r, 4); i > 0; i--) s += node(r, 0)
  // break it
  for (let i = r() < 0.5 ? 0 : int(r, 4); i > 0; i--) {
    const at = int(r, s.length + 1)
    s = s.slice(0, at) + pick(r, ['', ...junk]) + s.slice(at + int(r, 3))
  }
  return s
}

const optionsOf = (r: Rand) => {
  const opt: sax.SAXOptions = {}
  const flags = [
    'trim',
    'normalize',
    'lowercase',
    'xmlns',
    'strictEntities',
    'noscript',
    'unparsedEntities',
  ] as const
  for (const flag of flags) if (r() < 0.25) opt[flag] = true
  if (r() < 0.2) opt.unquotedAttributeValues = r() < 0.5
  if (r() < 0.1) opt.maxTagDepth = 1 + int(r, 3)
  if (r() < 0.2) opt.maxEntityCount = 1 + int(r, 3)
  if (r() < 0.2) opt.maxEntityDepth = 1 + int(r, 2)
  return opt
}

const split = (r: Rand, s: string) => {
  const n = r()
  if (n < 0.3) return [s]
  if (n < 0.5) return [...s].flatMap(c => c.split(''))
  const chunks: string[] = []
  for (let i = 0; i < s.length;) {
    const size = 1 + int(r, 12)
    chunks.push(s.slice(i, i + size))
    i += size
  }
  return chunks
}

// `__proto__` must show as a property, so list the entries.
const plain = (data: any): any =>
  data instanceof Error
    ? data.message
    : data && typeof data === 'object'
      ? Object.entries(data).map(([k, v]) => [k, plain(v)])
      : data

// In strict mode, this version changes line ends to \n, and white space in
// attributes to spaces. Make that the same in an entry of the log.
const plainSpace = (entry: string) =>
  /^\["(attribute|opentagstart|opentag|opennamespace|closenamespace|error","xmlns|error","xml|throw","xmlns|throw","xml)[":]/.test(
    entry,
  )
    ? // not if the \n is the one before the place of an error
      entry.replace(/\\r\\n(?!Line: )|\\[rnt]/g, ' ')
    : entry.replace(/\\r\\n|\\r/g, '\\n')

// If a tag has two events for one attribute. 1.8 does that if the second has
// no value.
const repeatsAttribute = (log: string[]) => {
  const names = new Set<string>()
  return log.some(entry => {
    if (entry.startsWith('["opentagstart"')) names.clear()
    const name = /^\["attribute",\[\["name",("(?:[^"\\]|\\.)*")/.exec(
      entry,
    )?.[1]
    if (name === undefined) return false
    const isRepeat = names.has(name)
    names.add(name)
    return isRepeat
  })
}

const setEntities = (parser: any) => {
  parser.ENTITIES.e1 = 'one'
  parser.ENTITIES.e2 = '&e1;&e1;'
  parser.ENTITIES.e3 = '<b c="&e1;">&e2;</b>'
  parser.ENTITIES.e4 = '&e4;x'
  parser.ENTITIES['#e5'] = 'five'
}

const run = (
  parser: any,
  chunks: string[],
  resume: boolean,
  events: string[],
) => {
  const log: string[] = []
  // After a write that throws, 1.8 gives an old character in the message
  // of an error at the end.
  let stopped = false
  let unqualified = false
  let noValue = false
  // if a script has a </SCRIPT> or </script >
  let otherScript = false
  const add = (type: string, data: any) => {
    if (type === 'attribute') {
      if (!('prefix' in data)) unqualified = true
      if (parser.state === v1.STATE.ATTRIB_NAME_SAW_WHITE) noValue = true
    }
    // For other events, 1.8 has the next tag, or the last one.
    const isTag = /^(opentag|opentagstart|attribute|closetag)$/.test(type)
    if (
      parser instanceof sax.SAXParser &&
      !isTag &&
      // at the end, it can be a tag that is not complete
      !/^(error|throw|end|opennamespace|closenamespace)$/.test(type)
    ) {
      assert.equal(parser.tag, parser.tags.at(-1) ?? null)
    }
    const entry = JSON.stringify([
      type,
      plain(data),
      [parser.position, parser.line, parser.column],
      // 1.8 does not reset it, and it is undefined before the first tag
      type === 'ready' ? 0 : (parser.startTagPosition ?? 0),
      [parser.sawRoot, parser.closedRoot, parser.closed],
      // 1.8 removes a tag before the last text in it
      type === 'text' || parser.tags.map((t: any) => t.name).join('>'),
      !isTag || parser.tag?.name,
    ])
    log.push(stopped ? entry.replace(/Char: .(?=")/u, 'Char: ') : entry)
  }
  for (const type of events) {
    parser['on' + type] = (data: unknown) => {
      add(type, data)
      if (type === 'error' && resume) parser.resume()
    }
  }
  if (parser instanceof v1.SAXParser) {
    // 1.8 keeps each character here, so this can see its state.
    let last = ''
    Object.defineProperty(parser, 'c', {
      get: () => last,
      set: c => {
        last = c
        if (c === '/' && parser.state === v1.STATE.ATTRIB_NAME)
          noValue = true
        if (
          parser.state === v1.STATE.CLOSE_TAG &&
          parser.script &&
          parser.tagName.toLowerCase() === 'script' &&
          (c === '>' ? parser.tagName !== 'script' : /\s/.test(c))
        )
          otherScript = true
      },
    })
  }
  setEntities(parser)
  for (const chunk of [...chunks, null]) {
    try {
      parser.write(chunk)
    } catch (er) {
      add('throw', er)
      stopped = true
      parser.resume()
    }
  }
  return { log, unqualified, noValue, otherScript }
}

test(
  'the same as sax 1.8, for random documents',
  { timeout: 30_000 + count },
  () => {
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      const r = random(seed)
      const xml = documentOf(r)
      const chunks = split(r, xml)
      const opt = optionsOf(r)
      const strict = r() < 0.5
      const resume = r() < 0.8
      const small = r() < 0.2
      // The parser does less if there is no handler.
      const keep = r() < 0.5 ? 1 : r()
      const events = v1.EVENTS.filter(
        (type: string) => type === 'error' || r() < keep,
      )

      const max = v1.MAX_BUFFER_LENGTH
      if (small) v1.MAX_BUFFER_LENGTH = opt.maxBufferLength = 12
      // all the events, to find the known differences
      const {
        log: all,
        unqualified,
        noValue,
        otherScript,
      } = run(v1.parser(strict, { ...opt }), chunks, resume, v1.EVENTS)
      v1.MAX_BUFFER_LENGTH = max

      // Known differences. In 1.8:
      // - a doctype turns off the buffer limit
      // - the name of an unmatched close tag counts for the limit until the
      //   next tag
      if (
        small &&
        (/doctype/i.test(xml) || all.some(e => e.includes('</')))
      )
        continue
      // - with xmlns, an attribute with no value has no namespace fields
      // - a prefix such as "constructor" or "__proto__" is bound to an
      //   inherited value
      if (unqualified && opt.xmlns) continue
      // - an attribute with no value keeps its case, and a / after it does
      //   not close the tag
      if (noValue) continue
      // - only </script> in lowercase, with no white space, ends a script
      if (otherScript) continue
      if (all.some(e => /\["uri",(null|\[)/.test(e))) continue
      const types = [...events, 'throw']
      let expect = all.filter(e =>
        types.some(type => e.startsWith(`["${type}"`)),
      )

      let { log: actual } = run(
        sax.parser(strict, opt),
        chunks,
        resume,
        events,
      )
      if (strict) {
        // In strict mode, this version has more errors. In a program that
        // continues after them, the other events are the same.
        const isRoot2 = (e: string) =>
          /^\["(opentagstart"|error","Unexpected end).*,\[true,true,false\],"",/.test(
            e,
          )
        const isNoName = (e: string) =>
          e.startsWith('["processinginstruction",[["name",""]')
        if (all.some(isRoot2) || repeatsAttribute(all)) continue
        // 1.8 makes the tag text
        if (all.some(e => e.includes('Unmatched closing tag'))) continue
        const isNew = (e: string) =>
          /^\["(error|throw)","(Duplicate attribute|More than one root|Processing instruction without|Invalid processing|XML declaration not|Invalid XML|Empty document)/.test(
            e,
          )
        if (!resume && actual.some(isNew)) continue
        // The length of a token is not the same with other line ends.
        if (small && xml.includes('\r')) continue
        // In a doctype, two characters after <! are not read as XML.
        if (/<!\r\n/.test(xml)) continue
        // In 1.8, only the first half of the line end is in the entity.
        // With no resume(), the chunks between them can be lost.
        if (/&[^;\s]*\r\n/.test(xml)) continue
        if (!resume && /&[^]*\r\n/.test(xml)) continue
        expect = expect.filter(e => !isNoName(e)).map(plainSpace)
        actual = actual.filter(e => !isNew(e)).map(plainSpace)
      }
      if (expect.join('\n') !== actual.join('\n')) {
        const at = expect.findIndex((e, i) => e !== actual[i])
        const i = at === -1 ? expect.length : at
        assert.fail(
          [
            `seed ${seed}, strict: ${strict}, resume: ${resume}`,
            JSON.stringify(opt),
            JSON.stringify(chunks),
            `event ${i}`,
            `1.8: ${expect[i]}`,
            `now: ${actual[i]}`,
          ].join('\n'),
        )
      }
    }
    assert(true)
  },
)

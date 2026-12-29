import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'
import type { SAXError, SAXErrorCause, SAXOptions } from '../src/index.ts'

// The events of a document, for each way to split it in two. They must all
// be the same.
const read = (xml: string, strict = true, opt: SAXOptions = {}) => {
  const logs = new Set<string>()
  for (let i = 0; i <= xml.length; i++) {
    const log: unknown[] = []
    const p = sax.parser(strict, opt)
    p.onerror = er => {
      log.push(['error', er.message.split('\n')[0]])
      p.resume()
    }
    p.onopentag = t => log.push(['open', t.name, { ...t.attributes }])
    p.onclosetag = name => log.push(['close', name])
    p.ontext = s => log.push(['text', s])
    p.oncdata = s => log.push(['cdata', s])
    p.oncomment = s => log.push(['comment', s])
    p.ondoctype = s => log.push(['doctype', s])
    p.onprocessinginstruction = pi => log.push(['pi', pi.name, pi.body])
    p.write(xml.slice(0, i)).write(xml.slice(i)).close()
    logs.add(JSON.stringify(log))
  }
  assert.equal(logs.size, 1, [...logs].join('\n'))
  return JSON.parse([...logs][0]!)
}

test('more than one root tag is an error', () => {
  assert.deepEqual(read('<a/>\n<b><c/></b><!-- x -->'), [
    ['open', 'a', {}],
    ['close', 'a'],
    ['text', '\n'],
    ['error', 'More than one root tag'],
    ['open', 'b', {}],
    ['open', 'c', {}],
    ['close', 'c'],
    ['close', 'b'],
    ['comment', ' x '],
  ])
  assert.throws(
    () => sax.parser(true).write('<a/><b/>').close(),
    /^More than one root tag\nLine: 0\nColumn: 6\nChar: b$/,
  )
  // all that is after the root is text
  assert.deepEqual(read('<a/><b/>', false), [
    ['open', 'A', {}],
    ['close', 'A'],
    ['text', '<b/>'],
  ])
})

test('a duplicate attribute is an error, and the first one wins', () => {
  const expect = [
    ['error', 'Duplicate attribute: b'],
    ['open', 'a', { b: '1' }],
    ['close', 'a'],
  ]
  assert.deepEqual(read('<a b="1" b="2"/>'), expect)
  const noValue = read('<a b="1" b ></a>')
  assert.deepEqual(noValue, [
    ['error', 'Attribute without value'],
    ...expect,
  ])
  assert.deepEqual(
    read('<a b="1" b="2" c="3"/>', true, { xmlns: true })[0],
    expect[0],
  )
  assert.deepEqual(read('<a b="1" B="2"/>')[0], [
    'open',
    'a',
    { b: '1', B: '2' },
  ])
  assert.deepEqual(read('<a b="1" b="2"/>', false)[0], [
    'open',
    'A',
    { B: '1' },
  ])
})

test('a processing instruction with no name is an error', () => {
  const tag = [
    ['open', 'a', {}],
    ['close', 'a'],
  ]
  const error = ['error', 'Processing instruction without a name']
  assert.deepEqual(read('<??><a/>'), [error, ...tag])
  assert.deepEqual(read('<? x?><a/>'), [error, ...tag])
  assert.deepEqual(read('<?x?><a/>'), [['pi', 'x', ''], ...tag])
  assert.deepEqual(read('<??><a/>', false)[0], ['pi', '', ''])
  // with no handler too
  for (const xml of ['<??>', '<? x?>']) {
    assert.throws(
      () => sax.parser(true).write(xml).close(),
      /without a name/,
    )
    sax.parser(false).write(xml).close()
  }
})

test('each line end is \\n, and a space in an attribute', () => {
  const xml =
    '<!DOCTYPE a\r\nb>\r<?p x\r\ny?>\r\n<a b="1\t2\r\n3\r4\n5&#9;&#xA;&#13;6"\r\n' +
    '>t\r\nu\rv\r\r\n\nw&#13;\n<!--c\r\nd--><![CDATA[e\r\nf\r]]></a>\r\n'
  assert.deepEqual(read(xml), [
    ['doctype', ' a\nb'],
    ['text', '\n'],
    ['pi', 'p', 'x\ny'],
    ['text', '\n'],
    ['open', 'a', { b: '1 2 3 4 5\t\n\r6' }],
    ['text', 't\nu\nv\n\n\nw\r\n'],
    ['comment', 'c\nd'],
    ['cdata', 'e\nf\n'],
    ['close', 'a'],
    ['text', '\n'],
  ])
  assert.deepEqual(read('<a b="\t\r\n">\r\n</a>', false), [
    ['open', 'A', { B: '\t\r\n' }],
    ['text', '\r\n'],
    ['close', 'A'],
  ])
})

test('a line end that is split does not give two', () => {
  for (const split of [
    ['<a>x\r', '\ny</a>'],
    ['<a>x\r', '', '\ny</a>'],
  ]) {
    let text = ''
    const p = sax.parser(true)
    p.ontext = s => (text += s)
    for (const chunk of split) {
      p.write(chunk)
      p.flush()
    }
    p.close()
    assert.equal(text, 'x\ny')
  }
  // a chunk that was not read to its end
  const deep = sax.parser(true, { maxTagDepth: 1 })
  assert.throws(() => deep.write('<a><b>\r'), /^Max tag depth/)
  assert.equal(deep.position, 6)
  deep.resume().write('\n')
  assert.equal(deep.line, 1)
  assert.equal(deep.position, 7)

  // a new document does not continue the last one
  const p = sax.parser(true)
  let text = ''
  p.ontext = s => (text += s)
  p.write('<a/>\r').close().write('\n<a/>').close()
  assert.equal(text, '\n')
})

test('the position counts the input, and not the changed line ends', () => {
  const xml = '<a>\r\n<b/>\r\r\n\n  <b\r\n/>x\r\n\r\n<b/></c></a>'
  for (let size = 1; size <= xml.length; size++) {
    const starts: number[] = []
    const errors: (SAXErrorCause | undefined)[] = []
    const p = sax.parser(true)
    p.onopentagstart = () => starts.push(p.startTagPosition)
    p.onerror = er => {
      errors.push(er.cause)
      p.resume()
    }
    for (let i = 0; i < xml.length; i += size)
      p.write(xml.slice(i, i + size))
    assert.equal(p.position, xml.length)
    assert.deepEqual(
      starts.map(i => xml.slice(i - 1, i + 1)),
      ['<a', '<b', '<b', '<b'],
    )
    const position = xml.indexOf('</c>') + 4
    const cause = {
      position,
      line: 6,
      column: 8,
      char: '>',
      closeTag: 'c',
      openTag: 'a',
    }
    assert.deepEqual(errors, [cause, cause])
  }
})

test('an error of a close tag has the names of both tags', () => {
  const p = sax.parser(true)
  const tags: unknown[] = []
  p.onerror = ({ cause }) => {
    tags.push([cause?.closeTag, cause?.openTag])
    p.resume()
  }
  p.write('<a><b><c></a></d>').close()
  assert.deepEqual(tags, [
    ['a', 'c'],
    ['a', 'b'],
    ['d', undefined],
  ])
})

test('an error has its place in cause', () => {
  const p = sax.parser(true)
  p.write('<a>\n </b>')
  const { error } = p
  assert.type<typeof error, SAXError | null>()
  assert.deepEqual(error?.cause, {
    position: 9,
    line: 1,
    column: 5,
    char: '>',
    closeTag: 'b',
    openTag: 'a',
  })
  try {
    p.write('')
    assert.fail('it did not throw')
  } catch (er) {
    assert.equal(er, error)
  }

  const none = sax.parser(true, { position: false })
  none.write('</b>')
  assert.equal(none.error?.message, 'Unmatched closing tag: b')
  assert(!('cause' in none.error!))

  // a limit that throws, if the handler clears the error
  const deep = sax.parser(true, { maxTagDepth: 1 })
  deep.onerror = () => deep.resume()
  try {
    deep.write('<a><b>')
    assert.fail('it did not throw')
  } catch (er) {
    assert.equal((er as SAXError).cause?.position, 6)
  }
})

test('an XML declaration must be valid, and at the start', () => {
  const errors = (xml: string, strict = true) =>
    read(xml, strict)
      .filter(([type]: string[]) => type === 'error')
      .map(([, message]: string[]) => message)
  const misplaced = 'XML declaration not at the start of the document'
  const invalid = 'Invalid XML declaration'

  for (const body of [
    'version="1.0"',
    "version='1.1' ",
    'version = "1.0"  encoding = "utf-8"',
    'version="1.0" encoding="UTF-8" standalone="yes"',
    'version="1.0"\r\nstandalone=\'no\'',
  ]) {
    assert.deepEqual(errors(`<?xml ${body}?><a/>`), [], body)
    assert.deepEqual(errors(`\ufeff<?xml ${body}?><a/>`), [], body)
  }
  for (const body of [
    '',
    'encoding="utf-8"',
    'version="2.0"',
    'version="1.0\'',
    'Version="1.0"',
    'version="1.0"encoding="utf-8"',
    'version="1.0" standalone="yes" encoding="utf-8"',
    'version="1.0" standalone="maybe"',
    'version="1.0" encoding="8"',
    'version="1.0" x="y"',
  ]) {
    assert.deepEqual(errors(`<?xml ${body}?><a/>`), [invalid], body)
    assert.deepEqual(errors(`<?xml ${body}?><a/>`, false), [], body)
  }

  const xml = '<?xml version="1.0"?>'
  for (const doc of [
    `\n${xml}<a/>`,
    `\ufeff ${xml}<a/>`,
    `<a/>${xml}`,
    `<a>${xml}</a>`,
    `${xml}${xml}<a/>`,
    `<!DOCTYPE a [${xml}]><a/>`,
  ]) {
    assert.deepEqual(errors(doc), [misplaced], doc)
    assert.deepEqual(errors(doc, false), [], doc)
  }
  const name = 'Invalid processing instruction name: XML'
  assert.deepEqual(errors('<?XML version="1.0"?><a/>'), [name])
  assert.deepEqual(errors('<?xml-stylesheet x?><?xmlish?><a/>'), [])

  // the event comes after the error, and no handler is needed
  assert.deepEqual(read(`<a/>${xml}`).slice(-2), [
    ['error', misplaced],
    ['pi', 'xml', 'version="1.0"'],
  ])
  for (const doc of [`<a>${xml}</a>`, '<a><?XML?></a>']) {
    assert.throws(
      () => sax.parser(true).write(doc).close(),
      /^(XML declaration not|Invalid processing)/,
    )
    sax.parser(false).write(doc).close()
  }
  // with bytes, the decoder removes the byte order mark
  const bytes = new TextEncoder().encode(`\ufeff${xml}<a/>`)
  sax.parser(true).write(bytes).close()
})

test('a close tag with nothing to close is not text', () => {
  assert.deepEqual(read('<a>x</b>y</a>'), [
    ['open', 'a', {}],
    ['text', 'x'],
    ['error', 'Unexpected close tag'],
    ['error', 'Unmatched closing tag: b'],
    ['text', 'y'],
    ['close', 'a'],
  ])
  assert.deepEqual(read('<a>x</b>y</a>', false), [
    ['open', 'A', {}],
    ['text', 'x</b>y'],
    ['close', 'A'],
  ])
})

test('an empty document is an error', async () => {
  const error = ['error', 'Empty document']
  assert.deepEqual(read(''), [error])
  assert.deepEqual(read(' \n'), [error])
  assert.deepEqual(read('\ufeff'), [error])
  // https://github.com/isaacs/sax-js/issues/124
  assert.deepEqual(read('<!--x-->'), [['comment', 'x']])
  assert.deepEqual(read('', false), [])
  // these have an error for another reason
  assert.deepEqual(read('<a'), [['error', 'Unexpected end']])
  assert.deepEqual(read('<!--'), [['error', 'Unexpected end']])

  assert.throws(() => sax.parser(true).close(), /^Empty document/)
  await assert.rejects(
    new sax.SAXStream(true).getWriter().close(),
    /^Empty document/,
  )
  await assert.rejects(async () => {
    for await (const _ of sax.events('', { strict: true })) continue
  }, /^Empty document/)

  // Closing it again is not a second document, but writing is.
  const p = sax.parser(true)
  p.write('<a/>').close().close()
  assert.throws(() => p.write('').close(), /^Empty document/)
  p.close()
  p.write('<a/>').close()
})

test('parser.tag is the tag that an event is in', () => {
  const xml =
    '<!--1--><a>t<b>u<c/>v<!--2--><d x="1">w</d><![CDATA[y]]></b>z<?p?></a><!--3-->'
  const log: string[] = []
  const p = sax.parser(true)
  const add = (what: string) => {
    log.push(`${what} ${p.tag?.name} ${p.tags.map(t => t.name).join('>')}`)
  }
  p.onopentagstart = t => add('start ' + t.name)
  p.onattribute = a => add('attribute ' + a.name)
  p.onopentag = t => add('open ' + t.name)
  p.onclosetag = name => add('close ' + name)
  p.ontext = p.oncdata = p.oncomment = s => add(s)
  p.onprocessinginstruction = pi => add(pi.name)
  p.write(xml)
  assert.equal(p.tag, null)
  p.close()
  assert.deepEqual(log, [
    '1 undefined ',
    'start a a ',
    'open a a a',
    't a a',
    'start b b a',
    'open b b a>b',
    'u b a>b',
    'start c c a>b',
    'open c c a>b>c',
    'close c c a>b',
    'v b a>b',
    '2 b a>b',
    'start d d a>b',
    'attribute x d a>b',
    'open d d a>b>d',
    'w d a>b>d',
    'close d d a>b',
    'y b a>b',
    'close b b a',
    'z a a',
    'p a a',
    'close a a ',
    '3 undefined ',
  ])
})

test('an attribute with no value, at the end of a tag', () => {
  for (const end of ['/>', ' />']) {
    const value = end === '/>' ? 'clear' : ''
    assert.deepEqual(read(`<a><br clear${end}x</a>`, false), [
      ['open', 'A', {}],
      ['open', 'BR', { CLEAR: value }],
      ['close', 'BR'],
      ['text', 'x'],
      ['close', 'A'],
    ])
    assert.deepEqual(read(`<br clear${end}`), [
      ['error', 'Attribute without value'],
      ['open', 'br', { clear: value }],
      ['close', 'br'],
    ])
  }
  // the first one wins, with or without a value
  const opt = { lowercase: true }
  assert.deepEqual(read('<a B="1" b c>', false, opt)[0][2], {
    b: '1',
    c: 'c',
  })
  assert.deepEqual(
    Object.keys(read('<a B c >', false, { xmlns: true, ...opt })[0][2]),
    ['b', 'c'],
  )
})

test('a literal < in an attribute value is an error', () => {
  assert.deepEqual(read('<a b="x<y<z"/>'), [
    ['error', 'Unencoded < in attribute value'],
    ['error', 'Unencoded < in attribute value'],
    ['open', 'a', { b: 'x<y<z' }],
    ['close', 'a'],
  ])
  // the character reference is fine, and loose mode does not mind
  assert.deepEqual(read('<a b="&lt;"/>'), [
    ['open', 'a', { b: '<' }],
    ['close', 'a'],
  ])
  assert.deepEqual(read('<a b="<"/>', false), [
    ['open', 'A', { B: '<' }],
    ['close', 'A'],
  ])
  assert.throws(
    () => sax.parser(true).write('<a b="<"/>').close(),
    /^Unencoded < in attribute value\nLine: 0\nColumn: 7\nChar: <$/,
  )
})

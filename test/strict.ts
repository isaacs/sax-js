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
    /^More than one root tag\nLine: 0\nColumn: 6\nChar: b$/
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
    expect[0]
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
      /without a name/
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
      ['<a', '<b', '<b', '<b']
    )
    const position = xml.indexOf('</c>') + 4
    const cause = { position, line: 6, column: 8, char: '>' }
    assert.deepEqual(errors, [cause, cause])
  }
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

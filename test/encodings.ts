import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'

// Read the bytes in two parts, for each way to split them, and then one
// byte at a time. The results must all be the same.
const read = (bytes: Uint8Array, strict = true) => {
  const results = new Set<string>()
  for (let i = 0; i <= bytes.length + 1; i++) {
    const p = sax.parser(strict)
    const errors: string[] = []
    let text = ''
    let encoding: string | null = null
    p.onerror = er => {
      errors.push(er.message.split('\n')[0]!)
      p.resume()
    }
    p.ontext = s => (text += s)
    p.onopentag = () => (encoding = p.encoding)
    if (i > bytes.length) {
      for (const byte of bytes) p.write(Uint8Array.of(byte))
    } else {
      p.write(bytes.subarray(0, i)).write(bytes.subarray(i))
    }
    p.close()
    results.add(JSON.stringify({ text: text.trim(), encoding, errors }))
  }
  assert.equal(results.size, 1, [...results].join('\n'))
  return JSON.parse([...results][0]!)
}

const latin1 = (s: string) => Uint8Array.from(s, c => c.codePointAt(0)!)

test('bytes have the encoding of the XML declaration', () => {
  for (const strict of [true, false]) {
    assert.deepEqual(
      read(
        latin1(
          `<?xml version="1.0" encoding="ISO-8859-1"?><a>J\xe9r\xf4me</a>`,
        ),
        strict,
      ),
      { text: 'Jérôme', encoding: 'iso-8859-1', errors: [] },
    )
  }
  assert.deepEqual(
    read(
      latin1(
        `<?xml version='1.0' encoding='Shift_JIS'?><a>\x93\xfa\x96\x7b</a>`,
      ),
    ),
    { text: '日本', encoding: 'shift_jis', errors: [] },
  )
})

test('bytes are UTF-8 if the declaration has no other encoding', () => {
  const encoder = new TextEncoder()
  for (const start of [
    '',
    '<?xml version="1.0"?>',
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?xml version="1.0" encoding="utf8"?>',
    '<!-- encoding="ISO-8859-1" -->',
  ]) {
    assert.deepEqual(read(encoder.encode(start + '<a>é</a>')), {
      text: 'é',
      encoding: 'utf8',
      errors: [],
    })
  }
})

test('a stylesheet encoding does not select the document decoder', () => {
  const xml =
    '<?xml-stylesheet href="style.css" encoding="ISO-8859-1"?>' +
    '<a>café 日本</a>'
  for (const strict of [true, false]) {
    assert.deepEqual(read(new TextEncoder().encode(xml), strict), {
      text: 'café 日本',
      encoding: 'utf8',
      errors: [],
    })
  }
})

test('an encoding that can not be right is an error in strict mode', () => {
  const encoder = new TextEncoder()
  for (const name of ['UTF-16', 'nope']) {
    const xml = `<?xml version="1.0" encoding="${name}"?><a>é</a>`
    const result = { text: 'é', encoding: 'utf8' }
    assert.deepEqual(read(encoder.encode(xml)), {
      ...result,
      errors: [
        `XML declaration encoding ${name} does not match detected stream encoding UTF8`,
      ],
    })
    assert.deepEqual(read(encoder.encode(xml), false), {
      ...result,
      errors: [],
    })
  }
})

test('a byte order mark is stronger than the declaration', () => {
  const xml = '\ufeff<?xml version="1.0" encoding="ISO-8859-1"?><a>é</a>'
  const { text, errors } = read(new TextEncoder().encode(xml))
  assert.equal(text, 'é')
  assert.equal(errors.length, 1)
})

test('a declaration with no end does not wait for all bytes', () => {
  const p = sax.parser()
  p.write(latin1('<?xml ' + 'x'.repeat(2000)))
  assert.equal(p.encoding, 'utf8')
})

test('a document after another can have another encoding', () => {
  const p = sax.parser(true)
  const texts: string[] = []
  p.ontext = s => texts.push(s)
  p.write(latin1('<?xml version="1.0" encoding="latin1"?><a>\xe9</a>'))
  p.close()
  p.write(new TextEncoder().encode('<a>é</a>')).close()
  assert.deepEqual(texts, ['é', 'é'])
})

test('a string is not decoded', () => {
  const p = sax.parser(true)
  let text = ''
  p.ontext = s => (text += s)
  p.write('<?xml version="1.0" encoding="ISO-8859-1"?><a>日本</a>').close()
  assert.equal(text, '日本')
})

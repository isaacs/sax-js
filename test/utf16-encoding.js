import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

test('parses utf-16 xml streams when the declaration says UTF-16', async () => {
  var stream = new sax.SAXStream(true)
  var result = {
    processinginstruction: null,
    opentagstart: null,
    opentag: null,
    text: '',
    closetag: null,
    error: null,
    errorCount: 0,
  }
  var xml =
    '<?xml version="1.0" encoding="UTF-16"?>\n<person>Hi Jérôme</person>'
  var utf16 = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from(xml, 'utf16le'),
  ])

  stream.onprocessinginstruction = node => {
    result.processinginstruction = node
  }

  stream.onopentagstart = node => {
    result.opentagstart = node
  }

  stream.onopentag = node => {
    result.opentag = node
  }

  stream.ontext = text => {
    result.text += text
  }

  stream.onclosetag = name => {
    result.closetag = name
  }

  stream.onerror = err => {
    if (!result.error) {
      result.error = err.message
    }
    result.errorCount += 1
  }

  var writer = stream.getWriter()
  writer.write(utf16.slice(0, 7))
  writer.write(utf16.slice(7, 34))
  writer.write(utf16.slice(34))
  await writer.close()
  assert.deepEqual(result, {
    processinginstruction: {
      name: 'xml',
      body: 'version="1.0" encoding="UTF-16"',
    },
    opentagstart: {
      name: 'person',
      attributes: {},
      isSelfClosing: false,
    },
    opentag: { name: 'person', attributes: {}, isSelfClosing: false },
    text: '\nHi Jérôme',
    closetag: 'person',
    error: null,
    errorCount: 0,
  })
})

test('fails in strict mode when declared encoding conflicts with detected utf-16', async () => {
  var stream = new sax.SAXStream(true)
  var error = null
  var xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<person>Hi Jérôme</person>'
  var utf16 = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from(xml, 'utf16le'),
  ])

  stream.onerror = err => {
    if (!error) {
      error = err.message
    }
  }

  var writer = stream.getWriter()
  writer.write(utf16.slice(0, 9))
  writer.write(utf16.slice(9))
  await writer.close()
  assert.equal(
    error,
    'XML declaration encoding UTF-8 does not match detected stream encoding UTF-16LE\nLine: 0\nColumn: 38\nChar: >',
  )
})

test('does not fail in non-strict mode when declared encoding conflicts with detected utf-16', async () => {
  var stream = new sax.SAXStream(false)
  var result = {
    text: '',
    error: null,
  }
  var xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<person>Hi Jérôme</person>'
  var utf16 = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from(xml, 'utf16le'),
  ])

  stream.ontext = text => {
    result.text += text
  }

  stream.onerror = err => {
    if (!result.error) {
      result.error = err.message
    }
  }

  var writer = stream.getWriter()
  writer.write(utf16.slice(0, 9))
  writer.write(utf16.slice(9))
  await writer.close()
  assert.deepEqual(result, {
    text: '\nHi Jérôme',
    error: null,
  })
})

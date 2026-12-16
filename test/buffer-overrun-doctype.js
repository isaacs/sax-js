const { assert, test } = require('ubqtest')
var sax = require('../lib/sax')

test('the buffer limit works after a doctype', () => {
  var chunk = 'x'.repeat(sax.MAX_BUFFER_LENGTH)
  var parser = sax.parser(true)
  var errors = []
  parser.onerror = er => {
    errors.push(er.message.split('\n')[0])
    parser.resume()
  }
  var lengths = []
  parser.ontext = text => {
    lengths.push(text.length)
  }
  parser.write('<!DOCTYPE r><r>')
  // the first check is after this many characters
  parser.write(chunk).write('x').write('y</r>')
  assert.deepEqual(lengths, [chunk.length + 1, 1])
  parser.close()

  parser.write('<!DOCTYPE r><r>' + chunk)
  parser.write('<!--').write(chunk).write('x')
  assert.deepEqual(errors, ['Max buffer length exceeded: comment'])
})

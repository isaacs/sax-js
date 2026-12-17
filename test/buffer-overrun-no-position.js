import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// The buffer limit must work the same with and without position tracking.
var chunk = 'x'.repeat(sax.MAX_BUFFER_LENGTH)

for (const position of [true, false]) {
  const mode = 'position: ' + position + ', '

  test(mode + 'a token past the limit is an error', () => {
    var parser = sax.parser(true, { position })
    var errors = []
    parser.onerror = er => {
      errors.push(er.message.split('\n')[0])
    }
    parser.write('<?x ')
    parser.write(chunk)
    assert.deepEqual(errors, [])
    parser.write('x')
    assert.deepEqual(errors, ['Max buffer length exceeded: procInstBody'])
    assert.throws(() => parser.write('x'), /^Max buffer length exceeded/)
  })

  test(mode + 'long text is emitted in parts', () => {
    var parser = sax.parser(true, { position })
    var lengths = []
    parser.ontext = text => {
      lengths.push(text.length)
    }
    parser.write('<r>')
    parser.write(chunk + 'x')
    parser.write('yz')
    parser.write('</r>').close()
    assert.deepEqual(lengths, [chunk.length + 1, 2])
  })
}

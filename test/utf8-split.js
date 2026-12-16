import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

var b = Buffer.from('误')

test('characters split between writes', async () => {
  var saxStream = new sax.SAXStream()
  var writer = saxStream.getWriter()
  var count = 0
  saxStream.ontext = text => {
    count++
    assert.equal(text, b.toString())
  }

  writer.write(Buffer.from('<test><a>'))
  writer.write(b.slice(0, 1))
  writer.write(b.slice(1))
  writer.write(Buffer.from('</a><b>'))
  writer.write(b.slice(0, 2))
  writer.write(b.slice(2))
  writer.write(Buffer.from('</b><c>'))
  writer.write(b)
  writer.write(Buffer.from('</c>'))
  writer.write(Buffer.concat([Buffer.from('<d>'), b.slice(0, 1)]))
  writer.write(Buffer.concat([b.slice(1), Buffer.from('</d></test>')]))
  await writer.close()
  assert.equal(count, 4)
})

test('incomplete characters', async () => {
  var saxStream2 = new sax.SAXStream()
  var writer = saxStream2.getWriter()
  var count = 0

  saxStream2.ontext = text => {
    count++
    assert.equal(text, '�')
  }

  writer.write(Buffer.from('<root>'))
  writer.write(Buffer.from('<e>'))
  writer.write(Buffer.from([0xc0]))
  writer.write(Buffer.from('</e>'))
  writer.write(Buffer.concat([Buffer.from('<f>'), b.slice(0, 1)]))
  writer.write(Buffer.from('</root>'))
  await writer.close()
  assert.equal(count, 2)
})

import { assert, test } from 'ubqtest'
import sax, * as all from '../src/index.ts'
import type {
  Attribute,
  Namespace,
  ProcessingInstruction,
  SAXError,
  QualifiedAttribute,
  QualifiedTag,
  Tag,
} from '../src/index.ts'

test('handlers have the types of a plain parser', () => {
  const parser = sax.parser(true)
  let calls = 0
  parser.onopentag = function (tag) {
    calls++
    assert.type<typeof tag, Tag>()
    assert.type<typeof this, all.SAXParser<false>>()
    assert.equal(this, parser)
  }
  parser.onattribute = attribute => {
    assert.type<typeof attribute, Attribute>()
  }
  parser.ontext = text => {
    assert.type<typeof text, string>()
  }
  parser.onprocessinginstruction = pi => {
    assert.type<typeof pi, ProcessingInstruction>()
  }
  parser.onerror = er => {
    assert.type<typeof er, SAXError>()
  }
  parser.write('<a b="c">d</a>').close()
  assert.equal(calls, 1)
})

test('xmlns changes the types of tags and attributes', () => {
  const parser = sax.parser(true, { xmlns: true, trim: true })
  let calls = 0
  parser.onopentag = tag => {
    calls++
    assert.type<typeof tag, QualifiedTag>()
    assert.equal(tag.attributes['x:b']?.uri, 'urn:x')
  }
  parser.onattribute = attribute => {
    assert.type<typeof attribute, QualifiedAttribute>()
  }
  parser.onopennamespace = ns => {
    assert.type<typeof ns, Namespace>()
  }
  parser.write('<a xmlns:x="urn:x" x:b="c"/>').close()
  assert.equal(calls, 1)
})

test('the type is a union if xmlns is not known', () => {
  const xmlns: boolean = Math.random() < 2
  const parser = new all.SAXParser(true, { xmlns })
  parser.onopentag = tag => {
    assert.type<typeof tag, Tag | QualifiedTag>()
  }
  parser.write('<a/>').close()
})

test('the stream has the same types', () => {
  const stream = new all.SAXStream(true, { xmlns: true })
  stream.onopentag = tag => {
    assert.type<typeof tag, QualifiedTag>()
  }
  assert(stream.onopentag === stream.parser.onopentag)
})

test('events() has only the types that it was asked for', async () => {
  let calls = 0
  const list = all.events('<a>b</a>', { events: ['opentag', 'text'] })
  for await (const events of list) {
    for (const event of events) {
      calls++
      if (event.type === 'text') assert.type<typeof event.data, string>()
      else assert.type<typeof event.data, Tag>()
    }
  }
  assert.equal(calls, 2)
})

test('the default export has each named export', () => {
  const { default: _, ...named } = all
  assert.deepEqual({ ...sax }, { ...named })
})

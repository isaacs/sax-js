/**
 * @fileoverview
 *   See: https://en.wikipedia.org/wiki/Billion_laughs_attack
 */

import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

var ENTITIES = {
  lol: 'lolz',
  lol1: '&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;',
  lol2: '&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;',
  lol3: '&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;',
  lol4: '&lol3;&lol3;&lol3;&lol3;&lol3;&lol3;&lol3;&lol3;&lol3;&lol3;',
  lol5: '&lol4;&lol4;&lol4;&lol4;&lol4;&lol4;&lol4;&lol4;&lol4;&lol4;',
  lol6: '&lol5;&lol5;&lol5;&lol5;&lol5;&lol5;&lol5;&lol5;&lol5;&lol5;',
  lol7: '&lol6;&lol6;&lol6;&lol6;&lol6;&lol6;&lol6;&lol6;&lol6;&lol6;',
  lol8: '&lol7;&lol7;&lol7;&lol7;&lol7;&lol7;&lol7;&lol7;&lol7;&lol7;',
  lol9: '&lol8;&lol8;&lol8;&lol8;&lol8;&lol8;&lol8;&lol8;&lol8;&lol8;',
}

var BODY =
  '<?xml version="1.0"?><!DOCTYPE lolz [<!ELEMENT lolz (#PCDATA)>]><lolz>&lol9;</lolz>'

for (let strictMode of [true, false]) {
  const mode = strictMode ? 'strict: ' : 'loose: '

  test(
    mode +
      'should not throw on billion laughs with unparsed entities disabled',
    () => {
      var parser = sax.parser(strictMode)
      parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }

      var text = ''
      parser.ontext = t => {
        text += t
      }
      parser.write(BODY).close()
      assert.equal(text, ENTITIES.lol9)
    },
  )

  test(
    mode + 'should count number of entities including nested entities',
    () => {
      var parser = sax.parser(strictMode, {
        unparsedEntities: true,
      })
      parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }

      parser.write(
        '<?xml version="1.0"?><!DOCTYPE lolz [<!ELEMENT lolz (#PCDATA)>]><lolz>&lol2;</lolz>',
      )

      assert.equal(parser.entityCount, 111)
      parser.close()
    },
  )

  test(mode + 'should count depth of entities correctly', () => {
    var parser = sax.parser(strictMode, {
      unparsedEntities: true,
      maxEntityDepth: 3,
    })

    var text = ''
    parser.ontext = t => {
      text += t
    }
    parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }
    parser
      .write(
        '<?xml version="1.0"?><!DOCTYPE lolz [<!ELEMENT lolz (#PCDATA)>]><lolz>&lol2;</lolz>',
      )
      .close()
    assert.equal(text, ENTITIES.lol.repeat(100))

    assert.throws(
      () => {
        parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }
        parser.write(
          '<?xml version="1.0"?><!DOCTYPE lolz [<!ELEMENT lolz (#PCDATA)>]><lolz>&lol3;</lolz>',
        )
      },
      {
        message:
          'Parsed entity depth exceeds max entity depth\nLine: 0\nColumn: 93\nChar: ;',
      },
    )
  })

  test(
    mode + 'should throw on billion laughs with only entity count check',
    () => {
      var parser = sax.parser(strictMode, {
        unparsedEntities: true,
        maxEntityDepth: Number.MAX_SAFE_INTEGER,
      })
      parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }

      assert.throws(
        () => {
          parser.write(BODY)
        },
        {
          message:
            'Parsed entity count exceeds max entity count\nLine: 0\nColumn: 4509\nChar: ;',
        },
      )
    },
  )

  test(
    mode + 'should throw on billion laughs with only entity depth check',
    () => {
      var parser = sax.parser(strictMode, {
        unparsedEntities: true,
        maxEntityCount: Number.MAX_SAFE_INTEGER,
      })
      parser.ENTITIES = { ...parser.ENTITIES, ...ENTITIES }

      assert.throws(
        () => {
          parser.write(BODY)
        },
        {
          message:
            'Parsed entity depth exceeds max entity depth\nLine: 0\nColumn: 100\nChar: ;',
        },
      )
    },
  )
}

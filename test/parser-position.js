import * as sax from '../src/index.ts'
import { assert, test } from 'ubqtest'

function testPosition(chunks, expectedEvents) {
  var parser = sax.parser()
  expectedEvents.forEach(function (expectation) {
    parser['on' + expectation[0]] = function () {
      for (var prop in expectation[1]) {
        assert.equal(parser[prop], expectation[1][prop])
      }
    }
  })
  chunks.forEach(function (chunk) {
    parser.write(chunk)
  })
}

test('parser position, one write', () => {
  testPosition(
    ['<div>abcdefgh</div>'],
    [
      ['opentagstart', { position: 5, startTagPosition: 1 }],
      ['opentag', { position: 5, startTagPosition: 1 }],
      ['text', { position: 19, startTagPosition: 14 }],
      ['closetag', { position: 19, startTagPosition: 14 }],
    ],
  )
})

test('parser position, split write', () => {
  testPosition(
    ['<div>abcde', 'fgh</div>'],
    [
      ['opentagstart', { position: 5, startTagPosition: 1 }],
      ['opentag', { position: 5, startTagPosition: 1 }],
      ['text', { position: 19, startTagPosition: 14 }],
      ['closetag', { position: 19, startTagPosition: 14 }],
    ],
  )
})

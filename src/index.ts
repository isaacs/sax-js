import { ENTITIES, XML_ENTITIES } from './entities.ts'
import { EVENTS } from './event-names.ts'
import { events } from './events.ts'
import { MAX_BUFFER_LENGTH, SAXParser } from './parser.ts'
import { SAXStream } from './stream.ts'
import type { SAXOptions, XmlnsOf } from './types.ts'
export type { Chunk } from './events.ts'

/** Make a parser. The same as `new SAXParser(strict, opt)`. */
export const parser = <const O extends SAXOptions = {}>(
  strict?: boolean,
  opt?: O,
): SAXParser<XmlnsOf<O>> =>
  new SAXParser<XmlnsOf<O>>(
    strict,
    opt as SAXOptions & { xmlns?: XmlnsOf<O> },
  )

export {
  ENTITIES,
  EVENTS,
  events,
  MAX_BUFFER_LENGTH,
  SAXParser,
  SAXStream,
  XML_ENTITIES,
}
export type * from './types.ts'
export type {
  EventsOptions,
  IterableEventName,
  SAXEvent,
} from './events.ts'

// for `import sax from 'sax'`
export default {
  ENTITIES,
  EVENTS,
  events,
  MAX_BUFFER_LENGTH,
  parser,
  SAXParser,
  SAXStream,
  XML_ENTITIES,
}

import type { SAXEventName } from './types.ts'

/** The names of all events. The handler of `text` is `ontext`. */
export const EVENTS: readonly SAXEventName[] = [
  'text',
  'processinginstruction',
  'sgmldeclaration',
  'doctype',
  'comment',
  'opentagstart',
  'attribute',
  'opentag',
  'closetag',
  'opencdata',
  'cdata',
  'closecdata',
  'error',
  'end',
  'ready',
  'script',
  'opennamespace',
  'closenamespace',
]

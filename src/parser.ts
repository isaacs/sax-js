import { ENTITIES, XML_ENTITIES } from './entities.ts'
import type {
  Attribute,
  AttributeFor,
  QualifiedAttribute,
  QualifiedTag,
  SAXError,
  SAXErrorCause,
  SAXHandlers,
  SAXLocation,
  SAXOptions,
  TagFor,
} from './types.ts'

// How much of the input to keep, to count its lines only if needed.
const MAX_LATE_CHUNKS = 64
const MAX_LATE_SIZE = 1024 * 1024

/** The default for the `maxBufferLength` option. */
export const MAX_BUFFER_LENGTH = 64 * 1024

// How many bytes to wait for the end of an XML declaration.
const MAX_DECLARATION = 1024

const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace'
const XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/'

// What the next character belongs to.
const BEGIN = 0 // byte order mark or white space
const BEGIN_WHITESPACE = 1 // white space
const TEXT = 2
const TEXT_ENTITY = 3 // &amp
const OPEN_WAKA = 4 // <
const SGML_DECL = 5 // <!BLARG
const SGML_DECL_QUOTED = 6 // <!BLARG foo "bar
const DOCTYPE = 7 // <!DOCTYPE
const DOCTYPE_QUOTED = 8 // <!DOCTYPE "//blah
const DOCTYPE_DTD = 9 // <!DOCTYPE "//blah" [ ...
const DOCTYPE_DTD_QUOTED = 10 // <!DOCTYPE "//blah" [ "foo
const COMMENT = 11 // <!--
const COMMENT_ENDING = 12 // <!-- blah -
const COMMENT_ENDED = 13 // <!-- blah --
const CDATA = 14 // <![CDATA[ something
const CDATA_ENDING = 15 // ]
const CDATA_ENDING_2 = 16 // ]]
const PROC_INST = 17 // <?hi
const PROC_INST_BODY = 18 // <?hi there
const PROC_INST_ENDING = 19 // <?hi "there" ?
const OPEN_TAG = 20 // <strong
const OPEN_TAG_SLASH = 21 // <strong /
const ATTRIB = 22 // <a
const ATTRIB_NAME = 23 // <a foo
const ATTRIB_NAME_SAW_WHITE = 24 // <a foo _
const ATTRIB_VALUE = 25 // <a foo=
const ATTRIB_VALUE_QUOTED = 26 // <a foo="bar
const ATTRIB_VALUE_CLOSED = 27 // <a foo="bar"
const ATTRIB_VALUE_UNQUOTED = 28 // <a foo=bar
const ATTRIB_VALUE_ENTITY_Q = 29 // <foo bar="&quot
const ATTRIB_VALUE_ENTITY_U = 30 // <foo bar=a&quot
const CLOSE_TAG = 31 // </a
const CLOSE_TAG_SAW_WHITE = 32 // </a   >
const SCRIPT = 33 // <script> ...
const SCRIPT_ENDING = 34 // <script> ... <

const BANG = 33 // !
const DQUOTE = 34 // "
const HASH = 35 // #
const AMP = 38 // &
const SQUOTE = 39 // '
const LF = 10
const CR = 13
const DASH = 45 // -
const SLASH = 47 // /
const SEMI = 59 // ;
const LT = 60 // <
const EQ = 61 // =
const GT = 62 // >
const QUESTION = 63 // ?
const LBRACKET = 91 // [
const RBRACKET = 93 // ]
const BOM = 0xfeff

const NAME_START = 1
const NAME_BODY = 2
const SPACE = 4
const ascii = new Uint8Array(128)
for (let c = 65; c <= 90; c++) {
  ascii[c] = ascii[c + 32] = NAME_START | NAME_BODY
}
ascii[58] = ascii[95] = NAME_START | NAME_BODY // : _
for (let c = 48; c <= 57; c++) ascii[c] = NAME_BODY
ascii[45] = ascii[46] = NAME_BODY // - .
ascii[9] = ascii[10] = ascii[13] = ascii[32] = SPACE

// http://www.w3.org/TR/REC-xml/#NT-NameStartChar
// This reads one UTF-16 code at a time, so names can not have characters
// past U+FFFF.
const isWideStart = (c: number) =>
  (c >= 0x3001 && c <= 0xd7ff) ||
  (c >= 0xc0 && c <= 0x2ff && c !== 0xd7 && c !== 0xf7) ||
  (c >= 0x370 && c <= 0x1fff && c !== 0x37e) ||
  c === 0x200c ||
  c === 0x200d ||
  (c >= 0x2070 && c <= 0x218f) ||
  (c >= 0x2c00 && c <= 0x2fef) ||
  (c >= 0xf900 && c <= 0xfdcf) ||
  (c >= 0xfdf0 && c <= 0xfffd)
const isWideBody = (c: number) =>
  isWideStart(c) ||
  c === 0xb7 ||
  (c >= 0x300 && c <= 0x36f) ||
  c === 0x203f ||
  c === 0x2040
const isStart = (c: number) =>
  c < 128 ? (ascii[c]! & NAME_START) !== 0 : isWideStart(c)
const isBody = (c: number) =>
  c < 128 ? (ascii[c]! & NAME_BODY) !== 0 : isWideBody(c)
const isSpace = (c: number) => c < 128 && (ascii[c]! & SPACE) !== 0

// http://www.w3.org/TR/REC-xml/#NT-XMLDecl
const xmlDeclaration =
  /^version\s*=\s*(['"])1\.[0-9]+\1(\s+encoding\s*=\s*(['"])[A-Za-z][A-Za-z0-9._-]*\3)?(\s+standalone\s*=\s*(['"])(yes|no)\5)?\s*$/

const saxError = (message: string, cause?: SAXErrorCause): SAXError =>
  new Error(message, cause && { cause }) as SAXError

/** The index of `s` at or after `i`, or the length if it is not there. */
const find = (buf: string, s: string, i: number) => {
  const n = buf.indexOf(s, i)
  return n === -1 ? buf.length : n
}

// Documents use the same few names many times. An object finds a key much
// faster if it is the same string each time, and not a new slice of the
// input. These are copies, because a slice keeps its whole chunk in memory.
// A new name replaces an old one that has the same slot.
const NAME_SLOTS = 1024
const MAX_CACHED_NAME = 64
const names: string[] = new Array(NAME_SLOTS).fill('')

/** The engine's own copy of a string that is a key. */
const keyOf = (s: string) => {
  // oxlint-disable-next-line eslint/guard-for-in
  for (const key in { [s]: 0 }) return key
  return s
}

const slotOf = (hash: number) => (hash ^ (hash >>> 10)) & (NAME_SLOTS - 1)

const cacheName = (slot: number, name: string) => {
  probes[slot] = name + '="'
  return (names[slot] = keyOf(name))
}

// Elements often have the same attributes in the same order. So for each
// name, keep the slot of the attribute that came after it the last time.
// Then one search for `name="` can read it. The second half of `nextSlots`
// is for the first attribute, by the hash of the tag name.
const probes: string[] = new Array(NAME_SLOTS).fill('="')
const nextSlots = new Uint16Array(NAME_SLOTS * 2)

/** Change the case of a name, and remember the last results. */
const caseChanger = (change: (name: string) => string) => {
  const known = new Map<string, string>()
  return (name: string) => {
    let s = known.get(name)
    if (s === undefined) {
      s = change(name)
      if (name.length > MAX_CACHED_NAME) return s
      if (known.size === NAME_SLOTS) known.clear()
      known.set(keyOf(name), (s = keyOf(s)))
    }
    return s
  }
}
const toLower = caseChanger(name => name.toLowerCase())
const toUpper = caseChanger(name => name.toUpperCase())

// http://www.w3.org/TR/REC-xml/#NT-Char
const isXmlChar = (n: number) =>
  n === 0x9 ||
  n === 0xa ||
  n === 0xd ||
  (n >= 0x20 && n <= 0xd7ff) ||
  (n >= 0xe000 && n <= 0xfffd) ||
  (n >= 0x10000 && n <= 0x10ffff)

const xmlEntityValues = new Set(Object.values(XML_ENTITIES))

// Inherited properties, such as "constructor", are not names in the input.
// Reading them does not give a string.
const lookup = (map: Record<string, unknown>, key: string) => {
  const value = map[key]
  return typeof value === 'string' ? value : ''
}

// To look up a slice of the input, the engine must first hash it and find
// the string that is equal to it. A constant is faster.
const constantName = (name: string) => {
  switch (name) {
    case 'amp':
      return 'amp'
    case 'lt':
      return 'lt'
    case 'gt':
      return 'gt'
    case 'quot':
      return 'quot'
    case 'apos':
      return 'apos'
    default:
      return name
  }
}

/** Set a property that has the name `__proto__` the same as others. */
const setOwn = <T>(map: Record<string, T>, key: string, value: T) => {
  // the length is a faster check
  if (key.length === 9 && key === '__proto__') {
    Object.defineProperty(map, key, {
      value,
      enumerable: true,
      configurable: true,
      writable: true,
    })
  } else {
    map[key] = value
  }
}

const prefixOf = (name: string, isAttribute: boolean) => {
  if (isAttribute && name === 'xmlns') return 'xmlns'
  const i = name.indexOf(':')
  return i === -1 ? '' : name.slice(0, i)
}
const localOf = (name: string, isAttribute: boolean) => {
  if (isAttribute && name === 'xmlns') return ''
  const i = name.indexOf(':')
  if (i === -1) return name
  const end = name.indexOf(':', i + 1)
  return end === -1 ? name.slice(i + 1) : name.slice(i + 1, end)
}

const declaredEncoding = (declaration: string) =>
  /(?:^|\s)encoding\s*=\s*(['"])([^'"]+)\1/i.exec(declaration)?.[2]

/** The encoding that an XML declaration in ASCII characters names. */
const readEncoding = (b: Uint8Array, isEnd: boolean) => {
  const start = String.fromCharCode(...b.subarray(0, 5))
  if (!'<?xml'.startsWith(start)) return 'utf8'
  const end = b.indexOf(GT)
  if (end === -1 || end > MAX_DECLARATION) {
    return isEnd || b.length > MAX_DECLARATION ? 'utf8' : null
  }
  const declared = declaredEncoding(
    String.fromCharCode(...b.subarray(0, end)),
  )
  try {
    const { encoding } = new TextDecoder(declared)
    // UTF-16 can not be right, as the declaration was not in UTF-16
    if (encoding !== 'utf-8' && !encoding.startsWith('utf-16')) {
      return declared!.toLowerCase()
    }
  } catch {
    // not an encoding that TextDecoder knows
  }
  return 'utf8'
}

/** Find the encoding from the first bytes, or null if more are needed. */
const detectEncoding = (b: Uint8Array, isEnd: boolean) => {
  if (b.length >= 2) {
    if (b[0] === 0xff && b[1] === 0xfe) return 'utf-16le'
    if (b[0] === 0xfe && b[1] === 0xff) return 'utf-16be'
  }
  if (b.length >= 4) {
    // "<?" with no byte order mark
    if (b[0] === 0x3c && b[1] === 0 && b[2] === 0x3f && b[3] === 0) {
      return 'utf-16le'
    }
    if (b[0] === 0 && b[1] === 0x3c && b[2] === 0 && b[3] === 0x3f) {
      return 'utf-16be'
    }
    return readEncoding(b, isEnd)
  }
  return isEnd ? 'utf8' : null
}

const encodingName = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]/g, '')

const encodingsMatch = (detected: string, declared: string) => {
  const a = encodingName(detected)
  const b = encodingName(declared)
  return !b || a === b || (b === 'utf16' && a.startsWith('utf16'))
}

// The handlers are not class fields, so that a subclass can define them as
// methods.
export interface SAXParser<
  X extends boolean = false,
> extends SAXHandlers<X> {}

/**
 * An XML parser that calls a handler for each thing it reads.
 *
 * Set the handlers as properties (`parser.onopentag = tag => {}`), then
 * call `write()` with each part of the document, and then `close()`.
 */
export class SAXParser<X extends boolean = false> {
  /** True if the parser reports each problem that it finds. */
  readonly strict: boolean
  /** The options, with their default values. */
  readonly opt: Readonly<SAXOptions>
  /** True if `<script>` is the same as other tags. */
  readonly noscript: boolean

  /** The last error. While it is set, `write()` throws it. */
  error: SAXError | null = null
  /**
   * The current tag. For the events of a tag, it is that tag. For others,
   * such as text, it is the tag that they are in, or null outside the root.
   */
  tag: TagFor<X> | null = null
  /** The tags that are open now. */
  tags: TagFor<X>[] = []
  /** The values of entities by name. Add to it to define more. */
  ENTITIES!: Record<string, string>
  /** True in the `end` event. */
  closed = false
  /** True after the root tag opens. */
  sawRoot = false
  /**
   * True after the root tag closes. With `multipleDocuments`, it is false
   * again when the next document starts.
   */
  closedRoot = false
  /** The position after the `<` of the last token that has one. */
  startTagPosition = 0
  /**
   * With the `locations` option, where the `<` of the last token that has
   * one is.
   */
  tokenStart: SAXLocation | null = null
  /** With `unparsedEntities`, the count of entities in this document. */
  entityCount = 0
  /** The encoding, if the input is bytes. */
  encoding: string | null = null

  readonly #xmlns: boolean
  readonly #unquoted: boolean
  readonly #textopts: boolean
  readonly #trackPosition: boolean
  readonly #locations: boolean
  readonly #maxBuffer: number
  readonly #maxTagDepth: number
  readonly #rootNS: Record<string, string>

  #state = BEGIN
  #entityDepth = 0

  // The chunk that is read now, and the index after the last character that
  // was read. #base is the position of the start of the chunk.
  #buf = ''
  #i = 0
  #base = 0
  // In strict mode, #buf has \n for each \r\n and \r of the input, but the
  // position, line and column are those of the input. #raw is the chunk as
  // it was. #removed is how many characters before #i are not in #buf, and
  // #nextCRLF is the index in #buf of the next \n that was \r\n.
  #raw = ''
  #removed = 0
  #nextCRLF = Infinity
  // the last chunk ended with \r, so a \n at the start of the next is part
  // of the same line end
  #sawCR = false
  // the position where the document starts, after a byte order mark, or
  // of the XML declaration if it is not the first document
  #start = 0
  // a document ended, and the next one did not start
  #isIdle = false
  // Lines are only counted at the end of a chunk, or if someone asks.
  // #counted is the index in #raw up to which they are counted.
  #counted = 0
  #line = 0
  #lineStart = 0
  // The last chunks, if their lines are not counted yet. The first is
  // counted up to #lateFrom, and starts at the position #lateBase.
  #late: string[] = []
  #lateSize = 0
  #lateFrom = 0
  #lateBase = 0

  #received = 0
  #bufferCheck: number

  // tokens, and the parts of them that were in earlier chunks
  #comment = ''
  #sgmlDecl = ''
  #text = ''
  #tagName = ''
  #doctype = ''
  #procInstName = ''
  #procInstBody = ''
  #entity = ''
  #attribName = ''
  #attribValue = ''
  #cdata = ''
  #script = ''

  #sawDoctype = false
  #quote = 0
  // the index in nextSlots for the next attribute
  #lastSlot = 0
  // with the locations option, where the attribute starts
  #attribStart: SAXLocation | undefined
  #valueStart: SAXLocation | undefined
  // with xmlns, the attributes wait for all namespaces of the tag
  #attribs: QualifiedAttribute[] = []
  // the names of the open tags, as they are in the input
  #rawNames: string[] = []
  // How many of the first #countedTags open tags have each name.
  #tagCounts = new Map<string, number>()
  #countedTags = 0

  #decoder: TextDecoder | null = null
  #firstBytes: Uint8Array | null = null

  constructor(strict?: boolean, opt?: SAXOptions & { xmlns?: X }) {
    this.strict = !!strict
    const lowercase = !!(opt?.lowercase || opt?.lowercasetags)
    this.opt = {
      ...opt,
      lowercase,
      maxEntityCount: opt?.maxEntityCount || 512,
      maxEntityDepth: opt?.maxEntityDepth || 4,
      maxBufferLength: opt?.maxBufferLength ?? MAX_BUFFER_LENGTH,
      unquotedAttributeValues: opt?.unquotedAttributeValues ?? !strict,
    }
    this.noscript = !!(strict || opt?.noscript)
    this.#xmlns = !!opt?.xmlns
    this.#unquoted = !!this.opt.unquotedAttributeValues
    this.#textopts = !!(opt?.trim || opt?.normalize)
    this.#trackPosition = opt?.position !== false
    this.#locations = this.#trackPosition && !!opt?.locations
    this.#maxBuffer = this.opt.maxBufferLength!
    this.#maxTagDepth = opt?.maxTagDepth || Infinity
    this.#bufferCheck = this.#maxBuffer
    this.#rootNS = Object.create({
      xml: XML_NAMESPACE,
      xmlns: XMLNS_NAMESPACE,
    })
    this.#setEntities()
    this.onready?.(undefined)
  }

  #setEntities() {
    this.ENTITIES = Object.create(
      this.opt.strictEntities ? XML_ENTITIES : ENTITIES,
    )
  }

  /** How many characters were read. */
  get position() {
    return this.#trackPosition ? this.#base + this.#rawIndex(this.#i) : 0
  }

  /** The line of the last character that was read. The first is 0. */
  get line() {
    this.#countLines(this.#rawIndex(this.#i))
    return this.#line
  }

  /** How many characters were read in this line. */
  get column() {
    const i = this.#rawIndex(this.#i)
    this.#countLines(i)
    return this.#trackPosition ? this.#base + i - this.#lineStart : 0
  }

  /**
   * The index in #raw for an index in #buf. Right after a line end that was
   * \r\n, it is the index between the two. Call it with rising indexes.
   */
  #rawIndex(i: number) {
    while (this.#nextCRLF < i - 1) {
      const next = this.#raw.indexOf(
        '\r\n',
        this.#nextCRLF + this.#removed + 2,
      )
      this.#removed++
      this.#nextCRLF = next === -1 ? Infinity : next - this.#removed
    }
    return i + this.#removed
  }

  /** Set the chunk to read, with \n for each line end in strict mode. */
  #setChunk(chunk: string, isInner: boolean) {
    this.#raw = chunk
    this.#removed = 0
    this.#nextCRLF = Infinity
    this.#i = this.#counted = 0
    if (this.strict && chunk !== '') {
      const isSecondHalf =
        !isInner && this.#sawCR && chunk.charCodeAt(0) === LF
      if (chunk.includes('\r')) {
        const next = chunk.indexOf('\r\n')
        if (next !== -1) this.#nextCRLF = next
        chunk = chunk.replace(/\r\n?/g, '\n')
      }
      if (isSecondHalf) {
        this.#removed = 1
        this.#nextCRLF--
        chunk = chunk.slice(1)
      }
    }
    this.#buf = chunk
    return chunk
  }

  #countLines(end: number) {
    if (!this.#trackPosition) return
    if (this.#late.length > 0) {
      let from = this.#lateFrom
      let base = this.#lateBase
      for (const buf of this.#late) {
        this.#countIn(buf, from, buf.length, base)
        base += buf.length
        from = 0
      }
      this.#late = []
      this.#lateSize = 0
    }
    if (end > this.#counted) {
      this.#countIn(this.#raw, this.#counted, end, this.#base)
      this.#counted = end
    }
  }

  /** The place of the character at index `i` of #buf. */
  #locate(i: number): SAXLocation {
    // the index after it is exact, also if it follows a \r\n
    const raw = this.#rawIndex(i + 1) - 1
    this.#countLines(raw)
    const position = this.#base + raw
    return {
      position,
      line: this.#line,
      column: position - this.#lineStart,
    }
  }

  /** Read a `<`, which is before index `i`. */
  #startToken(i: number) {
    this.startTagPosition = this.#base + this.#rawIndex(i)
    if (this.#locations) this.tokenStart = this.#locate(i - 1)
  }

  #countIn(buf: string, i: number, end: number, base: number) {
    while (i < end) {
      i = buf.indexOf('\n', i) + 1
      if (i === 0 || i > end) break
      this.#line++
      this.#lineStart = base + i
    }
  }

  /** Keep a chunk to count its lines later, if there is space. */
  #countLater(chunk: string) {
    if (!this.#trackPosition) return true
    if (
      this.#late.length === MAX_LATE_CHUNKS ||
      this.#lateSize + chunk.length > MAX_LATE_SIZE
    ) {
      return false
    }
    if (this.#late.length === 0) {
      this.#lateFrom = this.#counted
      this.#lateBase = this.#base
    }
    this.#late.push(chunk)
    this.#lateSize += chunk.length
    return true
  }

  /**
   * Read the next part of the document. The parts can be split at any
   * place. Bytes can be UTF-8, UTF-16, or the encoding in the XML
   * declaration, if `TextDecoder` knows it.
   */
  write(chunk: string | Uint8Array | { toString(): string } | null): this {
    if (this.error) throw this.error
    if (this.closed) {
      this.#error('Cannot write after close. Assign an onready handler.')
      return this
    }
    if (chunk === null) return this.#end()
    this.#isIdle = false
    if (typeof chunk !== 'string') {
      chunk =
        chunk instanceof Uint8Array
          ? this.#decode(chunk, false)
          : String(chunk)
    }

    // An entity, or a handler, can call write() while a chunk is read. Then
    // the inner chunk is read as if it were in that place in the outer one.
    const outer = this.#buf
    const outerIndex = this.#i
    const outerRaw = this.#raw
    const outerRawIndex = this.#rawIndex(outerIndex)
    const outerRemoved = this.#removed
    const outerNextCRLF = this.#nextCRLF
    const isInner = outer !== ''
    if (isInner) {
      this.#countLines(outerRawIndex)
      this.#base += outerRawIndex
    }
    const buf = this.#setChunk(chunk as string, isInner)
    try {
      this.#parse(buf)
    } finally {
      const isDone = this.#i === buf.length
      const end = isDone
        ? (chunk as string).length
        : this.#rawIndex(this.#i)
      if (!isInner && end > 0) {
        this.#sawCR = (chunk as string).charCodeAt(end - 1) === CR
      }
      if (isInner || !isDone || !this.#countLater(chunk as string)) {
        this.#countLines(end)
      }
      this.#base += end
      this.#buf = outer
      this.#raw = outerRaw
      this.#removed = outerRemoved
      this.#nextCRLF = outerNextCRLF
      this.#i = this.#counted = 0
      if (isInner) {
        this.#base -= outerRawIndex
        this.#i = outerIndex
        this.#counted = outerRawIndex
      }
    }

    this.#received += (chunk as string).length
    if (this.#received >= this.#bufferCheck) this.#checkBuffers()
    return this
  }

  /**
   * End the document. Then the parser is ready for a new one.
   *
   * In strict mode with no `onerror` handler, this throws if the document is
   * not complete.
   */
  close(): this {
    return this.write(null)
  }

  /** The same as `close()`. */
  end(): void {
    this.#end()
  }

  /** Remove the error, so that the parser can continue. */
  resume(): this {
    this.error = null
    return this
  }

  /** Emit the text, CDATA or script that was read, but is not complete. */
  flush(): void {
    this.#flushText()
    if (this.#cdata !== '') {
      const cdata = this.#cdata
      this.#cdata = ''
      this.oncdata?.(cdata)
    }
    if (this.#script !== '') {
      const script = this.#script
      this.#script = ''
      this.onscript?.(script)
    }
  }

  #decode(bytes: Uint8Array, isEnd: boolean): string {
    if (this.#firstBytes) {
      const all = new Uint8Array(this.#firstBytes.length + bytes.length)
      all.set(this.#firstBytes)
      all.set(bytes, this.#firstBytes.length)
      bytes = all
      this.#firstBytes = null
    }
    if (!this.#decoder) {
      const encoding = detectEncoding(bytes, isEnd)
      if (encoding === null) {
        this.#firstBytes = bytes.slice()
        return ''
      }
      this.encoding = encoding
      this.#decoder = new TextDecoder(encoding)
    }
    return this.#decoder.decode(bytes, { stream: !isEnd })
  }

  #end(): this {
    if (this.#decoder || this.#firstBytes) {
      const rest = this.#decode(new Uint8Array(0), true)
      this.#decoder = null
      if (rest !== '') this.write(rest)
    }
    let failure = this.error
    if (this.sawRoot && !this.closedRoot) {
      this.#strictFail('Unclosed root tag')
      failure ??= this.error
    }
    if (
      !this.#isIdle &&
      (this.#state === BEGIN || this.#state === BEGIN_WHITESPACE)
    ) {
      this.#strictFail('Empty document')
      failure ??= this.error
    }
    if (
      this.#state !== BEGIN &&
      this.#state !== BEGIN_WHITESPACE &&
      this.#state !== TEXT
    ) {
      this.#error('Unexpected end')
      failure ??= this.error
    }
    this.#flushText()
    this.closed = true
    this.onend?.(undefined)
    this.#reset()
    this.onready?.(undefined)
    // There is no next write() to throw it.
    if (failure && this.strict && !this.onerror) throw failure
    return this
  }

  #reset() {
    this.error = this.tag = this.encoding = this.tokenStart = null
    this.tags = []
    this.closed = this.sawRoot = this.closedRoot = false
    this.startTagPosition = this.entityCount = 0
    this.#state = BEGIN
    this.#entityDepth = 0
    this.#buf = this.#raw = ''
    this.#i = this.#base = this.#counted = this.#removed = 0
    this.#nextCRLF = Infinity
    this.#sawCR = false
    this.#start = 0
    this.#isIdle = true
    this.#line = this.#lineStart = this.#lateSize = 0
    this.#late = []
    this.#received = 0
    this.#bufferCheck = this.#maxBuffer
    this.#comment = this.#sgmlDecl = this.#text = this.#tagName = ''
    this.#doctype = this.#procInstName = this.#procInstBody = ''
    this.#entity = this.#attribName = this.#attribValue = ''
    this.#cdata = this.#script = ''
    this.#sawDoctype = false
    this.#attribs = []
    this.#rawNames = []
    this.#tagCounts.clear()
    this.#countedTags = 0
    this.#decoder = this.#firstBytes = null
    this.#setEntities()
  }

  // Look at what waits for the next write(), and plan the next check for
  // the earliest time that something can be too long.
  #checkBuffers() {
    const max = Math.max(this.#maxBuffer, 10)
    let longest = 0
    const check = (name: string, value: string) => {
      if (value.length > max) {
        this.#error('Max buffer length exceeded: ' + name, '')
      }
      longest = Math.max(longest, value.length)
    }
    check('comment', this.#comment)
    check('sgmlDecl', this.#sgmlDecl)
    longest = Math.max(longest, this.#text.length)
    if (this.#text.length > max) this.#flushText()
    check('tagName', this.#tagName)
    check('doctype', this.#doctype)
    check('procInstName', this.#procInstName)
    check('procInstBody', this.#procInstBody)
    check('entity', this.#entity)
    check('attribName', this.#attribName)
    check('attribValue', this.#attribValue)
    longest = Math.max(longest, this.#cdata.length, this.#script.length)
    if (this.#cdata.length > max || this.#script.length > max) this.flush()
    this.#bufferCheck = this.#maxBuffer - longest + this.#received
  }

  #flushText() {
    let text = this.#text
    if (text === '') return
    this.#text = ''
    if (this.#textopts) text = this.#fixText(text)
    if (text !== '') this.ontext?.(text)
  }

  #fixText(text: string) {
    if (this.opt.trim) text = text.trim()
    if (this.opt.normalize) text = text.replace(/\s+/g, ' ')
    return text
  }

  #error(
    message: string,
    c = this.#buf.charAt(this.#i - 1),
    details?: Pick<SAXErrorCause, 'closeTag' | 'openTag'>,
  ) {
    this.#flushText()
    let cause: SAXErrorCause | undefined
    if (this.#trackPosition) {
      const { position, line, column } = this
      cause = { position, line, column, char: c, ...details }
      message += `\nLine: ${line}\nColumn: ${column}\nChar: ${c}`
    }
    const er = saxError(message, cause)
    this.error = er
    this.onerror?.(er)
    return er
  }

  #strictFail(
    message: string,
    details?: Pick<SAXErrorCause, 'closeTag' | 'openTag'>,
  ) {
    if (this.strict) this.#error(message, undefined, details)
  }

  // Throw to stop this write(). Keep the error, even if the handler cleared
  // it, so that the next write() throws too.
  #fatal(message: string): never {
    const { cause } = this.#error(message)
    throw (this.error ??= saxError(message, cause))
  }

  #fixCase(name: string) {
    return this.strict || this.opt.keepCase
      ? name
      : this.opt.lowercase
        ? toLower(name)
        : toUpper(name)
  }

  /** To find the tag for a close tag, if the case can differ. */
  #matchName(name: string) {
    return !this.strict && this.opt.keepCase ? toLower(name) : name
  }

  /** With `multipleDocuments`, start a new one if the last one ended. */
  #nextDocument() {
    if (!this.opt.multipleDocuments || !this.closedRoot) return
    this.#flushText()
    this.sawRoot = this.closedRoot = this.#sawDoctype = false
    this.#start = this.startTagPosition - 1
    // an entity can not set back its own limit
    if (this.#entityDepth === 0) this.entityCount = 0
  }

  #startTag() {
    // while the parent is still the current tag
    this.#flushText()
    const name = this.#fixCase(this.#tagName)
    let tag
    if (this.#xmlns) {
      const parent = this.tags[this.tags.length - 1] as
        | QualifiedTag
        | undefined
      tag = { name, attributes: {}, ns: parent ? parent.ns : this.#rootNS }
    } else if (this.onopentagstart) {
      tag = { name, attributes: {} }
    } else {
      tag = { name, attributes: {}, isSelfClosing: false }
    }
    this.tag = tag as unknown as TagFor<X>
    if (this.#locations) this.tag.start = this.tokenStart!
    this.onopentagstart?.(this.tag)
  }

  #attrib() {
    const name = this.#fixCase(this.#attribName)
    const value = this.#attribValue
    this.#attribName = this.#attribValue = ''
    const attributes = this.tag!.attributes as Record<string, unknown>

    // The first one wins. Inherited names need the slower check.
    if (
      attributes[name] !== undefined &&
      Object.hasOwn(attributes, name)
    ) {
      this.#strictFail('Duplicate attribute: ' + name)
      return
    }
    if (this.#xmlns) {
      this.#qualifiedAttrib(name, value)
      return
    }
    setOwn(attributes, name, value)
    if (this.onattribute) {
      this.#flushText()
      const attribute: Attribute = { name, value }
      if (this.#locations) this.#addLocations(attribute)
      this.onattribute(attribute as AttributeFor<X>)
    }
  }

  #addLocations(attribute: Attribute | QualifiedAttribute) {
    attribute.start = this.#attribStart
    if (this.#valueStart) attribute.valueStart = this.#valueStart
  }

  #qualifiedAttrib(name: string, value: string) {
    const tag = this.tag as QualifiedTag
    const prefix = prefixOf(name, true)
    const local = localOf(name, true)
    if (prefix === 'xmlns') {
      if (local === 'xml' && value !== XML_NAMESPACE) {
        this.#strictFail(
          `xml: prefix must be bound to ${XML_NAMESPACE}\nActual: ${value}`,
        )
      } else if (local === 'xmlns' && value !== XMLNS_NAMESPACE) {
        this.#strictFail(
          `xmlns: prefix must be bound to ${XMLNS_NAMESPACE}\nActual: ${value}`,
        )
      } else {
        const parentNS = this.#parentNS()
        if (tag.ns === parentNS) tag.ns = Object.create(parentNS)
        setOwn(tag.ns, local, value)
      }
    }
    // The uri is set when all namespaces of the tag are known.
    const attribute = { name, value, prefix, local, uri: '' }
    if (this.#locations) this.#addLocations(attribute)
    setOwn(tag.attributes, name, attribute)
    this.#attribs.push(attribute)
  }

  #parentNS() {
    const parent = this.tags[this.tags.length - 1]
    return parent ? (parent as QualifiedTag).ns : this.#rootNS
  }

  #resolveNamespaces() {
    const tag = this.tag as QualifiedTag
    tag.prefix = prefixOf(tag.name, false)
    tag.local = localOf(tag.name, false)
    tag.uri = lookup(tag.ns, tag.prefix)
    if (tag.prefix && !tag.uri) {
      this.#strictFail(
        'Unbound namespace prefix: ' + JSON.stringify(this.#tagName),
      )
      tag.uri = tag.prefix
    }
    if (tag.ns !== this.#parentNS()) {
      for (const prefix of Object.keys(tag.ns)) {
        this.#flushText()
        this.onopennamespace?.({ prefix, uri: tag.ns[prefix]! })
      }
    }
    // The default namespace does not apply to attributes.
    // http://www.w3.org/TR/REC-xml-names/#defaulting
    const attribs = this.#attribs
    if (attribs.length === 0) return
    this.#attribs = []
    for (const attribute of attribs) {
      const { prefix } = attribute
      if (prefix) {
        attribute.uri = lookup(tag.ns, prefix)
        if (prefix !== 'xmlns' && !attribute.uri) {
          this.#strictFail(
            'Unbound namespace prefix: ' + JSON.stringify(prefix),
          )
          attribute.uri = prefix
        }
      }
      this.#flushText()
      this.onattribute?.(
        attribute as Parameters<NonNullable<typeof this.onattribute>>[0],
      )
    }
  }

  #openTag(isSelfClosing: boolean) {
    if (this.#xmlns) this.#resolveNamespaces()
    const tag = this.tag!
    tag.isSelfClosing = isSelfClosing
    this.sawRoot = true
    if (this.tags.length >= this.#maxTagDepth) {
      this.#fatal('Max tag depth exceeded')
    }
    this.tags.push(tag)
    if (!this.strict) this.#rawNames.push(this.#tagName)
    this.#flushText()
    this.onopentag?.(tag)
    if (isSelfClosing) {
      this.#closeLast()
      this.#tagName = ''
      this.#state = TEXT
      return
    }
    this.#state =
      !this.noscript && tag.name.toLowerCase() === 'script' ? SCRIPT : TEXT
    this.#tagName = ''
  }

  /** Close the tag that was opened last. */
  #closeLast() {
    this.#flushText()
    const tag = this.tags.pop()
    if (tag === undefined) return
    this.tag = tag
    if (!this.strict) this.#rawNames.pop()
    if (this.#countedTags > this.tags.length) {
      this.#countedTags = this.tags.length
      const name = this.#matchName(tag.name)
      this.#tagCounts.set(name, this.#tagCounts.get(name)! - 1)
    }
    this.onclosetag?.(tag.name)
    if (this.#xmlns) {
      const { ns } = tag as QualifiedTag
      if (ns !== this.#parentNS()) {
        for (const prefix of Object.keys(ns)) {
          this.#flushText()
          this.onclosenamespace?.({ prefix, uri: ns[prefix]! })
        }
      }
    }
    const { length } = this.tags
    if (length === 0) {
      this.tag = null
      this.closedRoot = true
    } else {
      this.tag = this.tags[length - 1]!
    }
  }

  /** If a tag with this name is open. The time does not grow with depth. */
  #isOpen(name: string) {
    const counts = this.#tagCounts
    while (this.#countedTags < this.tags.length) {
      const open = this.#matchName(this.tags[this.#countedTags++]!.name)
      counts.set(open, (counts.get(open) ?? 0) + 1)
    }
    return (counts.get(name) ?? 0) > 0
  }

  #closeTag() {
    const raw = this.#tagName
    this.#tagName = ''
    if (this.#script !== '') {
      if (raw.toLowerCase() !== 'script') {
        this.#script += '</' + raw + '>'
        this.#state = SCRIPT
        return
      }
      const script = this.#script
      this.#script = ''
      this.#flushText()
      this.onscript?.(script)
    }

    this.#state = TEXT
    const name = this.#matchName(this.#fixCase(raw))
    const { tags } = this
    const last = tags.length - 1
    if (!this.#isOpen(name)) {
      // Nothing to close, so it is text in loose mode.
      const details = { closeTag: raw, openTag: tags[last]?.name }
      if (last >= 0) this.#strictFail('Unexpected close tag', details)
      this.#strictFail('Unmatched closing tag: ' + raw, details)
      if (!this.strict) this.#text += '</' + raw + '>'
      return
    }
    // Close the tags inside it too.
    let depth = last
    for (; this.#matchName(tags[depth]!.name) !== name; depth--) {
      this.#strictFail('Unexpected close tag', {
        closeTag: raw,
        openTag: tags[depth]!.name,
      })
    }
    while (tags.length > depth) {
      if (tags.length > depth + 1) {
        tags[tags.length - 1]!.isImplicitlyClosed = true
      }
      this.#closeLast()
    }
  }

  #parseEntity(entity: string): string {
    if (entity.charCodeAt(0) === HASH) {
      const c = entity.charCodeAt(1)
      const isHex = c === 120 || c === 88 // x X
      const digits = entity.slice(isHex ? 2 : 1)
      if ((isHex ? /^[0-9a-f]+$/i : /^[0-9]+$/).test(digits)) {
        const n = parseInt(digits, isHex ? 16 : 10)
        if (isXmlChar(n)) return String.fromCodePoint(n)
      }
    }
    const value =
      lookup(this.ENTITIES, constantName(entity)) ||
      lookup(this.ENTITIES, entity.toLowerCase())
    if (value) return value
    this.#strictFail('Invalid character entity')
    return '&' + entity + ';'
  }

  /** Add the value of the entity that ended now. */
  #endEntity(returnState: number) {
    const entity = this.#entity
    const value = this.#parseEntity(entity)
    this.#entity = ''
    this.#state = returnState
    if (
      !this.opt.unparsedEntities ||
      // a number can not give more than one character
      entity.charCodeAt(0) === HASH ||
      xmlEntityValues.has(value) ||
      // an entity that is not known is text
      value === '&' + entity + ';'
    ) {
      this.#append(returnState, value)
      return
    }
    if (++this.entityCount > this.opt.maxEntityCount!) {
      this.#fatal('Parsed entity count exceeds max entity count')
    }
    if (this.#entityDepth >= this.opt.maxEntityDepth!) {
      this.#fatal('Parsed entity depth exceeds max entity depth')
    }
    this.#entityDepth++
    try {
      this.write(value)
    } finally {
      this.#entityDepth--
    }
  }

  #append(state: number, s: string) {
    if (state === TEXT) this.#text += s
    else this.#attribValue += s
  }

  /** A processing instruction with the name xml, in strict mode. */
  #checkDeclaration(name: string, body: string) {
    if (name !== 'xml') {
      this.#error('Invalid processing instruction name: ' + name)
      return
    }
    if (this.startTagPosition !== this.#start + 1) {
      this.#error('XML declaration not at the start of the document')
    } else if (!xmlDeclaration.test(body)) {
      this.#error('Invalid XML declaration')
    }
    if (!this.encoding) return
    const declared = declaredEncoding(body)
    if (declared && !encodingsMatch(this.encoding, declared)) {
      this.#error(
        `XML declaration encoding ${declared} does not match detected stream encoding ${this.encoding.toUpperCase()}`,
      )
    }
  }

  // Each state reads as much as it can with one search or one loop, adds it
  // to its token as one slice, and sets the next state. A token that does
  // not end in this chunk stays in its field, and the next write() continues
  // in the same state. Set #i before an event or an error, as it gives the
  // position.
  //
  // The states of a tag with attributes are in the order that they come in
  // the input, and fall through to the next one.
  #parse(buf: string) {
    const len = buf.length
    let i = 0
    let c = 0
    // The next < and & and closing quote, or len. They are only searched
    // again when i is past them, so each part of buf is searched one time.
    let lt = -1
    let amp = -1
    let quote = -1
    let lf = -1
    let tab = -1
    const { strict } = this

    while (i < len) {
      switch (this.#state) {
        case BEGIN:
          this.#state = BEGIN_WHITESPACE
          if (buf.charCodeAt(i) === BOM) {
            i++
            this.#start = 1
          }
          break

        case BEGIN_WHITESPACE:
          while (i < len && isSpace(buf.charCodeAt(i))) i++
          if (i === len) break
          if (buf.charCodeAt(i++) === LT) {
            this.#state = OPEN_WAKA
            this.#startToken(i)
          } else {
            this.#i = i
            this.#strictFail('Non-whitespace before first tag.')
            this.#text = buf.charAt(i - 1)
            this.#state = TEXT
          }
          break

        case TEXT:
          if (!this.sawRoot || this.closedRoot) {
            i = this.#outsideText(buf, i)
            break
          }
          // Often a tag follows at once. Then do not search for the next &.
          if (buf.charCodeAt(i) === LT) {
            lt = i
          } else {
            if (lt < i) lt = find(buf, '<', i)
            if (amp < i) amp = find(buf, '&', i)
            if (amp < lt) {
              if (amp > i) this.#text += buf.slice(i, amp)
              i = amp + 1
              this.#state = TEXT_ENTITY
              break
            }
            const part = buf.slice(i, lt)
            this.#text = this.#text === '' ? part : this.#text + part
            i = lt
            if (i === len) break
          }
          i++
          this.#state = OPEN_WAKA
          this.#startToken(i)
          if (i === len) break
        // falls through

        case OPEN_WAKA:
          c = buf.charCodeAt(i)
          if (c === SLASH) {
            i++
            this.#tagName = ''
            this.#state = CLOSE_TAG
            const last = this.tags.length - 1
            if (last === -1) break
            // This is nearly always the tag that was opened last.
            const name = this.strict
              ? this.tags[last]!.name
              : this.#rawNames[last]!
            const end = i + name.length
            if (
              end < len &&
              buf.charCodeAt(end) === GT &&
              buf.startsWith(name, i)
            ) {
              this.#i = i = end + 1
              this.#state = TEXT
              this.#closeLast()
            }
            break
          }
          if (!isStart(c)) {
            i = this.#openWaka(buf, i, c)
            break
          }
          if (this.closedRoot && this.tags.length === 0) {
            this.#i = i + 1
            if (this.opt.multipleDocuments) this.#nextDocument()
            else this.#strictFail('More than one root tag')
          }
          this.#tagName = ''
          this.#state = OPEN_TAG
        // falls through

        case OPEN_TAG: {
          const start = i
          let hash = 0
          while (i < len && isBody((c = buf.charCodeAt(i)))) {
            hash = (Math.imul(hash, 31) + c) | 0
            i++
          }
          if (i > start) {
            const part = buf.slice(start, i)
            this.#tagName =
              this.#tagName === '' ? part : this.#tagName + part
          }
          if (i === len) break
          this.#lastSlot = NAME_SLOTS + slotOf(hash)
          this.#i = ++i
          this.#startTag()
          if (c === GT) {
            this.#openTag(false)
            break
          }
          if (c === SLASH) {
            this.#state = OPEN_TAG_SLASH
            break
          }
          if (!isSpace(c)) {
            this.#strictFail('Invalid character in tag name')
          }
          this.#state = ATTRIB
        }
        // falls through

        case ATTRIB:
          while (i < len && isSpace((c = buf.charCodeAt(i)))) i++
          if (i === len) break
          if (!isStart(c)) {
            this.#i = ++i
            if (c === GT) this.#openTag(false)
            else if (c === SLASH) this.#state = OPEN_TAG_SLASH
            else this.#strictFail('Invalid attribute name')
            break
          }
          this.#attribValue = ''
          if (this.#locations) this.#startAttrib(i)
          const guess = nextSlots[this.#lastSlot]!
          const probe = probes[guess]!
          if (buf.startsWith(probe, i)) {
            i += probe.length
            this.#attribName = names[guess]!
            this.#lastSlot = guess
            if (this.#locations) this.#valueStart = this.#locate(i)
            this.#quote = DQUOTE
            this.#state = ATTRIB_VALUE_QUOTED
            quote = -1
            break
          }
          this.#attribName = ''
          this.#state = ATTRIB_NAME
        // falls through

        case ATTRIB_NAME: {
          const start = i
          let hash = 0
          while (i < len && isBody((c = buf.charCodeAt(i)))) {
            hash = (Math.imul(hash, 31) + c) | 0
            i++
          }
          if (i > start) this.#readAttribName(buf, start, i, hash)
          if (i === len) break
          this.#i = ++i
          if (c !== EQ) {
            if (c === GT) {
              this.#strictFail('Attribute without value')
              this.#attribValue = this.#attribName
              this.#attrib()
              this.#openTag(false)
            } else if (c === SLASH) {
              this.#strictFail('Attribute without value')
              this.#attribValue = this.#attribName
              this.#attrib()
              this.#state = OPEN_TAG_SLASH
            } else if (isSpace(c)) {
              this.#state = ATTRIB_NAME_SAW_WHITE
            } else {
              this.#strictFail('Invalid attribute name')
            }
            break
          }
          this.#state = ATTRIB_VALUE
        }
        // falls through

        case ATTRIB_VALUE:
          while (i < len && isSpace((c = buf.charCodeAt(i)))) i++
          if (i === len) break
          i++
          if (c !== DQUOTE && c !== SQUOTE) {
            this.#i = i
            if (!this.#unquoted) this.#error('Unquoted attribute value')
            if (this.#locations) this.#valueStart = this.#locate(i - 1)
            this.#attribValue = buf.charAt(i - 1)
            this.#state = ATTRIB_VALUE_UNQUOTED
            break
          }
          if (this.#locations) this.#valueStart = this.#locate(i)
          this.#quote = c
          this.#state = ATTRIB_VALUE_QUOTED
          quote = -1
        // falls through

        case ATTRIB_VALUE_QUOTED:
          if (quote < i) {
            quote = find(buf, this.#quote === DQUOTE ? '"' : "'", i)
          }
          if (amp < i) amp = find(buf, '&', i)
          const end = amp < quote ? amp : quote
          if (end > i) {
            let part = buf.slice(i, end)
            if (strict) {
              // A literal < is not allowed in an attribute value, only
              // a character reference.
              const savedI = this.#i
              for (
                let ltInValue = part.indexOf('<');
                ltInValue !== -1;
                ltInValue = part.indexOf('<', ltInValue + 1)
              ) {
                this.#i = i + ltInValue + 1
                this.#strictFail('Unencoded < in attribute value')
              }
              this.#i = savedI
              // White space is a space, unless it is a character reference.
              if (lf < i) lf = find(buf, '\n', i)
              if (tab < i) tab = find(buf, '\t', i)
              if (lf < end || tab < end)
                part = part.replace(/[\t\n]/g, ' ')
            }
            this.#attribValue =
              this.#attribValue === '' ? part : this.#attribValue + part
          }
          i = end
          if (i === len) break
          if (amp < quote) {
            i++
            this.#state = ATTRIB_VALUE_ENTITY_Q
            break
          }
          this.#i = ++i
          this.#attrib()
          this.#state = ATTRIB_VALUE_CLOSED
          if (i === len) break
        // falls through

        case ATTRIB_VALUE_CLOSED:
          c = buf.charCodeAt(i)
          this.#i = ++i
          if (isSpace(c)) {
            this.#state = ATTRIB
          } else if (c === GT) {
            this.#openTag(false)
          } else if (c === SLASH) {
            this.#state = OPEN_TAG_SLASH
          } else if (isStart(c)) {
            this.#strictFail('No whitespace between attributes')
            this.#attribName = this.#attribValue = ''
            this.#state = ATTRIB_NAME
            i--
            if (this.#locations) this.#startAttrib(i)
          } else {
            this.#strictFail('Invalid attribute name')
          }
          break

        case OPEN_TAG_SLASH:
          c = buf.charCodeAt(i)
          this.#i = ++i
          if (c === GT) {
            this.#openTag(true)
          } else {
            this.#strictFail(
              'Forward-slash in opening tag not followed by >',
            )
            this.#state = ATTRIB
          }
          break

        case ATTRIB_NAME_SAW_WHITE:
          while (i < len && isSpace((c = buf.charCodeAt(i)))) i++
          if (i === len) break
          this.#i = ++i
          if (c === EQ) this.#state = ATTRIB_VALUE
          else if (this.#attribWithoutValue(c)) {
            i--
            if (this.#locations) this.#startAttrib(i)
          }
          break

        case ATTRIB_VALUE_UNQUOTED: {
          const start = i
          while (i < len) {
            c = buf.charCodeAt(i)
            if (c === GT || c === AMP || isSpace(c)) break
            i++
          }
          if (i > start) this.#attribValue += buf.slice(start, i)
          if (i === len) break
          this.#i = ++i
          if (c === AMP) {
            this.#state = ATTRIB_VALUE_ENTITY_U
            break
          }
          this.#attrib()
          if (c === GT) this.#openTag(false)
          else this.#state = ATTRIB
          break
        }

        case TEXT_ENTITY:
        case ATTRIB_VALUE_ENTITY_Q:
        case ATTRIB_VALUE_ENTITY_U: {
          const start = i
          if (this.#entity === '') {
            c = buf.charCodeAt(i)
            if (c === HASH || isStart(c)) i++
          }
          if (i > start || this.#entity !== '') {
            while (i < len) {
              c = buf.charCodeAt(i)
              if (c !== HASH && !isBody(c)) break
              i++
            }
            this.#entity += buf.slice(start, i)
            if (i === len) break
          }
          const returnState =
            this.#state === TEXT_ENTITY
              ? TEXT
              : this.#state === ATTRIB_VALUE_ENTITY_Q
                ? ATTRIB_VALUE_QUOTED
                : ATTRIB_VALUE_UNQUOTED
          this.#i = ++i
          if (c === SEMI) {
            this.#endEntity(returnState)
            break
          }
          this.#strictFail('Invalid character in entity name')
          this.#append(returnState, '&' + this.#entity)
          this.#entity = ''
          this.#state = returnState
          // In loose mode, the character can end the text or the value.
          if (this.strict) this.#append(returnState, buf.charAt(i - 1))
          else i--
          break
        }

        case CLOSE_TAG:
          i = this.#readCloseTag(buf, i)
          break

        case CLOSE_TAG_SAW_WHITE:
          while (i < len && isSpace((c = buf.charCodeAt(i)))) i++
          if (i === len) break
          this.#i = ++i
          if (c === GT) this.#closeTag()
          else this.#strictFail('Invalid characters in closing tag')
          break

        case SCRIPT:
        case SCRIPT_ENDING:
          i = this.#readScript(buf, i)
          break

        case COMMENT: {
          const end = buf.indexOf('--', i)
          if (end === -1) {
            const stop = buf.charCodeAt(len - 1) === DASH ? len - 1 : len
            this.#comment += buf.slice(i, stop)
            if (stop < len) this.#state = COMMENT_ENDING
            i = len
            break
          }
          this.#comment += buf.slice(i, end)
          this.#i = i = end + 2
          this.#endComment()
          break
        }

        case COMMENT_ENDING:
          c = buf.charCodeAt(i)
          this.#i = ++i
          if (c === DASH) {
            this.#endComment()
          } else {
            this.#comment += '-' + buf.charAt(i - 1)
            this.#state = COMMENT
          }
          break

        case COMMENT_ENDED:
          c = buf.charCodeAt(i)
          this.#i = ++i
          if (c === GT) {
            this.#state = this.#doctype !== '' ? DOCTYPE_DTD : TEXT
          } else {
            this.#strictFail('Malformed comment')
            // In loose mode, <!-- a -- b --> is two comments, "a" and
            // "-- b".
            this.#comment += '--' + buf.charAt(i - 1)
            this.#state = COMMENT
          }
          break

        case CDATA: {
          const end = buf.indexOf(']]>', i)
          if (end === -1) {
            let stop = len
            while (
              stop > i &&
              stop > len - 2 &&
              buf.charCodeAt(stop - 1) === RBRACKET
            ) {
              stop--
            }
            this.#cdata += buf.slice(i, stop)
            if (stop === len - 1) this.#state = CDATA_ENDING
            else if (stop === len - 2) this.#state = CDATA_ENDING_2
            i = len
            break
          }
          this.#cdata += buf.slice(i, end)
          this.#i = i = end + 3
          this.#endCDATA()
          break
        }

        case CDATA_ENDING:
          if (buf.charCodeAt(i++) === RBRACKET) {
            this.#state = CDATA_ENDING_2
          } else {
            this.#cdata += ']' + buf.charAt(i - 1)
            this.#state = CDATA
          }
          break

        case CDATA_ENDING_2:
          c = buf.charCodeAt(i)
          this.#i = ++i
          if (c === GT) {
            this.#endCDATA()
          } else if (c === RBRACKET) {
            this.#cdata += ']'
          } else {
            this.#cdata += ']]' + buf.charAt(i - 1)
            this.#state = CDATA
          }
          break

        default:
          i = this.#readMarkup(buf, i)
      }
    }
    this.#i = len
  }

  #startAttrib(i: number) {
    this.#attribStart = this.#locate(i)
    this.#valueStart = undefined
  }

  #readAttribName(buf: string, start: number, end: number, hash: number) {
    if (this.#attribName !== '' || end === buf.length) {
      // a part of a name
      this.#attribName += buf.slice(start, end)
      return
    }
    const slot = slotOf(hash)
    let name = names[slot]!
    if (name.length !== end - start || !buf.startsWith(name, start)) {
      name = buf.slice(start, end)
      if (name.length <= MAX_CACHED_NAME) name = cacheName(slot, name)
    }
    this.#attribName = name
    if (name.length <= MAX_CACHED_NAME) {
      nextSlots[this.#lastSlot] = slot
      this.#lastSlot = slot
    }
  }

  /** Text that is not inside the root tag. */
  #outsideText(buf: string, i: number) {
    const len = buf.length
    const start = i
    const isNext = this.closedRoot && this.opt.multipleDocuments
    // In loose mode, all that is after the root is text.
    const isAllText = this.closedRoot && !this.strict && !isNext
    let c = 0
    while (i < len) {
      c = buf.charCodeAt(i)
      if (c === AMP || (c === LT && !isAllText)) break
      if (c === BOM && isNext) break
      if (this.strict && !isSpace(c)) break
      i++
    }
    this.#text += buf.slice(start, i)
    if (i === len) return i
    this.#i = ++i
    if (c === LT) {
      this.#state = OPEN_WAKA
      this.#startToken(i)
      return i
    }
    // the next document can have its own byte order mark
    if (c === BOM && isNext) return i
    this.#strictFail('Text data outside of root node.')
    if (c === AMP) this.#state = TEXT_ENTITY
    else this.#text += buf.charAt(i - 1)
    return i
  }

  /** The character after a <, if it does not start or close a tag. */
  #openWaka(buf: string, i: number, c: number) {
    this.#i = ++i
    if (c === BANG) {
      this.#sgmlDecl = ''
      this.#state = SGML_DECL
      // Read the common ones at once, if they are complete.
      const next = i < buf.length ? buf.charCodeAt(i) : 0
      if (next === DASH && buf.startsWith('--', i)) {
        return this.#startComment(buf, i + 2)
      }
      if (
        next === LBRACKET &&
        this.#doctype === '' &&
        buf.startsWith('[CDATA[', i)
      ) {
        this.#i = i += 7
        this.#startCDATA()
        const end = buf.indexOf(']]>', i)
        if (end === -1 || this.#state !== CDATA) return i
        this.#cdata = buf.slice(i, end)
        this.#i = i = end + 3
        this.#endCDATA()
        return i
      }
    } else if (c === QUESTION) {
      this.#procInstName = this.#procInstBody = ''
      this.#state = PROC_INST
      return this.#startProcInst(buf, i)
    } else if (!isSpace(c)) {
      this.#strictFail('Unencoded <')
      const spaces =
        this.#base + this.#rawIndex(i) - this.startTagPosition - 1
      this.#text += '<' + ' '.repeat(spaces) + buf.charAt(i - 1)
      this.#state = TEXT
    }
    return i
  }

  /** A close tag that is not the fast case in #parse(). */
  #readCloseTag(buf: string, i: number) {
    const len = buf.length
    let c = 0
    if (this.#tagName === '') {
      while (i < len && isSpace((c = buf.charCodeAt(i)))) i++
      if (i === len) return i
      if (!isStart(c)) {
        this.#i = ++i
        if (this.#script !== '') {
          this.#script += '</' + buf.charAt(i - 1)
          this.#state = SCRIPT
        } else {
          this.#strictFail('Invalid tagname in closing tag.')
        }
        return i
      }
    }
    const start = i
    while (i < len && isBody((c = buf.charCodeAt(i)))) i++
    this.#tagName += buf.slice(start, i)
    if (i === len) return i
    this.#i = ++i
    if (c === GT) {
      this.#closeTag()
    } else if (
      this.#script !== '' &&
      !(isSpace(c) && this.#tagName.toLowerCase() === 'script')
    ) {
      this.#script += '</' + this.#tagName + buf.charAt(i - 1)
      this.#tagName = ''
      this.#state = SCRIPT
    } else {
      if (!isSpace(c)) {
        this.#strictFail('Invalid tagname in closing tag')
      }
      this.#state = CLOSE_TAG_SAW_WHITE
    }
    return i
  }

  #readScript(buf: string, i: number) {
    if (this.#state === SCRIPT) {
      const end = find(buf, '<', i)
      this.#script += buf.slice(i, end)
      if (end === buf.length) return end
      this.#state = SCRIPT_ENDING
      return end + 1
    }
    if (buf.charCodeAt(i) === SLASH) {
      this.#tagName = ''
      this.#state = CLOSE_TAG
    } else {
      this.#script += '<' + buf.charAt(i)
      this.#state = SCRIPT
    }
    return i + 1
  }

  /**
   * The name of an attribute, then white space, then not a `=`. Returns true
   * if `c` starts the next name.
   */
  #attribWithoutValue(c: number) {
    this.#strictFail('Attribute without value')
    const name = this.#fixCase(this.#attribName)
    const attributes = this.tag!.attributes as Record<string, unknown>
    const isDuplicate = Object.hasOwn(attributes, name)
    if (isDuplicate) this.#strictFail('Duplicate attribute: ' + name)
    if (this.#xmlns) {
      // openTag emits it, in the order of the attributes
      if (!isDuplicate) {
        const attribute = {
          name,
          value: '',
          prefix: prefixOf(name, true),
          local: localOf(name, true),
          uri: '',
        }
        if (this.#locations) this.#addLocations(attribute)
        setOwn(attributes, name, attribute)
        this.#attribs.push(attribute)
      }
    } else if (!isDuplicate) {
      setOwn(attributes, name, '')
      this.#flushText()
      const attribute: Attribute = { name, value: '' }
      if (this.#locations) this.#addLocations(attribute)
      this.onattribute?.(attribute as AttributeFor<X>)
    }
    this.#attribName = this.#attribValue = ''
    if (c === GT) {
      this.#openTag(false)
      return false
    }
    if (c === SLASH) {
      this.#state = OPEN_TAG_SLASH
      return false
    }
    if (isStart(c)) {
      this.#state = ATTRIB_NAME
      return true
    }
    this.#strictFail('Invalid attribute name')
    this.#state = ATTRIB
    return false
  }

  #startComment(buf: string, i: number) {
    this.#comment = ''
    this.#state = COMMENT
    // Read it at once, if it is complete.
    const end = buf.indexOf('--', i)
    if (end === -1 || buf.charCodeAt(end + 2) !== GT) return i
    this.#comment = buf.slice(i, end)
    this.#i = end + 2
    this.#endComment()
    if (this.#state !== COMMENT_ENDED) return end + 2
    this.#state = this.#doctype !== '' ? DOCTYPE_DTD : TEXT
    return end + 3
  }

  #startProcInst(buf: string, i: number) {
    // Read it at once, if it is complete.
    const end = buf.indexOf('?>', i)
    if (end === -1) return i
    const first = buf.charCodeAt(i)
    if (
      !this.onprocessinginstruction &&
      first !== QUESTION &&
      !isSpace(first) &&
      // not if it can be an XML declaration
      (first | 32) !== 120
    ) {
      this.#i = end + 2
      this.#flushText()
      this.#state = this.#doctype !== '' ? DOCTYPE_DTD : TEXT
      return end + 2
    }
    let nameEnd = i
    let c = 0
    while (nameEnd < end && !isSpace((c = buf.charCodeAt(nameEnd)))) {
      if (c === QUESTION) return i
      nameEnd++
    }
    const name = buf.slice(i, nameEnd)
    i = nameEnd
    while (i < end && isSpace(buf.charCodeAt(i))) i++
    this.#i = end + 2
    this.#endProcInst(name, buf.slice(i, end))
    return end + 2
  }

  #endProcInst(name: string, body: string) {
    this.#procInstName = this.#procInstBody = ''
    this.#state = this.#doctype !== '' ? DOCTYPE_DTD : TEXT
    if (name.toLowerCase() === 'xml') {
      this.#nextDocument()
      if (this.strict) this.#checkDeclaration(name, body)
    }
    if (name === '' && this.strict) {
      this.#error('Processing instruction without a name')
      return
    }
    this.#flushText()
    this.onprocessinginstruction?.({ name, body })
  }

  #endComment() {
    let comment = this.#comment
    this.#comment = ''
    this.#state = COMMENT_ENDED
    if (this.#textopts) comment = this.#fixText(comment)
    if (comment !== '') {
      this.#flushText()
      this.oncomment?.(comment)
    }
  }

  #startCDATA() {
    if (!this.sawRoot || this.closedRoot) {
      this.#strictFail('CDATA section outside of root node.')
    }
    this.#cdata = ''
    this.#state = CDATA
    this.#flushText()
    this.onopencdata?.(undefined)
  }

  #endCDATA() {
    const cdata = this.#cdata
    this.#cdata = ''
    this.#state = TEXT
    this.#flushText()
    if (cdata !== '') this.oncdata?.(cdata)
    this.onclosecdata?.(undefined)
  }

  /** Processing instructions, and things that start with <! */
  #readMarkup(buf: string, i: number): number {
    const len = buf.length
    let c = 0
    switch (this.#state) {
      case PROC_INST: {
        const start = i
        while (i < len) {
          c = buf.charCodeAt(i)
          if (c === QUESTION || isSpace(c)) break
          i++
        }
        this.#procInstName += buf.slice(start, i)
        if (i === len) return i
        this.#state = c === QUESTION ? PROC_INST_ENDING : PROC_INST_BODY
        return i + 1
      }

      case PROC_INST_BODY: {
        if (this.#procInstBody === '') {
          while (i < len && isSpace(buf.charCodeAt(i))) i++
        }
        const end = find(buf, '?', i)
        this.#procInstBody += buf.slice(i, end)
        if (end === len) return len
        this.#state = PROC_INST_ENDING
        return end + 1
      }

      case PROC_INST_ENDING:
        c = buf.charCodeAt(i)
        this.#i = ++i
        if (c === GT) {
          this.#endProcInst(this.#procInstName, this.#procInstBody)
        } else if (c === QUESTION) {
          this.#procInstBody += '?'
        } else {
          this.#procInstBody += '?' + buf.charAt(i - 1)
          this.#state = PROC_INST_BODY
        }
        return i

      case SGML_DECL:
        return this.#readDeclaration(buf, i)

      case SGML_DECL_QUOTED:
      case DOCTYPE_QUOTED:
      case DOCTYPE_DTD_QUOTED: {
        const end = find(buf, this.#quote === DQUOTE ? '"' : "'", i)
        const s = buf.slice(i, end + 1)
        if (this.#state === SGML_DECL_QUOTED) this.#sgmlDecl += s
        else this.#doctype += s
        if (end === len) return len
        this.#state =
          this.#state === SGML_DECL_QUOTED
            ? SGML_DECL
            : this.#state === DOCTYPE_QUOTED
              ? DOCTYPE
              : DOCTYPE_DTD
        return end + 1
      }

      case DOCTYPE: {
        const start = i
        while (i < len) {
          c = buf.charCodeAt(i++)
          if (c === GT) {
            this.#i = i
            const doctype = this.#doctype + buf.slice(start, i - 1)
            this.#doctype = ''
            this.#sawDoctype = true
            this.#state = TEXT
            this.#flushText()
            this.ondoctype?.(doctype)
            return i
          }
          if (c === LBRACKET) {
            this.#state = DOCTYPE_DTD
            break
          }
          if (c === DQUOTE || c === SQUOTE) {
            this.#quote = c
            this.#state = DOCTYPE_QUOTED
            break
          }
        }
        this.#doctype += buf.slice(start, i)
        return i
      }

      case DOCTYPE_DTD: {
        const start = i
        while (i < len) {
          c = buf.charCodeAt(i++)
          if (c === LT) {
            this.#doctype += buf.slice(start, i - 1)
            this.#state = OPEN_WAKA
            this.#startToken(i)
            return i
          }
          if (c === RBRACKET) {
            this.#state = DOCTYPE
            break
          }
          if (c === DQUOTE || c === SQUOTE) {
            this.#quote = c
            this.#state = DOCTYPE_DTD_QUOTED
            break
          }
        }
        this.#doctype += buf.slice(start, i)
        return i
      }

      default:
        throw new Error('Unknown state: ' + this.#state)
    }
  }

  /** After <! and before it is known what it is. */
  #readDeclaration(buf: string, i: number) {
    const c = buf.charCodeAt(i)
    this.#i = ++i
    const decl = this.#sgmlDecl + buf.charAt(i - 1)
    this.#sgmlDecl = ''
    if (decl === '--') {
      this.#comment = ''
      this.#state = COMMENT
    } else if (this.#doctype !== '' && decl.length > 1) {
      this.#doctype += '<!' + decl
      this.#state = DOCTYPE_DTD
    } else if (decl.length === 7 && decl.toUpperCase() === '[CDATA[') {
      this.#startCDATA()
    } else if (decl.length === 7 && decl.toUpperCase() === 'DOCTYPE') {
      this.#nextDocument()
      if (this.#sawDoctype || this.sawRoot) {
        this.#strictFail('Inappropriately located doctype declaration')
      }
      this.#sawDoctype = false
      this.#state = DOCTYPE
    } else if (c === GT) {
      this.#state = TEXT
      this.#flushText()
      this.onsgmldeclaration?.(decl.slice(0, -1))
    } else {
      this.#sgmlDecl = decl
      if (c === DQUOTE || c === SQUOTE) {
        this.#quote = c
        this.#state = SGML_DECL_QUOTED
      }
    }
    return i
  }
}

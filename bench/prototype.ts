// A prototype of the v2 strict mode core, to learn how fast the design is.
// It does not have: loose mode, xmlns, the options, error recovery.
//
// - Find the end of text, values, comments and CDATA with indexOf().
// - Read character codes only for names and white space in a tag.
// - Emit slices of the input, with no copy to a buffer.
// - Read a token again from its start if a chunk ends inside it.
// - Count lines only at the end of a chunk, or when someone asks.

const START = 1
const BODY = 2
const SPACE = 4
const flags = new Uint8Array(128)
for (const c of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ:_')
  flags[c.charCodeAt(0)] = START | BODY
for (const c of '0123456789-.') flags[c.charCodeAt(0)] = BODY
for (const c of ' \t\r\n') flags[c.charCodeAt(0)] = SPACE

// surrogates are allowed here one at a time
const isWideStart = (c: number) =>
  (c >= 0xc0 && c <= 0x2ff && c !== 0xd7 && c !== 0xf7) ||
  (c >= 0x370 && c <= 0x1fff && c !== 0x37e) ||
  c === 0x200c ||
  c === 0x200d ||
  (c >= 0x2070 && c <= 0x218f) ||
  (c >= 0x2c00 && c <= 0x2fef) ||
  (c >= 0x3001 && c <= 0xdfff) ||
  (c >= 0xf900 && c <= 0xfdcf) ||
  (c >= 0xfdf0 && c <= 0xfffd)
const isStart = (c: number) =>
  c < 128 ? (flags[c]! & START) !== 0 : isWideStart(c)
const isBody = (c: number) =>
  c < 128 ?
    (flags[c]! & BODY) !== 0
  : isWideStart(c) ||
    c === 0xb7 ||
    (c >= 0x300 && c <= 0x36f) ||
    c === 0x203f ||
    c === 0x2040
const isSpace = (c: number) => c < 128 && (flags[c]! & SPACE) !== 0

const ENTITIES: Record<string, string> = {
  amp: '&',
  gt: '>',
  lt: '<',
  quot: '"',
  apos: "'",
}

export interface Tag {
  name: string
  attributes: Record<string, string>
  isSelfClosing: boolean
}

export class Prototype {
  onopentag?: (tag: Tag) => void
  onclosetag?: (name: string) => void
  ontext?: (text: string) => void
  oncdata?: (text: string) => void
  oncomment?: (text: string) => void
  ondoctype?: (text: string) => void
  onprocessinginstruction?: (pi: { name: string; body: string }) => void

  #buf = ''
  #pos = 0
  // start of a token that is not complete, kept for the next write
  #rest = ''
  #text = ''
  #tags: string[] = []
  #sawRoot = false
  // position of the start of #buf, and the last place lines were counted
  #base = 0
  #counted = 0
  #line = 0
  #lineStart = 0

  get position() {
    return this.#base + this.#pos
  }
  get line() {
    this.#count(this.#pos)
    return this.#line
  }
  get column() {
    this.#count(this.#pos)
    return this.position - this.#lineStart
  }
  #count(end: number) {
    const buf = this.#buf
    let i = this.#counted
    while ((i = buf.indexOf('\n', i)) !== -1 && i < end) {
      this.#line++
      this.#lineStart = this.#base + ++i
    }
    this.#counted = end
  }

  #fail(message: string, i: number): never {
    this.#pos = i
    throw new Error(
      `${message}\nLine: ${this.line}\nColumn: ${this.column}\nChar: ${this.#buf[i]}`
    )
  }

  write(chunk: string) {
    if (this.#rest !== '') {
      // each token ends with >, so do not read it again before that
      if (chunk.indexOf('>') === -1) {
        this.#rest += chunk
        return this
      }
      chunk = this.#rest + chunk
      this.#rest = ''
    }
    this.#buf = chunk
    const end = this.#parse(chunk)
    this.#count(end)
    this.#pos = 0
    this.#base += end
    this.#counted = 0
    this.#buf = ''
    if (end < chunk.length) this.#rest = chunk.slice(end)
    return this
  }

  close() {
    if (this.#rest) this.#fail('Unexpected end', 0)
    if (this.#tags.length || !this.#sawRoot)
      this.#fail('Unclosed root tag', 0)
    this.#flushText('')
  }

  #flushText(text: string) {
    if (this.#text !== '') {
      text = this.#text + text
      this.#text = ''
      if (text.indexOf('&') !== -1) text = this.#decode(text)
    }
    if (text === '') return
    if (this.#tags.length === 0) {
      if (/[^ \t\r\n]/.test(text))
        this.#fail('Text data outside of root node.', this.#pos)
    }
    this.ontext?.(text)
  }

  #decode(s: string) {
    let out = ''
    let last = 0
    let amp = s.indexOf('&')
    while (amp !== -1) {
      const semi = s.indexOf(';', amp)
      if (semi === -1) this.#fail('Invalid character in entity name', 0)
      const name = s.slice(amp + 1, semi)
      let value: string | undefined
      if (name.charCodeAt(0) === 35) {
        const hex = name.charCodeAt(1) === 120
        const digits = name.slice(hex ? 2 : 1)
        if ((hex ? /^[0-9a-f]+$/i : /^[0-9]+$/).test(digits)) {
          const n = parseInt(digits, hex ? 16 : 10)
          if (n > 0 && n <= 0x10ffff) value = String.fromCodePoint(n)
        }
      } else value = ENTITIES[name]
      if (value === undefined) this.#fail('Invalid character entity', 0)
      out += s.slice(last, amp) + value
      last = semi + 1
      amp = s.indexOf('&', last)
    }
    return out + s.slice(last)
  }

  // returns the index where the first token that is not complete starts
  #parse(buf: string): number {
    const len = buf.length
    const tags = this.#tags
    let i = 0
    // the next & in buf, so that each part of buf is searched one time
    let amp = buf.indexOf('&')
    if (amp === -1) amp = len

    while (i < len) {
      let lt = buf.charCodeAt(i) === 60 ? i : buf.indexOf('<', i)
      if (lt === -1) {
        // keep text until it is complete
        this.#text += buf.slice(i)
        return len
      }
      if (lt > i || this.#text !== '') {
        this.#pos = lt
        let text = buf.slice(i, lt)
        if (amp < lt) {
          if (this.#text === '') text = this.#decode(text)
          amp = buf.indexOf('&', lt)
          if (amp === -1) amp = len
        }
        this.#flushText(text)
      }

      i = lt + 1
      let c = buf.charCodeAt(i)
      if (c === 47 /* / */) {
        const name = tags[tags.length - 1]
        const end = i + 1 + (name === undefined ? 0 : name.length)
        if (name === undefined) this.#fail('Unmatched closing tag', i)
        let j = end
        while (isSpace((c = buf.charCodeAt(j)))) j++
        if (j >= len) return lt
        if (c !== 62 || !buf.startsWith(name, i + 1))
          this.#fail('Unexpected close tag', i)
        tags.pop()
        i = this.#pos = j + 1
        this.onclosetag?.(name)
      } else if (c === 33 /* ! */) {
        if (buf.startsWith('--', i + 1)) {
          const end = buf.indexOf('-->', i + 3)
          if (end === -1) return lt
          this.#pos = end + 3
          this.oncomment?.(buf.slice(i + 3, end))
          i = end + 3
        } else if (buf.startsWith('[CDATA[', i + 1)) {
          const end = buf.indexOf(']]>', i + 8)
          if (end === -1) return lt
          this.#pos = end + 3
          this.oncdata?.(buf.slice(i + 8, end))
          i = end + 3
        } else {
          if (len - i < 9) return lt
          const end = this.#doctypeEnd(buf, i)
          if (end === -1) return lt
          this.#pos = end + 1
          this.ondoctype?.(buf.slice(i + 8, end))
          i = end + 1
        }
        if (amp < i) amp = next(buf, i)
      } else if (c === 63 /* ? */) {
        const end = buf.indexOf('?>', i + 1)
        if (end === -1) return lt
        let j = i + 1
        while (j < end && isBody(buf.charCodeAt(j))) j++
        const name = buf.slice(i + 1, j)
        while (isSpace(buf.charCodeAt(j))) j++
        this.#pos = end + 2
        this.onprocessinginstruction?.({ name, body: buf.slice(j, end) })
        i = end + 2
        if (amp < i) amp = next(buf, i)
      } else {
        if (i >= len) return lt
        if (!isStart(c)) this.#fail('Unencoded <', i)
        if (tags.length === 0 && this.#sawRoot)
          this.#fail('Text data outside of root node.', i)
        let start = i++
        while (isBody((c = buf.charCodeAt(i)))) i++
        const name = buf.slice(start, i)
        const attributes: Record<string, string> = {}
        let isSelfClosing = false
        while (true) {
          const spaced = isSpace(c)
          while (isSpace(c)) c = buf.charCodeAt(++i)
          if (c === 62) break
          if (i >= len) return lt
          if (c === 47) {
            if (i + 1 >= len) return lt
            if (buf.charCodeAt(i + 1) !== 62)
              this.#fail(
                'Forward-slash in opening tag not followed by >',
                i
              )
            i++
            isSelfClosing = true
            break
          }
          if (!spaced) this.#fail('Invalid character in tag name', i)
          if (!isStart(c)) this.#fail('Invalid attribute name', i)
          start = i++
          while (isBody((c = buf.charCodeAt(i)))) i++
          const key = buf.slice(start, i)
          while (isSpace(c)) c = buf.charCodeAt(++i)
          if (i >= len) return lt
          if (c !== 61) this.#fail('Attribute without value', i)
          c = buf.charCodeAt(++i)
          while (isSpace(c)) c = buf.charCodeAt(++i)
          if (i >= len) return lt
          if (c !== 34 && c !== 39)
            this.#fail('Unquoted attribute value', i)
          const end = buf.indexOf(c === 34 ? '"' : "'", ++i)
          if (end === -1) return lt
          let value = buf.slice(i, end)
          if (amp < end) {
            value = this.#decode(value)
            amp = next(buf, end)
          }
          // the first one wins. Names like "constructor" are inherited, so
          // they need the slower check.
          if (attributes[key] === undefined) attributes[key] = value
          else if (!Object.hasOwn(attributes, key))
            Object.defineProperty(attributes, key, {
              value,
              enumerable: true,
              configurable: true,
              writable: true,
            })
          c = buf.charCodeAt((i = end + 1))
        }
        this.#sawRoot = true
        this.#pos = ++i
        if (!isSelfClosing) tags.push(name)
        this.onopentag?.({ name, attributes, isSelfClosing })
        if (isSelfClosing) this.onclosetag?.(name)
      }
    }
    return len
  }

  #doctypeEnd(buf: string, i: number) {
    let depth = 0
    for (; i < buf.length; i++) {
      const c = buf.charCodeAt(i)
      if (c === 91) depth++
      else if (c === 93) depth--
      else if (c === 34 || c === 39) {
        i = buf.indexOf(c === 34 ? '"' : "'", i + 1)
        if (i === -1) return -1
      } else if (c === 62 && depth === 0) return i
    }
    return -1
  }
}

const next = (buf: string, i: number) => {
  const n = buf.indexOf('&', i)
  return n === -1 ? buf.length : n
}

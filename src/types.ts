import type { SAXParser } from './parser.ts'

export interface SAXOptions {
  /** Trim text and comments. */
  trim?: boolean
  /** Turn each run of white space in text and comments into one space. */
  normalize?: boolean
  /** In loose mode, make names lowercase. The default is uppercase. */
  lowercase?: boolean
  /** The same as `lowercase`. */
  lowercasetags?: boolean
  /** Read namespaces, and add them to tags and attributes. */
  xmlns?: boolean
  /**
   * If false, do not count lines and columns, and do not add the place to
   * error messages.
   *
   * @default true
   */
  position?: boolean
  /** Only read the five XML entities, and not the HTML entities. */
  strictEntities?: boolean
  /** In loose mode, read `<script>` the same as other tags. */
  noscript?: boolean
  /**
   * Allow attribute values with no quotes.
   *
   * @default false in strict mode, true in loose mode
   */
  unquotedAttributeValues?: boolean
  /**
   * Parse the value of each entity as XML, so that it can contain tags and
   * other entities.
   */
  unparsedEntities?: boolean
  /**
   * With `unparsedEntities`, the most entities to parse in a document.
   *
   * @default 512
   */
  maxEntityCount?: number
  /**
   * With `unparsedEntities`, the most entities inside one another.
   *
   * @default 4
   */
  maxEntityDepth?: number
  /** The most tags that can be open at the same time. */
  maxTagDepth?: number
  /**
   * The most characters to keep between writes for a token that is not
   * complete. Longer text, CDATA and scripts are emitted in parts. For
   * other tokens it is an error.
   *
   * @default MAX_BUFFER_LENGTH (65536)
   */
  maxBufferLength?: number
}

export interface QualifiedName {
  name: string
  prefix: string
  local: string
  uri: string
}

/** An attribute, if `xmlns` is not set. */
export interface Attribute {
  name: string
  value: string
}

/** An attribute, if `xmlns` is set. */
export interface QualifiedAttribute extends QualifiedName {
  value: string
}

/** A tag, if `xmlns` is not set. */
export interface Tag {
  name: string
  attributes: Record<string, string>
  isSelfClosing: boolean
}

/** A tag, if `xmlns` is set. */
export interface QualifiedTag extends QualifiedName {
  attributes: Record<string, QualifiedAttribute>
  /** The namespaces in scope, by prefix. It inherits from the parent tag. */
  ns: Record<string, string>
  isSelfClosing: boolean
}

export interface ProcessingInstruction {
  name: string
  body: string
}

export interface Namespace {
  prefix: string
  uri: string
}

/** The tag type for the value `X` of the `xmlns` option. */
export type TagFor<X extends boolean> = X extends true ? QualifiedTag : Tag
/** The attribute type for the value `X` of the `xmlns` option. */
export type AttributeFor<X extends boolean> =
  X extends true ? QualifiedAttribute : Attribute
/** The tag of `opentagstart`, which has no attributes yet. */
export type TagStartFor<X extends boolean> =
  X extends true ? Pick<QualifiedTag, 'name' | 'attributes' | 'ns'>
  : Pick<Tag, 'name' | 'attributes'>

/** Where an error is, as numbers. */
export interface SAXErrorCause {
  /** How many characters were read. */
  position: number
  /** The line. The first is 0. */
  line: number
  /** How many characters were read in this line. */
  column: number
  /** The last character that was read, or '' if there is none. */
  char: string
}

/** An error in the document. With `position: false`, it has no `cause`. */
export interface SAXError extends Error {
  cause?: SAXErrorCause
}

/** What each event gives to its handler. */
export interface SAXEvents<X extends boolean = false> {
  text: string
  processinginstruction: ProcessingInstruction
  sgmldeclaration: string
  doctype: string
  comment: string
  opentagstart: TagStartFor<X>
  attribute: AttributeFor<X>
  opentag: TagFor<X>
  closetag: string
  opencdata: undefined
  cdata: string
  closecdata: undefined
  error: SAXError
  end: undefined
  ready: undefined
  script: string
  opennamespace: Namespace
  closenamespace: Namespace
}

export type SAXEventName = keyof SAXEvents

/** The `on...` handlers. `this` is the parser. */
export type SAXHandlers<X extends boolean = false> = {
  [E in SAXEventName as `on${E}`]?:
    ((this: SAXParser<X>, data: SAXEvents<X>[E]) => void) | null
}

/** The value of `xmlns` in the options `O`. */
export type XmlnsOf<O extends SAXOptions> =
  O extends { xmlns: infer X extends boolean } ? X : false

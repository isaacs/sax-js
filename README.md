# sax js

A sax-style parser for XML and HTML.

It has no dependencies, and only uses features that are built into
JavaScript. It works in browsers, Node.js, Deno, Bun, and others. You can
load it with `import` or `require()`, and it has TypeScript types.

To upgrade from version 1, see [UPGRADING.md](./UPGRADING.md).

## What This Is

- A very simple tool to parse through an XML string.
- A stepping stone to a streaming HTML parser.
- A handy way to deal with RSS and other mostly-ok-but-kinda-broken XML
  docs.

## What This Is (probably) Not

- An HTML Parser - That's a fine goal, but this isn't it. It's just
  XML.
- A DOM Builder - You can use it to build an object model out of XML,
  but it doesn't do that out of the box.
- XSLT - No DOM = no querying.
- 100% Compliant with (some other SAX implementation) - Most SAX
  implementations are in Java and do a lot more than this does.
- An XML Validator - It does a little validation when in strict mode, but
  not much.
- A Schema-Aware XSD Thing - Schemas are an exercise in fetishistic
  masochism.
- A DTD-aware Thing - Fetching DTDs is a much bigger job.
- Hardened against malicious input. Use only on XML that you are
  sure is safe to parse, and not trying to harm you.

> [!CAUTION]
>
> ## Not hardened against malicious input
>
> While efforts are made to correctly parse XML input, even
> accidentally invalid XML input, this library is **NOT**
> hardened against _malicious_ input. If you accept XML from
> untrusted sources, this library is **NOT** designed to protect
> you.
>
> Malicious input can cause errors to be thrown (including errors
> that may crash the process) or potentially send the parser into
> pathological performance behavior.
>
> Be mindful about the XML you parse with programs using this
> library.

## Regarding `<!DOCTYPE`s and `<!ENTITY`s

The parser will handle the basic XML entities in text nodes and attribute
values: `&amp; &lt; &gt; &apos; &quot;`. It's possible to define additional
entities in XML by putting them in the DTD. This parser doesn't do anything
with that. If you want to listen to the `ondoctype` event, and then fetch
the doctypes, and read the entities and add them to `parser.ENTITIES`, then
be my guest.

Unknown entities will fail in strict mode, and in loose mode, will pass
through unmolested.

## Installation

```
npm install sax
```

## Usage

```js
import { parser } from 'sax'

const strict = true // set to false for html-mode
const p = parser(strict)

p.onerror = er => {
  // an error happened. To continue after it, call p.resume()
}
p.ontext = text => {
  // got some text. A string.
}
p.onopentag = tag => {
  // opened a tag. It has "name" and "attributes"
}
p.onattribute = attribute => {
  // an attribute. It has "name" and "value"
}
p.onend = () => {
  // the document ended, and the parser is ready for a new one
}

p.write('<xml>Hello, <who name="world">world</who>!</xml>').close()
```

### Web Streams

`SAXStream` is a `WritableStream` of strings or bytes. It takes the same
arguments and has the same handlers as the parser.

```js
import { SAXStream } from 'sax'

const stream = new SAXStream(true)
stream.onopentag = tag => console.log(tag.name)

const response = await fetch('https://example.com/feed.xml')
await response.body.pipeTo(stream)
```

If you set `onerror`, then the stream continues after an error. If you do
not, or if the handler throws, then the stream fails, and the promise of
`pipeTo()` rejects.

### Iterate over events

`events(source, options)` gives arrays of events, one array for each chunk
of the source. The source can be a string, a `ReadableStream`, or anything
that you can iterate, such as a Node.js stream.

```js
import { events } from 'sax'

const response = await fetch('https://example.com/feed.xml')
for await (const list of events(response.body, {
  strict: true,
  events: ['opentag', 'text'],
})) {
  for (const { type, data } of list) {
    if (type === 'opentag') console.log(data.name)
    else console.log(data)
  }
}
```

The options are the same as for the parser, and also `strict`, and `events`
to choose the events. The fewer events, the faster it is. It throws the
first error, after the events that come before it.

## Arguments

Pass the following arguments to the parser function. All are optional.

`strict` - Boolean. Whether or not to be a jerk. Default: `false`.

`opt` - Object bag of settings regarding string formatting. All default to `false`,
unless noted below.

Settings supported:

- `trim` - Boolean. Whether or not to trim text and comment nodes.
- `normalize` - Boolean. If true, then turn any whitespace into a single
  space.
- `lowercase` - Boolean. If true, then lowercase tag names and attribute names
  in loose mode, rather than uppercasing them.
- `keepCase` - Boolean. If true, then keep the case of tag names and
  attribute names in loose mode. A close tag still closes a tag with the same
  name in another case. Names of attributes that differ only in case are not
  duplicates.
- `xmlns` - Boolean. If true, then namespaces are supported.
- `position` - Boolean. If false, then don't track line/col/position.
  Default: `true`. Without it, parsing is up to about 10% faster, and 3% on
  average in [the benchmarks](./bench/README.md). But `line`, `column` and
  `position` are always 0, and error messages do not say where the error is.
- `locations` - Boolean. If true, then tags and attributes tell where they
  start. See [Locations](#locations). It does nothing with `position: false`. Parsing a
  document with many tags is about 25% slower with it.
- `multipleDocuments` - Boolean. If true, then the input can have more than
  one document, one after another. See [Multiple
  documents](#multiple-documents).
- `strictEntities` - Boolean. If true, only parse [predefined XML
  entities](http://www.w3.org/TR/REC-xml/#sec-predefined-ent)
  (`&amp;`, `&apos;`, `&gt;`, `&lt;`, and `&quot;`).
- `unquotedAttributeValues` - Boolean. If true, then unquoted
  attribute values are allowed. Defaults to `false` when `strict`
  is true, `true` otherwise.
- `maxTagDepth` - Number. The maximum number of tags that can be open at
  the same time. A tag past the limit emits an `error` event, and then
  `write` throws. No limit by default.
- `maxBufferLength` - Number. The maximum number of characters to keep
  between writes, for a token that is not complete. Longer text, CDATA and
  scripts are emitted in parts. For other tokens, it is an error. Default:
  `65536`.
- `noscript` - Boolean. In loose mode, `<script>` tags emit a `script`
  event, and their contents are not read as XML. If true, then they are the
  same as other tags.
- `unparsedEntities` - Boolean. If true, then parse the value of each
  entity as XML, so that it can contain tags and other entities. This does
  not apply to the predefined XML entities.
- `maxEntityCount` - Number. The maximum number of entities to parse in a
  document, including entities inside other entities. Only used with
  `unparsedEntities`. An entity past the limit emits an `error` event, and
  then `write` throws. Default: `512`.
- `maxEntityDepth` - Number. The maximum depth of entities inside other
  entities. Only used with `unparsedEntities`. An entity past the limit
  emits an `error` event, and then `write` throws. Default: `4`.

## Methods

`write` - Read the next part of the document, a string or a `Uint8Array`.
You don't have to do this all at once. You can keep writing as much as you
want. Bytes can be UTF-8 or UTF-16, or have the encoding that the XML
declaration names, such as `<?xml version="1.0" encoding="ISO-8859-1"?>`, if
[`TextDecoder`](https://developer.mozilla.org/en-US/docs/Web/API/Encoding_API/Encodings)
knows it. Strings are already decoded, so the declaration does not change
them.

`close` - Close the stream. Once closed, no more data may be written until
it is done processing the buffer, which is signaled by the `end` event.
In strict mode with no `error` handler, it throws if the document is not
complete.

`resume` - To gracefully handle errors, assign a listener to the `error`
event. Then, when the error is taken care of, you can call `resume` to
continue parsing. Otherwise, the parser will not continue while in an error
state.

## Members

At all times, the parser object will have the following members:

`line`, `column`, `position` - Indications of the position in the XML
document where the parser currently is looking.

`startTagPosition` - Indicates the position where the current tag starts.

`tokenStart` - With the `locations` option, the location of the `<` of the
current tag, comment, or other thing that starts with one.

`encoding` - The encoding of the input, if it is bytes, or `null`.

`closed` - Boolean indicating whether or not the parser can be written to.
If it's `true`, then wait for the `ready` event to write again.

`strict` - Boolean indicating whether or not the parser is a jerk.

`opt` - Any options passed into the constructor.

`tag` - The current tag being dealt with. For the events of a tag, it is
that tag. For other events, such as `text`, it is the tag that they are in,
or `null` outside the root tag.

`tags` - The tags that are open, from the root tag to the innermost.

And a bunch of other stuff that you probably shouldn't touch.

## Events

All events emit with a single argument. To listen to an event, assign a
function to `on<eventname>`. Functions get executed in the this-context of
the parser object. The list of supported events are also in the exported
`EVENTS` array.

`error` - Indication that something bad happened. The error will be hanging
out on `parser.error`, and must be deleted before parsing can continue. By
listening to this event, you can keep an eye on that kind of stuff. Note:
this happens _much_ more in strict mode. Argument: instance of `Error`.
Its `cause` is an object with the place of the error: `position`, `line`,
`column`, and `char`, the last character that was read. With `position:
false`, there is no `cause`. If a close tag does not match, then `closeTag`
is its name, and `openTag` is the name of the tag that it should close.

`text` - Text node. Argument: string of text.

`doctype` - The `<!DOCTYPE` declaration. Argument: doctype string.

`processinginstruction` - Stuff like `<?xml foo="blerg" ?>`. Argument:
object with `name` and `body` members. Attributes are not parsed, as
processing instructions have implementation dependent semantics.

`sgmldeclaration` - Random SGML declarations. Stuff like `<!ENTITY p>`
would trigger this kind of event. This is a weird thing to support, so it
might go away at some point. SAX isn't intended to be used to parse SGML,
after all.

`opentagstart` - Emitted immediately when the tag name is available,
but before any attributes are encountered. Argument: object with a
`name` field and an empty `attributes` set. Note that this is the
same object that will later be emitted in the `opentag` event.

`opentag` - An opening tag. Argument: object with `name` and `attributes`.
In non-strict mode, tag names are uppercased, unless the `lowercase`
or `keepCase` option is set. If the `xmlns` option is set, then it will contain
namespace binding information on the `ns` member, and will have a
`local`, `prefix`, and `uri` member.

`closetag` - A closing tag. In loose mode, tags are auto-closed if their
parent closes. In strict mode, a close tag that does not match the open tag
is an error. Note that self-closing tags will have `closeTag` emitted
immediately after `openTag`. Argument: tag name. If the document has no
close tag for it, because a parent closed first, then
`parser.tag.isImplicitlyClosed` is `true`.

`attribute` - An attribute node. Argument: object with `name` and `value`.
In non-strict mode, attribute names are uppercased, unless the `lowercase`
or `keepCase` option is set. If the `xmlns` option is set, it will also contain namespace
information.

`comment` - A comment node. Argument: the string of the comment.

`opencdata` - The opening tag of a `<![CDATA[` block.

`cdata` - The text of a `<![CDATA[` block. Since `<![CDATA[` blocks can get
quite large, this event may fire multiple times for a single block, if it
is broken up into multiple `write()`s. Argument: the string of random
character data.

`closecdata` - The closing tag (`]]>`) of a `<![CDATA[` block.

`opennamespace` - If the `xmlns` option is set, then this event will
signal the start of a new namespace binding.

`closenamespace` - If the `xmlns` option is set, then this event will
signal the end of a namespace binding.

`end` - Indication that the closed stream has ended.

`ready` - Indication that the stream has reset, and is ready to be written
to.

`script` - In loose mode, the text in a `<script>` tag, unless the
`noscript` option is set. Argument: string.

## Locations

With the `locations` option, a location is an object with `position`, `line`
and `column`. They count the characters before it, so the first is 0.

- `tag.start` - The `<` of the open tag.
- `attribute.start` - The name of the attribute.
- `attribute.valueStart` - The value, after the quote. It is not set if the
  attribute has no value.
- `parser.tokenStart` - The `<` of the current token. In `onclosetag`, it is
  that of the close tag.

```js
const p = parser(true, { locations: true })
p.onattribute = ({ name, start }) => {
  console.log(`${name} is at ${start.line + 1}:${start.column + 1}`)
}
p.write('<root\n  foo="one"/>').close() // foo is at 2:3
```

Without the `xmlns` option, `tag.attributes` has only strings. Then the
locations of attributes are only in the `attribute` event.

## Multiple documents

With the `multipleDocuments` option, a stream can have many documents, one
after another. After a root tag closes, the next root tag, `<!DOCTYPE>` or
`<?xml ?>` starts a new document. In strict mode, the rules apply to each
document.

```js
const p = parser(true, { multipleDocuments: true })
p.onclosetag = () => {
  if (p.tags.length === 0) console.log('a document ended')
}
p.write('<?xml version="1.0"?><a/>\n<?xml version="1.0"?><b/>').close()
```

The `end` event comes one time, after `close()`. The position and
`parser.ENTITIES` continue through all the documents. If the input is bytes,
then all the documents must have the same encoding.

## Reporting Problems

It's best to write a failing test if you find an issue. I will always
accept pull requests with failing tests if they demonstrate intended
behavior, but it is very hard to figure out what issue you're describing
without a test. Writing a test is also the best way for you yourself
to figure out if you really understand the issue you think you have with
sax-js.

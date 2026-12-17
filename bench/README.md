# Benchmarks

Run `npm install` in the root folder first.

```
npm install --ignore-scripts
(cd node_modules/node-expat && npx node-gyp rebuild)
npm run bench     # compares parsers
npm run dispatch  # compares ways to deliver events and chunks
```

Options: `node run.ts --chunk=1024 --only=sax,saxes --input=feed,svg`

Each parser runs in its own process, and runs all the documents in turn. Before the timing, its output is compared with sax 1.8. The mean gives each document the same weight.

## Results

MB/s, more is better. Node 26.5.0 on macOS, strings in chunks of 64 KB, strict mode. Your numbers will differ. Compare the rows, not the values.

|                      | feed | svg | article | soap | entities | cjk   | mixed | mean |
| -------------------- | ---- | --- | ------- | ---- | -------- | ----- | ----- | ---- |
| sax v2               | 236  | 277 | 3450    | 289  | 134      | 564   | 891   | 319  |
| sax v2, no position  | 258  | 286 | 3756    | 290  | 137      | 585   | 937   | 331  |
| sax 1.8              | 40   | 45  | 146     | 39   | 37       | 86    | 87    | 54   |
| sax 1.8, no position | 43   | 50  | 199     | 43   | 41       | 95    | 100   | 60   |
| saxes                | 129  | 116 | 311     | 121  | 92       | 270   | 246   | 151  |
| saxes, no position   | 127  | 119 | 311     | 120  | 93       | 264   | 247   | 151  |
| easysax              | 239  | 298 | 1437    | 290  | 79       | error | 1082  | -    |

easysax does not track the position, and does not check that close tags match, unless `strict` is set. It also does not normalize line ends, or white space in attributes, as XML requires. That costs sax 3% to 10% on most of these documents. It does not accept tag names that are not ASCII, so it fails on `cjk`.

### The cost of `position`

By default, sax counts lines, so that errors can say where they are. With `position: false` it does not. The gain depends on the document:

- `article`, `feed` and `mixed`: 2% to 9%. They have many line breaks, or little markup for their size.
- `svg`, `soap`, `entities` and `cjk`: less than 5%, often nothing.

sax only counts lines when it needs them, or after each 1 MB of input. These documents are 2 MB to 5 MB. A longer one can gain a little more.

Turn it off if you parse documents that you trust to be correct, and need the speed. Otherwise leave it on: without it, an error message has no line, column or character.

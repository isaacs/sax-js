// Bundle the files that tshy made into one file for each module type.
const output = format => ({
  file: `dist/${format}/index.min.js`,
  format,
  exports: 'named',
  minify: true,
  sourcemap: true,
})

export default {
  input: 'dist/esm/index.js',
  output: [output('esm'), output('commonjs')],
}

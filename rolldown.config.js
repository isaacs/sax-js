const output = format => ({
  file: `dist/${format}/index.min.js`,
  format,
  exports: 'named',
  minify: true,
  sourcemap: true,
})

export default {
  input: 'src/index.ts',
  output: [output('esm'), output('commonjs')],
}

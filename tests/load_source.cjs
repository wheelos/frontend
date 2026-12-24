// Load a frontend source module with the production Babel settings and local mocks.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const babel = require('@babel/core');

const root = path.resolve(__dirname, '..');
module.exports = function load(source, mocks = {}) {
  const filename = path.join(root, 'src', source);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, configFile: path.join(root, '.babelrc.js'),
  });
  const target = new Module(filename, module);
  target.filename = filename;
  target.paths = Module._nodeModulePaths(root);
  target.require = (id) => mocks[id] || require(id);
  target._compile(code, filename);
  return target.exports;
};

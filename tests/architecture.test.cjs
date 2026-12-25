const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../src');
const files = fs
  .readdirSync(root, { recursive: true })
  .filter((file) => /\.[jt]sx?$/.test(file))
  .map((file) => file.split(path.sep).join('/'));
const graph = new Map(files.map((file) => [file, []]));

function resolve(from, specifier) {
  const base = specifier.startsWith('@/')
    ? specifier.slice(2)
    : path.posix.join(path.posix.dirname(from), specifier);
  return [base, base + '/index']
    .flatMap((name) => ['.ts', '.tsx', '.js', '.jsx'].map((ext) => name + ext))
    .find((name) => graph.has(name));
}

// Keep type imports in the graph. A UI type exported by a page is still a reverse dependency.
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  for (const { fileName: id } of ts.preProcessFile(source, true, true).importedFiles) {
    if (!id.startsWith('.') && !id.startsWith('@/')) {
      graph.get(file).push(id);
      continue;
    }
    if (/\.(css|svg|png|jpe?g|gif|woff2?)$/.test(id)) continue;
    const target = resolve(file, id);
    assert.ok(target, file + ' cannot resolve ' + id);
    graph.get(file).push(target);
  }
}

test('source modules have no import cycles, including types', () => {
  const visited = new Set();
  function visit(file, chain) {
    if (visited.has(file) || !graph.has(file)) return;
    assert.ok(!chain.includes(file), [...chain, file].join(' -> '));
    for (const next of graph.get(file)) visit(next, [...chain, file]);
    visited.add(file);
  }
  for (const file of files) visit(file, []);
  console.log('Checked', visited.size, 'source modules');
});

test('routes compose features, services and server code stay independent of UI', () => {
  for (const [from, targets] of graph) {
    for (const to of targets) {
      const edge = from + ' -> ' + to;
      if (!from.startsWith('app/')) assert.ok(!to.startsWith('app/'), edge);
      if (to.startsWith('server/')) assert.match(from, /^(server|app\/api)\//, edge);
      if (from.startsWith('components/')) assert.ok(!to.startsWith('features/'), edge);
      if (/^(types|queries|services|server|app\/api)\//.test(from)) {
        assert.doesNotMatch(
          to,
          /^(components|features|hooks|antd|@ant-design|react|react-dom)(\/|$)/,
          edge
        );
      }
      if (/^(server|app\/api)\//.test(from)) assert.doesNotMatch(to, /^(services|queries)\//, edge);
    }
  }
});

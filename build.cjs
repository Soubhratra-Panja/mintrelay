'use strict';
const fs = require('node:fs'),
  M = require('./ledger'),
  K = require('./kit'),
  A = require('./art');
const read = (n) => fs.readFileSync(n, 'utf8');
async function main() {
  fs.mkdirSync('build', { recursive: true });
  let html = read('index.html')
    .replace(/\?v=\d+(?=")/g, '')
    .replaceAll('mark.svg', 'data:image/svg+xml;base64,' + fs.readFileSync('mark.svg').toString('base64'))
    .replace(
      /<link rel="stylesheet" href="style.css"\s*\/?>/,
      () => '<style>' + read('style.css') + '</style>',
    );
  html = html.replace(
    /<script src="([a-z]+.js)"><\/script>/g,
    (_, file) => '<script>\n' + read(file) + '\n</script>',
  );
  if (html.includes('<script src=') || html.includes('href="style.css"'))
    throw Error('Offline build incomplete');
  fs.writeFileSync('build/MintRelay.html', html);
  const c = M.example(),
    net = await M.network(c);
  await net.queue({ type: 'pay', from: 1, to: 2, amount: '100000000', delay: 2 });
  await net.advance('partition');
  await net.advance('rival');
  await net.advance();
  await net.advance();
  await net.audit();
  const files = K.files(c, net.proof());
  files['concept.svg'] = A.coin(c);
  fs.writeFileSync('build/HLX-client-kit.zip', new Uint8Array(await K.zip(files).arrayBuffer()));
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

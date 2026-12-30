'use strict';
function MintKit(M, source) {
  const pretty = (o) => JSON.stringify(o, null, 2) + '\n';
  const pkg = {
    name: 'client-token-sandbox',
    private: true,
    version: '1.0.0',
    scripts: { test: 'node check.cjs' },
    overrides: { tmp: '0.2.7', ws: '8.23.4' },
    devDependencies: {
      '@ethereumjs/util': '10.1.1',
      '@ethereumjs/vm': '10.1.1',
      '@openzeppelin/contracts': '5.6.1',
      ethers: '6.16.0',
      solc: '0.8.35',
    },
  };
  function contract(input) {
    const c = M.validate(input),
      n = c.accounts.length,
      a = M.allocation(c);
    return `// SPDX-License-Identifier: MIT
// Generated test artifact. Fixed supply, no administrator or later mint.
// Constructor order follows allocations.json. Use a local VM for review.
pragma solidity 0.8.35;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract ClientToken is ERC20 {
    error DuplicateRecipient();
    error InvalidRecipient();

    constructor(address[${n}] memory recipients) ERC20("${c.name}", "${c.symbol}") {
        for (uint256 i = 0; i < ${n}; ++i) {
            if (recipients[i] == address(0)) revert InvalidRecipient();
            for (uint256 j = 0; j < i; ++j) {
                if (recipients[j] == recipients[i]) revert DuplicateRecipient();
            }
        }
${a.map((v, i) => '        _mint(recipients[' + i + '], ' + v + '); // ' + c.accounts[i].name).join('\n')}
        assert(totalSupply() == ${M.units(c.supply, c.decimals)});
    }

    function decimals() public pure override returns (uint8) {
        return ${c.decimals};
    }
}
`;
  }
  // Self-contained runner written into exported packages. No RPC or funded account.
  async function evmCheck(source, expected) {
    const assert = require('node:assert/strict'),
      fs = require('node:fs'),
      path = require('node:path');
    const solc = require('solc'),
      { createVM } = require('@ethereumjs/vm'),
      { createAddressFromBigInt, hexToBytes } = require('@ethereumjs/util'),
      { Interface, hexlify } = require('ethers');
    const input = {
      language: 'Solidity',
      sources: { 'ClientToken.sol': { content: source } },
      settings: {
        evmVersion: 'shanghai',
        optimizer: { enabled: true, runs: 200 },
        outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
      },
    };
    const output = JSON.parse(
      solc.compile(JSON.stringify(input), {
        import: (id) => {
          if (!/^@openzeppelin\/contracts\/[A-Za-z0-9_/-]+\.sol$/.test(id))
            return { error: 'Unknown dependency' };
          return { contents: fs.readFileSync(require.resolve(id), 'utf8') };
        },
      }),
    );
    const errors = (output.errors || []).filter((e) => e.severity === 'error');
    assert.equal(errors.length, 0, errors.map((e) => e.formattedMessage).join('\n'));
    const token = output.contracts['ClientToken.sol'].ClientToken,
      iface = new Interface(token.abi),
      vm = await createVM();
    const actors = expected.recipients.map((_, i) => createAddressFromBigInt(BigInt(20000 + i))),
      recipients = actors.map((a) => a.toString());
    const deploy = (addresses) =>
      vm.evm.runCall({
        caller: createAddressFromBigInt(30000n),
        data: hexToBytes('0x' + token.evm.bytecode.object + iface.encodeDeploy([addresses]).slice(2)),
        gasLimit: 12000000n,
      });
    const invalid = recipients.slice();
    invalid[0] = invalid[1];
    assert.ok((await deploy(invalid)).execResult.exceptionError, 'Duplicate recipient must fail');
    invalid[0] = createAddressFromBigInt(0n).toString();
    assert.ok((await deploy(invalid)).execResult.exceptionError, 'Zero recipient must fail');
    const created = await deploy(recipients);
    assert.ok(!created.execResult.exceptionError, created.execResult.exceptionError?.error);
    const invoke = async (name, args = [], who = 0, fail = false) => {
      const res = await vm.evm.runCall({
        caller: actors[who],
        to: created.createdAddress,
        data: hexToBytes(iface.encodeFunctionData(name, args)),
        gasLimit: 5000000n,
      });
      if (fail) {
        assert.ok(res.execResult.exceptionError, 'Expected transaction rejection');
        return;
      }
      assert.ok(!res.execResult.exceptionError, res.execResult.exceptionError?.error);
      return iface.decodeFunctionResult(name, hexlify(res.execResult.returnValue))[0];
    };
    assert.equal(await invoke('name'), expected.name);
    assert.equal(await invoke('symbol'), expected.symbol);
    assert.equal(await invoke('decimals'), BigInt(expected.decimals));
    const total = BigInt(expected.total);
    assert.equal(await invoke('totalSupply'), total);
    for (let i = 0; i < actors.length; i++)
      assert.equal(await invoke('balanceOf', [recipients[i]]), BigInt(expected.recipients[i].units));
    await invoke('transfer', [recipients[1], total + 1n], 0, true);
    await invoke('transfer', [recipients[1], 1n]);
    assert.equal(await invoke('balanceOf', [recipients[1]]), BigInt(expected.recipients[1].units) + 1n);
    await invoke('approve', [recipients[0], 1n], 1);
    await invoke('transferFrom', [recipients[1], recipients[0], 1n]);
    assert.equal(await invoke('allowance', [recipients[1], recipients[0]]), 0n);
    await invoke('transferFrom', [recipients[1], recipients[0], 1n], 0, true);
    assert.equal(await invoke('balanceOf', [recipients[0]]), BigInt(expected.recipients[0].units));
    assert.equal(await invoke('totalSupply'), total);
    assert.ok(!token.abi.some((f) => ['mint', 'owner', 'pause', 'upgradeTo'].includes(f.name)));
    return {
      symbol: expected.symbol,
      accounts: actors.length,
      bytecodeBytes: token.evm.bytecode.object.length / 2,
    };
  }
  function allocations(input) {
    const c = M.validate(input),
      amounts = M.allocation(c);
    return {
      name: c.name,
      symbol: c.symbol,
      decimals: c.decimals,
      total: String(M.units(c.supply, c.decimals)),
      recipients: c.accounts.map(({ name, share }, i) => ({ index: i, name, share, units: amounts[i] })),
    };
  }
  function files(input, proof) {
    const c = M.validate(input),
      a = allocations(c);
    const info = `# ${c.name} (${c.symbol})

This review kit contains two separate implementations. Nothing has been issued on a public network. The example has no monetary value. No real accounts, signing keys or addresses are included.

## Native coin lab

Run with Node.js 24. From this folder run **node run.cjs** to create a new local chain and exercise payment, split vote, finalization and proof verification. Every run generates fresh temporary local identities. The validator processes are simulated in one runtime.

The first account receives native fees. The native chain starts with ${c.validators} validators, a quorum of ${M.quorum(c.validators)} and a fee of ${c.fee} basis points. A block containing a pending transfer reserves its entire amount until the requested release height. Only finalized blocks advance that height.

${proof ? 'Run **node verify.cjs proof.json** to verify the exported public-key history. The proof is a snapshot, not a backup of the signing keys. Verify its genesis identifier against an independently recorded one.' : 'No past session was included. Run the local demo to generate a new example proof.'}

## Fixed-supply ERC-20

For local review, enter the **erc20** directory, run **npm install --ignore-scripts** and **npm test** on Node.js 24. The test compiles ClientToken.sol with Solidity 0.8.35 and OpenZeppelin Contracts 5.6.1, then exercises it in a disposable Ethereum VM. It uses test addresses generated in the runner.

The constructor takes an array of ${c.accounts.length} distinct nonzero recipient addresses in the order below. There is no public mint, owner, fee vote or lock logic in the ERC-20 version. Addresses are intentionally supplied only at construction. Review the mapping independently. No deployment script is included.

| Index | Account | Share | Base units |
| --- | --- | ---: | ---: |
${a.recipients.map((r) => '| ' + r.index + ' | ' + r.name + ' | ' + r.share + '% | ' + r.units + ' |').join('\n')}

Whole base units are rounded down for all except the final recipient, who receives the exact remainder. This prototype has no independent security audit. Use it only for local development and demonstration.
`;
    const list = {
      'README.md': info,
      'coin.json': pretty(c),
      'ledger.cjs': "'use strict';\n" + source + '\nmodule.exports=MintLedger();\n',
      'run.cjs': `const M=require('./ledger.cjs'),fs=require('node:fs');
(async()=>{
 const n=await M.network(require('./coin.json'));
 await n.queue({type:'pay',from:0,to:1,amount:'1',delay:1});
 const split=await n.advance('partition');
 if(split.finalized)throw Error('A split group reached quorum');
 await n.advance('rival');await n.advance();
 const audit=await n.audit();
 console.log('Verified',audit);
 fs.writeFileSync('demo-proof.json',JSON.stringify(n.proof(),null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
`,
      'verify.cjs': `const fs=require('node:fs'),M=require('./ledger.cjs');
const proof=JSON.parse(fs.readFileSync(process.argv[2]||'proof.json','utf8'));
M.audit(proof,process.argv[3]).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
`,
      'erc20/package.json': pretty(pkg),
      'erc20/ClientToken.sol': contract(c),
      'erc20/allocations.json': pretty(a),
      'erc20/check.cjs':
        "'use strict';\n" +
        evmCheck.toString() +
        "\nevmCheck(require('node:fs').readFileSync(__dirname+'/ClientToken.sol','utf8'),require('./allocations.json')).then(console.log).catch(e=>{console.error(e);process.exitCode=1});\n",
    };
    if (proof) {
      if (JSON.stringify(proof.genesis.config) !== JSON.stringify(c))
        throw Error('Session and client settings differ.');
      list['proof.json'] = pretty(proof);
    }
    return list;
  }
  // Uncompressed ZIP records with a fixed timestamp for repeatable exports.
  function zip(files) {
    const text = new TextEncoder(),
      chunks = [],
      dir = [];
    let offset = 0,
      dirSize = 0;
    for (const [name, contents] of Object.entries(files)) {
      const path = text.encode(name),
        data = text.encode(contents);
      let crc = -1;
      for (const v of data) {
        crc ^= v;
        for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      crc = ~crc;
      const h = new Uint8Array(30),
        a = new DataView(h.buffer);
      a.setUint32(0, 0x04034b50, true);
      a.setUint16(4, 20, true);
      a.setUint16(6, 2048, true);
      a.setUint16(12, 33, true);
      a.setUint32(14, crc, true);
      a.setUint32(18, data.length, true);
      a.setUint32(22, data.length, true);
      a.setUint16(26, path.length, true);
      const d = new Uint8Array(46),
        v = new DataView(d.buffer);
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(4, 20, true);
      d.set(h.subarray(4), 6);
      v.setUint32(42, offset, true);
      chunks.push(h, path, data);
      dir.push(d, path);
      offset += h.length + path.length + data.length;
      dirSize += d.length + path.length;
    }
    const end = new Uint8Array(22),
      e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, dir.length / 2, true);
    e.setUint16(10, dir.length / 2, true);
    e.setUint32(12, dirSize, true);
    e.setUint32(16, offset, true);
    return new Blob([...chunks, ...dir, end], { type: 'application/zip' });
  }
  return { contract, allocations, files, zip, evmCheck, pkg };
}
if (typeof module === 'object' && module.exports)
  module.exports = MintKit(
    require('./ledger'),
    require('node:fs')
      .readFileSync(__dirname + '/ledger.js', 'utf8')
      .split('if(typeof module')[0]
      .split('if (typeof module')[0],
  );

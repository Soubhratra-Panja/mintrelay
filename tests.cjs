'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const M = require('./ledger'),
  K = require('./kit'),
  example = M.example();
const net = (v) => M.network({ ...example, validators: v || 7 });
const pay = (delay = 0, amount = '100000000') => ({ type: 'pay', from: 1, to: 2, amount, delay });
const proposal = { type: 'propose', from: 2, rate: 45 };
async function settle(n, tx) {
  await n.queue(tx);
  await n.advance();
}
test('parse exact decimal quantities up to 18 decimals', () => {
  for (const v of ['100', '12.000004', '0.000001']) assert.equal(M.show(M.units(v, 6), 6), v);
  assert.equal(M.units('0.000000000000000001', 18), 1n);
  for (const x of ['0', '00.3', '-2', '2e2', '2.0001', ' 3', '1,200']) assert.throws(() => M.units(x, 3));
});
test('preserve total with integer rounding, extremes and arbitrary shares', () => {
  for (let n = 1; n < 100; n++) {
    const c = M.validate({
      ...example,
      supply: '101',
      decimals: 0,
      accounts: [
        { name: 'One', share: n },
        { name: 'Two', share: 100 - n },
      ],
    });
    const quantities = M.allocation(c);
    assert.equal(
      quantities.reduce((sum, x) => sum + BigInt(x), 0n),
      101n,
    );
  }
  assert.throws(() => M.validate({ ...example, supply: '1', decimals: 0 }), /Increase/);
  assert.deepEqual(M.allocation({ ...example, decimals: 0, supply: '11' }), ['4', '3', '1', '3']);
});
test('strict client brief including aliases and percent conversion', () => {
  const c = M.parseBrief(
    'Coin: River; Ticker: rvr; Supply: 12,000; Precision: 3; Validators: 4; Fee: 0.07%; Theme: ice; Split: Founders 10%, Users 90%',
    {},
    true,
  );
  assert.equal(c.symbol, 'RVR');
  assert.equal(c.fee, 7);
  assert.equal(c.accounts[1].share, 90);
  for (const text of [
    'Bad: field',
    'name: first; coin: second',
    'split: Dev 70%, Group 40%',
    'supply: 9,1',
    'fee: 4%',
    'fee: 0.008%',
    'name: a!',
  ])
    assert.throws(() => M.parseBrief(text));
  assert.throws(() => M.parseBrief('name: Coin', {}, true), /Include/);
});
test('reject invalid names, votes, precision and allocations', () => {
  for (const patch of [
    { name: 'Name";' },
    { symbol: 'ETH$' },
    { name: '<script>' },
    { decimals: 19 },
    { fee: 201 },
    { validators: 5 },
    { supply: '0' },
    {
      accounts: [
        { name: 'A', share: 33 },
        { name: 'a', share: 67 },
      ],
    },
  ])
    assert.throws(() => M.validate({ ...example, ...patch }));
});
test('fresh network IDs, independent identities and public-only proof', async () => {
  const a = await net(),
    b = await net();
  assert.notEqual(a.id, b.id);
  assert.equal(a.proof().genesis.validators.length, 7);
  assert.ok(!JSON.stringify(a.proof()).includes('private'));
  await assert.rejects(M.audit(b.proof(), a.id), /Unexpected network/);
});
test('all three validator sets retain pending payments under loss of quorum', async () => {
  for (const size of [4, 7, 10]) {
    const n = await net(size),
      q = M.quorum(size);
    await n.queue(pay());
    const split = await n.advance('partition');
    assert.equal(split.finalized, null);
    assert.equal(n.snapshot().pending.length, 1);
    for (let i = 0; i <= size - q; i++) await n.online(i, false);
    assert.equal((await n.advance()).finalized, null);
    await n.online(0, true);
    const success = await n.advance();
    assert.ok(success.finalized);
    assert.equal(n.proof().blocks[0].votes.length, q);
    assert.equal(n.snapshot().pending.length, 0);
    assert.equal((await n.audit()).state.height, 1);
  }
});
test('rivals share a parent and disjoint voters, one candidate finalizes', async () => {
  const n = await net();
  await n.queue(pay());
  let r = await n.advance('rival');
  assert.equal(r.candidates.length, 2);
  assert.equal(r.candidates[0].voters.length, 5);
  assert.equal(r.candidates[1].voters.length, 2);
  assert.equal(new Set(r.candidates.flatMap((b) => b.voters)).size, 7);
  assert.equal(r.finalized, r.candidates[0].hash);
  assert.ok(n.snapshot().nodes.every((v) => v.head === r.finalized));
  assert.equal(n.proof().blocks.length, 1);
});
test('minority stays behind while offline then catches up from finalized history', async () => {
  const n = await net();
  await n.online(4, false);
  for (let i = 0; i < 4; i++) await settle(n, pay(i));
  assert.equal(n.snapshot().nodes[4].height, 0);
  await n.online(4, true);
  assert.ok(n.snapshot().nodes.every((v) => v.height === 4 && v.head === n.snapshot().head));
});
test('fee collection, delayed settlement and stalled blocks', async () => {
  const n = await net(),
    base = n.snapshot().state.balances.map(BigInt);
  await settle(n, pay(2));
  let s = n.snapshot().state;
  assert.equal(BigInt(s.balances[0]), base[0] + 150000n);
  assert.equal(BigInt(s.balances[1]), base[1] - 100150000n);
  assert.equal(BigInt(s.balances[2]), base[2]);
  assert.equal(s.locks.length, 1);
  await n.advance('partition');
  await n.advance();
  assert.equal(n.snapshot().state.locks.length, 1);
  await n.advance();
  s = (await n.audit()).state;
  assert.equal(BigInt(s.balances[2]), base[2] + 100000000n);
  assert.deepEqual(s.locks, []);
});
test('queue checks the projected balance and sequential nonces', async () => {
  const n = await net();
  await n.queue(pay(0, '200000000000'));
  await assert.rejects(n.queue(pay(0, '150000000000')), /Insufficient/);
  await n.queue(pay());
  assert.deepEqual(
    n.snapshot().pending.map((i) => i.tx.nonce),
    [1, 2],
  );
  n.clear();
  await settle(n, pay());
  assert.equal((await n.audit()).state.nonces[1], 1);
});
test('reject invalid payloads and phantom accounts', async () => {
  const n = await net();
  for (const tx of [
    { ...pay(), to: 1 },
    pay(-1),
    pay(0, '0'),
    pay(0, '4.5'),
    { ...pay(), from: 99 },
    { ...pay(), note: 'extraneous' },
    { type: 'vote', from: 0, id: 'none', approve: true },
    { type: 'free', from: 0 },
  ])
    await assert.rejects(n.queue(tx));
  assert.equal(n.snapshot().pending.length, 0);
});
test('weighted votes use a snapshot and reject repeated ballots', async () => {
  const n = await net();
  await settle(n, proposal);
  const poll = n.snapshot().state.poll;
  const yes = { type: 'vote', from: 0, id: poll.id, approve: true };
  await settle(n, { ...pay(0, '200000000000'), from: 0 });
  assert.deepEqual(n.snapshot().state.poll.weights, poll.weights);
  await n.queue(yes);
  await assert.rejects(n.queue(yes), /once/);
  await n.queue({ ...yes, from: 1 });
  await n.advance();
  const s = (await n.audit()).state;
  assert.equal(s.fee, 45);
  assert.equal(s.outcome, 'accepted');
  assert.equal(s.poll, null);
});
test('rejection and expiry leave fees unchanged', async () => {
  const n = await net();
  await settle(n, proposal);
  await settle(n, { type: 'vote', from: 0, id: '2-1', approve: false });
  assert.equal(n.snapshot().state.outcome, 'rejected');
  await settle(n, proposal);
  for (let i = 0; i < 11; i++) await n.advance();
  assert.equal(n.snapshot().state.outcome, 'expired');
  assert.equal(n.snapshot().state.fee, 15);
});
test('replay flags altered records, missing signatures, duplicated votes or a wrong tip', async () => {
  const n = await net();
  await settle(n, pay());
  await n.advance();
  for (const fn of [
    (p) => p.blocks.reverse(),
    (p) => p.blocks[0].votes.pop() && p.blocks[0].votes.splice(0, 4),
    (p) => (p.blocks[0].votes[2] = p.blocks[0].votes[0]),
    (p) => (p.blocks[0].header.transactions[0].tx.amount = '8'),
    (p) => (p.tip = '123'),
    (p) => (p.genesis.config.name = 'Other'),
    (p) => (p.blocks[0].votes[1].signature = '00'.repeat(64)),
    (p) => (p.blocks[0].seal = '00'.repeat(64)),
  ]) {
    const copy = n.proof();
    fn(copy);
    await assert.rejects(M.audit(copy, n.id));
  }
  assert.equal((await n.audit()).state.height, 2);
});
test('export kit includes constructor mapping and excludes unrelated proof', async () => {
  const n = await net(),
    files = K.files(example, n.proof());
  assert.equal(JSON.parse(files['erc20/allocations.json']).recipients[0].name, 'Treasury');
  assert.ok(!files['erc20/ClientToken.sol'].includes('function mint'));
  assert.throws(() => K.files({ ...example, fee: 50 }, n.proof()));
  assert.ok(!K.files(example)['proof.json']);
  assert.ok((await K.zip(files).arrayBuffer()).byteLength > 12000);
});

'use strict';
// This module is also included, unchanged, in downloaded client projects.
function MintLedger() {
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const integer = (x, min, max, label) => {
    check(
      Number.isSafeInteger(x) && x >= min && x <= max,
      label + ' must be a whole number from ' + min + ' to ' + max + '.',
    );
    return x;
  };
  const example = () => ({
    name: 'Helio Credits',
    symbol: 'HLX',
    supply: '1000000',
    decimals: 6,
    validators: 7,
    fee: 15,
    theme: 'gold',
    accounts: [
      { name: 'Treasury', share: 45 },
      { name: 'Community', share: 30 },
      { name: 'Builders', share: 15 },
      { name: 'Partners', share: 10 },
    ],
  });
  function units(raw, precision) {
    check(
      typeof raw === 'string' && raw.length <= 48 && /^(0|[1-9]\d*)(\.\d+)?$/.test(raw),
      'Enter an unsigned amount without commas or exponents.',
    );
    const [a, b = ''] = raw.split('.');
    check(b.length <= precision, 'This coin supports ' + precision + ' decimal places.');
    const result = BigInt(a + b.padEnd(precision, '0'));
    check(result > 0n, 'Amount must be greater than zero.');
    return result;
  }
  function show(n, precision, group = false) {
    const s = BigInt(n)
      .toString()
      .padStart(precision + 1, '0');
    let a = s.slice(0, s.length - precision),
      b = s.slice(s.length - precision).replace(/0+$/, '');
    if (group) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return a + (b ? '.' + b : '');
  }
  function allocation(c) {
    let left = units(c.supply, c.decimals),
      total = left;
    return c.accounts.map((f, i) => {
      const n = i === c.accounts.length - 1 ? left : (total * BigInt(f.share)) / 100n;
      left -= n;
      return n.toString();
    });
  }
  function validate(raw) {
    check(raw && typeof raw === 'object', 'Missing coin configuration.');
    const label = (s, k) => {
      check(
        typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/.test(s) && s === s.trim(),
        k + ' needs 1–32 letters, digits, spaces, dots, dashes or underscores.',
      );
      return s;
    };
    const name = label(raw.name, 'Coin name');
    check(
      typeof raw.symbol === 'string' && /^[A-Z][A-Z0-9]{1,7}$/.test(raw.symbol),
      'Use 2–8 uppercase letters or digits, starting with a letter.',
    );
    const decimals = integer(raw.decimals, 0, 18, 'Precision');
    check(
      typeof raw.supply === 'string' && /^[1-9]\d{0,26}$/.test(raw.supply),
      'Supply must be a positive whole number up to 27 digits.',
    );
    check([4, 7, 10].includes(raw.validators), 'Choose 4, 7 or 10 validators.');
    integer(raw.fee, 0, 200, 'Fee in basis points');
    check(['gold', 'ice', 'coral', 'jade'].includes(raw.theme), 'Choose a known coin finish.');
    check(
      Array.isArray(raw.accounts) && raw.accounts.length >= 2 && raw.accounts.length <= 8,
      'Use 2–8 accounts.',
    );
    const accounts = raw.accounts.map((f) => ({
      name: label(f.name, 'Account name'),
      share: integer(f.share, 1, 99, 'Share'),
    }));
    check(
      new Set(accounts.map((f) => f.name.toLowerCase())).size === accounts.length,
      'Account names must be distinct.',
    );
    check(accounts.reduce((n, f) => n + f.share, 0) === 100, 'Allocation shares must total 100%.');
    const c = {
      name,
      symbol: raw.symbol,
      supply: raw.supply,
      decimals,
      validators: raw.validators,
      fee: raw.fee,
      theme: raw.theme,
      accounts,
    };
    check(
      allocation(c).every((n) => BigInt(n) > 0n),
      'Increase the supply or precision so every share has at least one base unit.',
    );
    return c;
  }
  // Strict, local grammar. Parse only explicitly labelled fields.
  function parseBrief(input, base = example(), complete = false) {
    check(typeof input === 'string' && input.length <= 2500, 'Brief too long.');
    const q = structuredClone(base),
      seen = new Set();
    for (const field of input
      .split(/[;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)) {
      const m =
        /^(name|coin|ticker|symbol|supply|decimals|precision|validators|fee|allocation|split|theme)\s*[:=]\s*(.+)$/i.exec(
          field,
        );
      check(m, 'Unknown field. Use the labels in the example.');
      let id = m[1].toLowerCase(),
        v = m[2].trim();
      id = { ticker: 'symbol', coin: 'name', precision: 'decimals', allocation: 'split' }[id] || id;
      check(!seen.has(id), 'Duplicate field ' + id + '.');
      seen.add(id);
      if (id === 'split') {
        q.accounts = v.split(',').map((s) => {
          const a = /^\s*(.+?)\s+(\d+)\s*%\s*$/.exec(s);
          check(a, 'Use account names followed by percentages.');
          return { name: a[1].trim(), share: Number(a[2]) };
        });
      } else if (id === 'supply') {
        check(/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v), 'Enter a whole supply such as 1,000,000.');
        q.supply = v.replaceAll(',', '');
      } else if (id === 'fee') {
        const a = /^(\d+)(?:\.(\d{1,2}))?\s*%$/.exec(v);
        check(a, 'Use a fee like 0.15%.');
        q.fee = Number(a[1]) * 100 + Number((a[2] || '').padEnd(2, '0'));
      } else if (['decimals', 'validators'].includes(id)) {
        check(/^\d+$/.test(v), 'Use whole numbers.');
        q[id] = Number(v);
      } else q[id] = id === 'symbol' ? v.toUpperCase() : id === 'theme' ? v.toLowerCase() : v;
    }
    check(seen.size > 0, 'Paste a labelled brief.');
    if (complete)
      for (const k of ['name', 'symbol', 'supply', 'decimals', 'validators', 'fee', 'theme', 'split'])
        check(seen.has(k), 'Include the ' + (k === 'split' ? 'allocation' : k) + ' field.');
    return validate(q);
  }
  const encode = (x) => new TextEncoder().encode(JSON.stringify(x));
  const hex = (b) => Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join('');
  function bytes(s, len) {
    check(
      typeof s === 'string' && s.length === len * 2 && /^[a-f0-9]+$/.test(s),
      'Invalid proof encoding.',
    );
    return Uint8Array.from(s.match(/../g), (v) => parseInt(v, 16));
  }
  const digest = async (obj) => hex(await crypto.subtle.digest('SHA-256', encode(obj)));
  const curve = { name: 'ECDSA', namedCurve: 'P-256' },
    signing = { name: 'ECDSA', hash: 'SHA-256' };
  async function pair() {
    const k = await crypto.subtle.generateKey(curve, false, ['sign', 'verify']);
    const pub = hex(await crypto.subtle.exportKey('raw', k.publicKey));
    return {
      pub,
      sign: async (obj) => hex(await crypto.subtle.sign(signing, k.privateKey, encode(obj))),
    };
  }
  const importPub = (s) => crypto.subtle.importKey('raw', bytes(s, 65), curve, false, ['verify']);
  async function verifyKey(key, sig, obj) {
    check(
      await crypto.subtle.verify(signing, key, bytes(sig, 64), encode(obj)),
      'Signature verification failed.',
    );
  }
  const quorum = (n) => Math.floor((n * 2) / 3) + 1;
  function initial(c) {
    return {
      height: 0,
      balances: allocation(c),
      nonces: c.accounts.map(() => 0),
      locks: [],
      fee: c.fee,
      poll: null,
      outcome: null,
    };
  }
  function invariant(s, c) {
    const balances = s.balances.map(BigInt);
    check(
      balances.every((n) => n >= 0n),
      'Negative balance.',
    );
    const sum = balances.reduce((n, b) => n + b, 0n) + s.locks.reduce((n, b) => n + BigInt(b.amount), 0n);
    check(sum === units(c.supply, c.decimals), 'Supply mismatch.');
    return sum.toString();
  }
  function startBlock(state) {
    const s = structuredClone(state);
    s.height++;
    s.locks = s.locks.filter((l) => {
      if (l.until > s.height) return true;
      s.balances[l.to] = (BigInt(s.balances[l.to]) + BigInt(l.amount)).toString();
      return false;
    });
    if (s.poll && s.height > s.poll.until) {
      s.outcome = 'expired';
      s.poll = null;
    }
    return s;
  }
  const txFields = { pay: ['to', 'amount', 'delay'], propose: ['rate'], vote: ['approve', 'id'] };
  function exact(x, keys) {
    check(
      x &&
        typeof x === 'object' &&
        !Array.isArray(x) &&
        Object.keys(x).sort().join('|') === keys.slice().sort().join('|'),
      'Unexpected fields.',
    );
  }
  function execute(s, t, c) {
    check(Object.hasOwn(txFields, t.type), 'Unknown transaction type.');
    exact(t, ['from', 'nonce', 'type', ...txFields[t.type]]);
    const from = integer(t.from, 0, c.accounts.length - 1, 'Sender');
    check(t.nonce === s.nonces[from] + 1, 'Unexpected account nonce.');
    if (t.type === 'pay') {
      const to = integer(t.to, 0, c.accounts.length - 1, 'Recipient');
      check(from !== to, 'Choose another recipient.');
      check(
        typeof t.amount === 'string' && /^[1-9]\d{0,45}$/.test(t.amount),
        'Use a positive integer number of base units.',
      );
      const n = BigInt(t.amount),
        fee = (n * BigInt(s.fee)) / 10000n;
      integer(t.delay, 0, 144, 'Lock duration');
      check(BigInt(s.balances[from]) >= n + fee, 'Insufficient available balance including fee.');
      s.balances[from] = (BigInt(s.balances[from]) - n - fee).toString();
      s.balances[0] = (BigInt(s.balances[0]) + fee).toString();
      if (t.delay) s.locks.push({ to, amount: t.amount, until: s.height + t.delay });
      else s.balances[to] = (BigInt(s.balances[to]) + n).toString();
    } else if (t.type === 'propose') {
      integer(t.rate, 0, 200, 'Proposed fee');
      check(!s.poll, 'Finish the open fee vote first.');
      check(s.fee !== t.rate, 'Choose a different fee.');
      check(BigInt(s.balances[from]) > 0n, 'Only a holder can propose a fee.');
      s.poll = {
        id: from + '-' + t.nonce,
        rate: t.rate,
        until: s.height + 10,
        weights: s.balances.slice(),
        ballots: c.accounts.map(() => null),
      };
      s.outcome = null;
    } else {
      const v = s.poll;
      check(v && v.id === t.id, 'No matching open proposal.');
      check(
        typeof t.approve === 'boolean' && v.ballots[from] === null,
        'A holder may vote once per proposal.',
      );
      check(BigInt(v.weights[from]) > 0n, 'This account has no voting weight.');
      v.ballots[from] = t.approve;
      let yes = 0n,
        no = 0n,
        total = 0n;
      v.weights.forEach((w, j) => {
        total += BigInt(w);
        if (v.ballots[j] === true) yes += BigInt(w);
        if (v.ballots[j] === false) no += BigInt(w);
      });
      if (yes * 3n >= total * 2n) {
        s.fee = v.rate;
        s.poll = null;
        s.outcome = 'accepted';
      } else if (no * 3n > total) {
        s.poll = null;
        s.outcome = 'rejected';
      }
    }
    s.nonces[from]++;
    invariant(s, c);
  }
  const txMessage = (id, t) => ['mintrelay:tx:1', id, t];
  const voteMessage = (id, hash) => ['mintrelay:commit:1', id, hash];
  async function replay(prev, items, ctx) {
    const { config: c } = ctx.genesis,
      s = startBlock(prev);
    check(Array.isArray(items) && items.length <= 32, 'Block limit is 32 transactions.');
    for (const item of items) {
      exact(item, ['tx', 'signature']);
      const i = integer(item.tx.from, 0, c.accounts.length - 1, 'Signer');
      await verifyKey(ctx.holders[i], item.signature, txMessage(ctx.id, item.tx));
      execute(s, item.tx, c);
    }
    invariant(s, c);
    return s;
  }
  async function context(genesis) {
    exact(genesis, ['version', 'config', 'accounts', 'validators']);
    check(genesis.version === 1, 'Unknown network version.');
    const c = validate(genesis.config);
    check(JSON.stringify(c) === JSON.stringify(genesis.config), 'Unexpected genesis configuration.');
    const a = genesis.accounts,
      v = genesis.validators;
    check(
      Array.isArray(a) &&
        Array.isArray(v) &&
        a.length === c.accounts.length &&
        v.length === c.validators &&
        new Set([...a, ...v]).size === a.length + v.length,
      'Invalid key registry.',
    );
    return {
      genesis,
      id: await digest(['mintrelay:genesis:1', genesis]),
      holders: await Promise.all(a.map(importPub)),
      validators: await Promise.all(v.map(importPub)),
    };
  }
  async function proposalCheck(prev, head, minRound, b, ctx) {
    const h = b.header;
    exact(h, ['chain', 'height', 'round', 'parent', 'leader', 'transactions', 'stateRoot']);
    check(
      h.chain === ctx.id && h.height === prev.height + 1 && h.parent === head,
      'Block does not extend this ledger.',
    );
    integer(h.leader, 0, ctx.validators.length - 1, 'Leader');
    integer(h.round, minRound + 1, Number.MAX_SAFE_INTEGER, 'Round');
    const hash = await digest(['mintrelay:header:1', h]);
    check(b.hash === hash, 'Block hash mismatch.');
    await verifyKey(ctx.validators[h.leader], b.seal, ['mintrelay:proposal:1', hash]);
    const s = await replay(prev, h.transactions, ctx);
    check((await digest(s)) === h.stateRoot, 'State root mismatch.');
    return s;
  }
  async function certify(b, ctx) {
    check(
      Array.isArray(b.votes) &&
        b.votes.length >= quorum(ctx.validators.length) &&
        b.votes.length <= ctx.validators.length,
      'Missing quorum.',
    );
    const used = new Set();
    for (const v of b.votes) {
      exact(v, ['index', 'signature']);
      integer(v.index, 0, ctx.validators.length - 1, 'Validator');
      check(!used.has(v.index), 'Repeated validator.');
      used.add(v.index);
      await verifyKey(ctx.validators[v.index], v.signature, voteMessage(ctx.id, b.hash));
    }
  }
  async function audit(proof, expectedId) {
    exact(proof, ['genesis', 'blocks', 'tip']);
    const ctx = await context(proof.genesis);
    if (expectedId) check(expectedId === ctx.id, 'Unexpected network.');
    check(Array.isArray(proof.blocks) && proof.blocks.length <= 2000, 'Too many blocks.');
    let state = initial(proof.genesis.config),
      head = ctx.id,
      round = 0;
    for (const b of proof.blocks) {
      exact(b, ['header', 'hash', 'seal', 'votes']);
      state = await proposalCheck(state, head, round, b, ctx);
      await certify(b, ctx);
      round = b.header.round;
      head = b.hash;
    }
    check(proof.tip === head, 'Unexpected ledger tip.');
    return { id: ctx.id, tip: head, state };
  }
  async function network(config) {
    const c = validate(config),
      n = c.validators;
    const keys = await Promise.all(Array.from({ length: n + c.accounts.length }, () => pair()));
    const genesis = {
      version: 1,
      config: c,
      accounts: keys.slice(n).map((x) => x.pub),
      validators: keys.slice(0, n).map((x) => x.pub),
    };
    const ctx = await context(genesis);
    let state = initial(c),
      round = 0,
      head = ctx.id,
      pending = [],
      busy = false;
    const nodes = Array.from({ length: n }, (_, i) => ({
      i,
      online: true,
      state: initial(c),
      head,
      lastRound: 0,
    }));
    const blocks = [],
      history = [];
    async function exclusive(fn) {
      check(!busy, 'Network is processing a request.');
      busy = true;
      try {
        return await fn();
      } finally {
        busy = false;
      }
    }
    async function catchUp(v) {
      for (let j = v.state.height; j < blocks.length; j++) {
        const b = blocks[j],
          s = await proposalCheck(v.state, v.head, v.lastRound, b, ctx);
        await certify(b, ctx);
        v.state = s;
        v.head = b.hash;
        v.lastRound = b.header.round;
      }
    }
    function queue(request) {
      return exclusive(async () => {
        check(pending.length < 32, 'Queue full. Finalize a block first.');
        const projected = await replay(state, pending, ctx),
          from = integer(request.from, 0, c.accounts.length - 1, 'Sender');
        const tx = { ...structuredClone(request), nonce: projected.nonces[from] + 1 };
        execute(projected, tx, c);
        const item = { tx, signature: await keys[n + from].sign(txMessage(ctx.id, tx)) };
        pending.push(item);
        return structuredClone(item);
      });
    }
    function advance(mode = 'normal') {
      return exclusive(async () => {
        check(['normal', 'partition', 'rival'].includes(mode), 'Unknown network scenario.');
        check(
          blocks.length < 2000,
          'Session limit reached. Save the audit file and start a new network.',
        );
        round++;
        const live = nodes.filter((v) => v.online);
        await Promise.all(live.map(catchUp));
        const count = live.length,
          offset = count ? (round - 1) % count : 0,
          sorted = live.slice(offset).concat(live.slice(0, offset));
        const split = mode === 'partition' ? Math.ceil(count / 2) : mode === 'rival' ? quorum(n) : count;
        const groups = [sorted.slice(0, split), sorted.slice(split)].filter((g) => g.length);
        const candidates = [];
        for (const [i, group] of groups.entries()) {
          const leader = group[0].i,
            transactions = i ? [] : structuredClone(pending);
          const next = await replay(state, transactions, ctx);
          const header = {
            chain: ctx.id,
            height: next.height,
            round,
            parent: head,
            leader,
            transactions,
            stateRoot: await digest(next),
          };
          const hash = await digest(['mintrelay:header:1', header]),
            seal = await keys[leader].sign(['mintrelay:proposal:1', hash]);
          const b = { header, hash, seal, votes: [] };
          const results = await Promise.all(
            group.map(async (v) => {
              const replica = await proposalCheck(v.state, v.head, v.lastRound, b, ctx);
              return { v, replica, signature: await keys[v.i].sign(voteMessage(ctx.id, b.hash)) };
            }),
          );
          b.votes = results.map((r) => ({ index: r.v.i, signature: r.signature }));
          candidates.push({ b, results });
        }
        const winner = candidates.find((o) => o.b.votes.length >= quorum(n));
        const record = {
          round,
          height: state.height + 1,
          mode,
          online: count,
          finalized: winner?.b.hash || null,
          candidates: candidates.map(({ b }) => ({
            hash: b.hash,
            leader: b.header.leader,
            voters: b.votes.map((x) => x.index),
            count: b.header.transactions.length,
          })),
        };
        if (winner) {
          const b = winner.b;
          await certify(b, ctx);
          for (const r of winner.results) {
            r.v.state = r.replica;
            r.v.head = b.hash;
            r.v.lastRound = round;
          }
          blocks.push(b);
          state = structuredClone(winner.results[0].replica);
          head = b.hash;
          pending = [];
          if (mode !== 'partition') await Promise.all(live.map(catchUp));
        }
        history.push(record);
        return structuredClone(record);
      });
    }
    return {
      id: ctx.id,
      queue,
      advance,
      async online(i, yes) {
        return exclusive(async () => {
          const v = nodes[integer(i, 0, n - 1, 'Validator')];
          v.online = !!yes;
          if (v.online) await catchUp(v);
        });
      },
      clear() {
        check(!busy, 'Wait for this round.');
        pending = [];
      },
      proof: () => structuredClone({ genesis, blocks, tip: head }),
      snapshot: () =>
        structuredClone({
          id: ctx.id,
          head,
          config: c,
          state,
          round,
          pending,
          history: history.slice(-50),
          nodes: nodes.map((v) => ({ i: v.i, online: v.online, height: v.state.height, head: v.head })),
          quorum: quorum(n),
        }),
      async audit() {
        return audit(this.proof(), ctx.id);
      },
    };
  }
  return { validate, example, units, show, allocation, parseBrief, quorum, invariant, network, audit };
}
if (typeof module === 'object' && module.exports) module.exports = MintLedger();

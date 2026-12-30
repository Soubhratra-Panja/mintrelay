'use strict';
(() => {
  const M = MintLedger(),
    K = MintKit(M, MintLedger.toString()),
    A = MintArt();
  const $ = (id) => document.getElementById(id),
    on = (id, handler) => ($(id).onclick = handler);
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const btn = (id, label, cl = '') => `<button id="${id}" class="${cl}">${esc(label)}</button>`;
  const short = (s) => s.slice(0, 9) + '…' + s.slice(-6),
    pct = (v) => +(v / 100).toFixed(2) + '%';
  let draft = M.example(),
    valid = null,
    session = null,
    page = 'studio',
    timer,
    busy = false,
    mode = 'normal',
    fileAction = 'config',
    lastProof = '';
  const snapshot = () => session?.snapshot();
  function toast(s) {
    $('toast').textContent = s;
    $('toast').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => ($('toast').hidden = true), 4400);
  }
  function modal(title, body) {
    $('title').textContent = title;
    $('content').innerHTML = body;
    $('modalError').textContent = '';
    if (!$('dialog').open) $('dialog').showModal();
  }
  on('close', () => $('dialog').close());
  function fail(e) {
    const text = e instanceof Error ? e.message : String(e);
    if ($('dialog').open) $('modalError').textContent = text;
    else toast(text);
  }
  async function action(fn) {
    if (busy) return;
    busy = true;
    document.body.setAttribute('aria-busy', 'true');
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
      document.body.removeAttribute('aria-busy');
    }
  }
  function download(file, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const href = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = href;
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 20000);
  }
  function json(name, o) {
    download(name + '.json', JSON.stringify(o, null, 2), 'application/json');
  }
  const amount = (c, n) => M.show(n, c.decimals, true);
  function load(c) {
    draft = structuredClone(c);
    for (const id of ['name', 'symbol', 'supply', 'decimals', 'validators', 'fee']) $(id).value = c[id];
    $('accounts').innerHTML = c.accounts
      .map(
        (f, j) =>
          `<div class="entry"><i class="dot" style="background:${A.colors[j]}"></i><input data-index="${j}" data-field="name" maxlength="32" aria-label="Account ${j + 1} name" value="${esc(f.name)}"><label class="pct"><input data-index="${j}" data-field="share" type="number" min="1" max="99" aria-label="Account ${j + 1} percent" value="${esc(f.share)}"><span>%</span></label><output id="units${j}"></output><button data-remove="${j}" aria-label="Remove account ${j + 1}" ${c.accounts.length <= 2 ? 'disabled' : ''}>×</button></div>`,
      )
      .join('');
    refresh();
  }
  $('stars').innerHTML = A.stars();
  $('finish').innerHTML = Object.entries(A.palettes)
    .map(
      ([id, t]) =>
        `<button style="background:linear-gradient(125deg,${t[0]},${t[1]},${t[3]})" aria-label="${id} finish" title="${id}" data-finish="${id}"></button>`,
    )
    .join('');
  function refresh() {
    const c = draft;
    let err = '';
    try {
      valid = M.validate(c);
    } catch (e) {
      err = e.message;
      valid = null;
    }
    const total = c.accounts.reduce((v, a) => v + (a.share || 0), 0);
    $('total').textContent = total + '% allocated';
    $('total').className = total === 100 ? 'good' : 'bad';
    $('add').disabled = c.accounts.length >= 8;
    $('segments').innerHTML = c.accounts
      .map(
        (v, j) =>
          `<span style="flex:${Math.max(0, Math.min(100, v.share || 0))};background:${A.colors[j]}"></span>`,
      )
      .join('');
    const parts = valid ? M.allocation(valid) : [];
    c.accounts.forEach((a, i) => {
      const el = $('units' + i);
      el.textContent = valid ? amount(c, parts[i]) : '—';
      el.title = el.textContent;
    });
    $('finishName').textContent = c.theme;
    document
      .querySelectorAll('[data-finish]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.finish === c.theme));
    const sym = /^[A-Z][A-Z0-9]{0,7}$/.test(c.symbol) ? c.symbol : '?';
    $('coin').innerHTML = A.coin({ symbol: sym, theme: c.theme });
    $('ticker').textContent = sym;
    $('ticker').className = sym.length > 5 ? 'long' : '';
    $('full').textContent = c.name || 'Unnamed coin';
    $('supplyOut').textContent = /^[1-9]\d{0,26}$/.test(c.supply) ? M.show(c.supply, 0, true) : '—';
    $('precisionOut').textContent = Number.isInteger(c.decimals) ? c.decimals + ' places' : '—';
    $('accountOut').textContent = c.accounts.length;
    const q = M.quorum(c.validators);
    $('quorum').textContent = q + ' of ' + c.validators + ' votes';
    $('mini').innerHTML = Array.from(
      { length: c.validators },
      (_, i) => `<i class="${i < q ? 'ok' : ''}">V${i + 1}</i>`,
    ).join('');
    $('feePreview').textContent = Number.isFinite(c.fee) ? pct(c.fee) + ' transfer fee' : 'Set a fee';
    $('rule').textContent =
      `${q} signatures finalize a block. The network can continue with up to ${c.validators - q} validators offline.`;
    $('invalid').textContent = err;
    for (const id of ['create', 'svg', 'toExport']) $(id).disabled = !valid;
    $('create').innerHTML = session
      ? 'Start a new local chain <span>→</span>'
      : 'Create local coin <span>→</span>';
  }
  $('studio').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.field) {
      const k = t.dataset.field;
      draft.accounts[+t.dataset.index][k] = k === 'name' ? t.value : t.valueAsNumber;
    } else if (['name', 'symbol', 'supply', 'decimals', 'validators', 'fee'].includes(t.id)) {
      if (t.id === 'symbol') t.value = t.value.toUpperCase();
      draft[t.id] = t.type === 'number' ? t.valueAsNumber : t.id === 'validators' ? +t.value : t.value;
    } else return;
    refresh();
  });
  on('accounts', (e) => {
    if (!e.target.hasAttribute('data-remove')) return;
    const j = +e.target.dataset.remove;
    if (draft.accounts.length > 2) {
      const [old] = draft.accounts.splice(j, 1);
      draft.accounts[0].share += old.share || 0;
      load(draft);
    }
  });
  on('add', () => {
    const donor = draft.accounts.slice().sort((a, b) => b.share - a.share)[0];
    if (!donor || !(donor.share > 1)) return toast('Increase a share to split it.');
    const share = Math.min(10, Math.floor(donor.share / 2));
    donor.share -= share;
    let k = draft.accounts.length + 1;
    while (draft.accounts.some((x) => x.name === 'Account ' + k)) k++;
    draft.accounts.push({ name: 'Account ' + k, share });
    load(draft);
  });
  on('finish', (e) => {
    if (e.target.dataset.finish) {
      draft.theme = e.target.dataset.finish;
      refresh();
    }
  });
  on('example', () => {
    load(M.example());
    toast('Example loaded in Studio. The active chain stays unchanged.');
  });
  on('svg', () => {
    if (valid) download(valid.symbol + '-concept.svg', A.coin(valid), 'image/svg+xml');
  });
  on('brief', () => {
    modal(
      'Client brief',
      `<p>Paste or edit this labelled specification. Use one field per line. No server or AI service receives the brief.</p><label>Coin requirements<textarea id="briefInput" rows="10" spellcheck="false" maxlength="2500"></textarea></label>
<small>Use 4, 7 or 10 validators, a fee of 0–2%, and a gold, coral, ice or jade finish. Shares must total 100%.</small>${btn('applyBrief', 'Apply to Studio', 'primary wide')}${btn('readBrief', 'Import coin JSON', 'wide')}`,
    );
    const c = valid || M.example();
    $('briefInput').value = `Name: ${c.name}
Symbol: ${c.symbol}
Supply: ${c.supply}
Decimals: ${c.decimals}
Validators: ${c.validators}
Fee: ${pct(c.fee)}
Theme: ${c.theme}
Allocation: ${c.accounts.map((v) => v.name + ' ' + v.share + '%').join(', ')}`;
    on('applyBrief', () => {
      try {
        const q = M.parseBrief($('briefInput').value, {}, true);
        load(q);
        $('dialog').close();
        toast('Client brief applied. Review the supply and accounts.');
      } catch (e) {
        fail(e);
      }
    });
    on('readBrief', () => pickFile('config'));
  });
  on('help', () =>
    modal(
      'How MintRelay works',
      `<h3>1. Write the brief</h3><p>Set a whole supply and decimal precision. The last account gets any rounding remainder. Account 1 collects fees. The finish changes the artwork only.</p>
<h3>2. Test a local network</h3><p>Create a chain, sign a payment and advance a round. Try Split network to stop finality, then Rival blocks to see two candidates compete. Validators replay each block against separate state in this tab.</p><h3>3. Try a vote</h3><p>Propose a new transfer fee. Holder voting weight uses a snapshot of unlocked balances. Two-thirds approval changes the fee. A vote expires after ten more blocks.</p>
<h3>4. Export for review</h3><p>The client kit includes a Node.js demo, an independently replayable ledger proof when available and an ERC-20 test project. The ERC-20 has no chain-specific votes, fees or timelocks.</p>
<p>No public network or real funds. You control all simulated accounts. This is an educational prototype with no security audit. Reloading discards local keys. Export first.</p>`,
    ),
  );
  function go(id) {
    if (!['studio', 'network', 'explorer', 'export'].includes(id)) id = 'studio';
    page = id;
    document.querySelectorAll('.screen').forEach((e) => (e.hidden = e.id !== id));
    document.querySelectorAll('nav button').forEach((b) => {
      if (b.dataset.page === id) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (id === 'network') network();
    if (id === 'explorer') explorer();
    if (id === 'export') exportsPanel();
    if (location.hash !== '#' + id)
      try {
        history.replaceState(null, '', '#' + id);
      } catch {}
    window.scrollTo(0, 0);
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-page],.logo');
    if (el) {
      e.preventDefault();
      go(el.dataset.page || 'studio');
    }
  });
  function launch() {
    const c = valid;
    if (!c) return;
    action(async () => {
      $('create').textContent = 'Creating local identities…';
      try {
        if (!globalThis.crypto?.subtle)
          throw Error('This browser needs HTTPS or localhost to sign test blocks.');
        session = await M.network(c);
        mode = 'normal';
        lastProof = '';
        go('network');
        toast('Genesis created. Local identities are ready.');
      } finally {
        refresh();
      }
    });
  }
  on('create', () => {
    if (!session) return launch();
    modal(
      'Replace the active chain?',
      `<p>A new genesis creates fresh accounts and discards your current simulation keys. Save the current proof before you continue.</p>${btn('saveOld', 'Save proof', 'wide')}${btn('replace', 'Start new local chain', 'primary wide')}`,
    );
    on('saveOld', () => saveProof());
    on('replace', () => {
      $('dialog').close();
      launch();
    });
  });
  const empty = () =>
    `<div class="panel empty"><h2>No active chain</h2><p>Choose the supply and validators in Studio, then create your local coin to begin.</p><button data-page="studio" class="primary">Go to Studio</button></div>`;
  function graph(s) {
    const last = s.history.at(-1),
      n = s.nodes.length;
    let links = '',
      nodes = '';
    for (const v of s.nodes) {
      const angle = (v.i / n) * Math.PI * 2 - Math.PI / 2,
        x = 245 + 181 * Math.cos(angle),
        y = 152 + 121 * Math.sin(angle);
      const group = last?.candidates.findIndex((c) => c.voters.includes(v.i));
      const color = !v.online ? '#89899b' : group === 1 ? '#ffbd69' : group === 0 ? '#63e1be' : '#baaaff';
      links += `<path d="M245 152 L${x} ${y}" stroke="${color}" stroke-width="1.7" opacity=".72" stroke-dasharray="${!v.online ? '3 6' : '0'}"/>`;
      nodes += `<g transform="translate(${x} ${y})"><circle r="24" fill="#232348" stroke="${color}" stroke-width="2"/><text fill="${color}" text-anchor="middle" y="-1" font-size="13" font-weight="700">V${v.i + 1}</text><text fill="#dddafc" text-anchor="middle" y="12" font-size="10">${v.online ? '#' + v.height : 'OFF'}</text></g>`;
    }
    return `<svg class="graph" viewBox="0 0 490 305" role="img" aria-label="${s.nodes.filter((v) => v.online).length} online validators, ${s.quorum} required"><ellipse cx="245" cy="152" rx="181" ry="121" fill="none" stroke="#454263" stroke-dasharray="3 5"/>${links}<circle cx="245" cy="152" r="67" fill="#383066" stroke="#756bc2"/><circle cx="245" cy="152" r="57" fill="#5642cb"/><text x="245" y="151" font-weight="700" text-anchor="middle" font-size="22" fill="#fff">${s.config.symbol}</text><text x="245" y="173" text-anchor="middle" font-size="13" fill="#e6e2ff">Block ${s.state.height}</text>${nodes}</svg>`;
  }
  const options = (c, i = 0) =>
    c.accounts
      .map((f, j) => `<option value="${j}" ${j === i ? 'selected' : ''}>${esc(f.name)}</option>`)
      .join('');
  const labelTx = (t, c) =>
    `${esc(c.accounts[t.from].name)} ${t.type === 'pay' ? '→ ' + esc(c.accounts[t.to].name) + ' · ' + amount(c, t.amount) + ' ' + c.symbol + (t.delay ? ' · lock ' + t.delay + ' blocks' : '') : t.type === 'propose' ? 'proposes ' + pct(t.rate) : 'votes ' + (t.approve ? 'yes' : 'no')}`;
  const forks = (r) =>
    r.candidates
      .map(
        (b, j) =>
          `<div class="fork"><i class="${r.finalized === b.hash ? '' : 'lost'}"></i><div><b>${j ? 'B' : 'A'} · V${b.leader + 1} · ${b.voters.length} votes</b> · ${r.finalized === b.hash ? 'Finalized' : r.finalized ? 'Discarded' : 'No quorum'}<small>${short(b.hash)} · ${b.count} tx · ${b.voters.map((k) => 'V' + (k + 1)).join(', ')}</small></div></div>`,
      )
      .join('') || '<p class="hint">No online validators.</p>';
  function network() {
    const s = snapshot();
    if (!s) {
      $('networkName').textContent = '';
      $('networkBody').innerHTML = empty();
      return;
    }
    const c = s.config,
      st = s.state,
      n = c.validators,
      online = s.nodes.filter((v) => v.online).length,
      r = s.history.at(-1),
      poll = st.poll;
    $('networkName').textContent =
      c.name + ' · ' + c.symbol + ' · ' + short(s.id) + ' · Keys held only in this session';
    $('networkBody').innerHTML = `<div class="columns"><div class="stack">
<div class="panel dark"><div class="spread"><h2>Validator network</h2><span class="tag ${online < s.quorum ? 'warn' : ''}">${online} / ${n} online</span></div>
${graph(s)}<div class="spread"><small>Round ${s.round} · ${s.quorum} signatures required</small><small>Fee ${pct(st.fee)}</small></div></div>
<div class="panel"><div class="spread"><h2>Consensus controls</h2><button id="restore" class="text">Bring all online</button></div>
<div class="tools nodes">${s.nodes.map((v) => `<button data-node="${v.i}" aria-label="Validator ${v.i + 1} online" aria-pressed="${v.online}">V${v.i + 1} ${v.online ? '●' : '○'}</button>`).join('')}</div>
<div class="tools"><select aria-label="Round scenario" id="scenario"><option value="normal">Connected</option><option value="partition">Split network</option><option value="rival">Rival blocks</option></select><button id="step" class="primary">Advance round →</button></div>
<p class="hint" id="scenarioInfo"></p>
${r ? `<h3 class="sub">Round ${r.round} · ${r.finalized ? 'Block ' + r.height + ' finalized' : 'Finality stalled'}</h3>${forks(r)}` : ''}</div>
<div class="panel"><div class="spread"><h2>Fee governance</h2><span class="tag lilac">${pct(st.fee)}</span></div>
${
  poll
    ? `<p class="hint">Change the rate to ${pct(poll.rate)} by block ${poll.until}. Two thirds of unlocked units at proposal time must approve.</p>
<table><thead><tr><th>Account</th><th>Voting weight</th><th>Ballot</th></tr></thead><tbody>${poll.ballots.map((b, i) => `<tr><td>${esc(c.accounts[i].name)}</td><td>${amount(c, poll.weights[i])}</td><td>${b === null ? 'Pending' : b ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody></table>
<label class="sub">Vote as<select id="voter">${options(c)}</select></label><div class="row">${btn('yes', 'Vote yes', 'primary')}${btn('no', 'Vote no')}</div>`
    : `<p class="hint">${st.outcome ? 'Last proposal ' + st.outcome + '. ' : ''}Propose a new fee of 0–200 basis points. Sign the proposal and finalize it to open voting.</p>
<div class="fields even"><label>Proposer<select id="proposer">${options(c)}</select></label><label>Basis points<input type="number" min="0" max="200" id="rate" value="${st.fee === 20 ? 10 : 20}"></label></div>
${btn('propose', 'Sign proposal', 'wide')}`
}
</div></div>
<div class="stack"><div class="panel"><div class="spread"><h2>Sign a transfer</h2><span class="tag lilac">${c.symbol}</span></div>
<div class="fields even"><label>From<select id="sender">${options(c, 1)}</select></label><label>To<select id="recipient">${options(c, c.accounts.length > 2 ? 2 : 0)}</select></label><label>Amount<input id="value" inputmode="decimal" value="${BigInt(st.balances[1]) > M.units('101', c.decimals) ? '100' : M.show(1, c.decimals)}"></label><label>Lock for blocks<input id="delay" type="number" value="0" min="0" max="144"></label></div>
<p class="hint" id="cost"></p>${btn('send', 'Sign & queue', 'primary wide')}
<h3 class="sub">Queue · ${s.pending.length} / 32</h3>
${s.pending.length ? `${s.pending.map((v) => `<div class="sheet">${labelTx(v.tx, c)}<small> · #${v.tx.nonce}</small></div>`).join('')}<p class="hint">Advance a round to settle the queue.</p>${btn('clear', 'Clear pending', 'text')}` : '<p class="hint">Signed transactions wait here until a round reaches quorum.</p>'}</div>
<div class="panel"><h2>Balances</h2><table><thead><tr><th>Account</th><th>Available</th><th>Locked</th></tr></thead><tbody>
${c.accounts
  .map(
    (a, i) =>
      `<tr><td>${esc(a.name)}</td><td>${amount(c, st.balances[i])}</td><td>${amount(
        c,
        st.locks.filter((v) => v.to === i).reduce((n, v) => n + BigInt(v.amount), 0n),
      )}</td></tr>`,
  )
  .join('')}</tbody></table>
${st.locks.map((l) => `<p class="hint">${amount(c, l.amount)} → ${esc(c.accounts[l.to].name)} at block ${l.until}</p>`).join('')}
<div class="notice">Supply conserved · ${amount(c, M.invariant(st, c))} ${c.symbol}</div><p class="hint">Fees go to ${esc(c.accounts[0].name)}. The sender needs the full amount plus fees available before the transfer.</p></div>
<div class="panel"><h2>Try a network split</h2><p class="hint">Queue a transfer, select Split network and advance a round. Then choose Rival blocks and advance again. Inspect the votes and compare the two branches in Explorer.</p><button data-page="explorer" class="wide">Open explorer</button></div></div></div>`;
    $('scenario').value = mode;
    const scenarioInfo = () => {
      $('scenarioInfo').textContent =
        mode === 'partition'
          ? 'Two isolated groups propose blocks at the same height. Neither can reach quorum.'
          : mode === 'rival'
            ? 'A quorum proposes the queue. Any other validators propose an empty rival.'
            : 'All online validators replay the same candidate and sign if it passes.';
    };
    scenarioInfo();
    $('scenario').onchange = (e) => {
      mode = e.target.value;
      scenarioInfo();
    };
    const updateCost = () => {
      try {
        let v = M.units($('value').value, c.decimals);
        $('cost').textContent =
          'Fee at current rate · ' +
          amount(c, (v * BigInt(st.fee)) / 10000n) +
          ' ' +
          c.symbol +
          ' · Zero blocks means immediate settlement.';
      } catch (e) {
        $('cost').textContent = e.message;
      }
    };
    $('value').oninput = updateCost;
    updateCost();
    const queue = (tx) =>
      action(async () => {
        await session.queue(tx);
        network();
        toast('Signed locally. Advance a round to finalize.');
      });
    on('send', () => {
      try {
        queue({
          type: 'pay',
          from: +$('sender').value,
          to: +$('recipient').value,
          amount: String(M.units($('value').value, c.decimals)),
          delay: $('delay').valueAsNumber,
        });
      } catch (e) {
        fail(e);
      }
    });
    if (poll) {
      for (const k of ['yes', 'no'])
        on(k, () => queue({ type: 'vote', from: +$('voter').value, id: poll.id, approve: k === 'yes' }));
    } else
      on('propose', () =>
        queue({ type: 'propose', from: +$('proposer').value, rate: $('rate').valueAsNumber }),
      );
    if ($('clear'))
      on('clear', () => {
        session.clear();
        network();
      });
    on('step', () =>
      action(async () => {
        $('step').textContent = 'Verifying…';
        try {
          const result = await session.advance(mode);
          lastProof = '';
          toast(
            result.finalized
              ? 'Block ' + result.height + ' finalized'
              : 'Quorum missed. Pending transactions retained.',
          );
        } finally {
          network();
        }
      }),
    );
    document.querySelectorAll('[data-node]').forEach(
      (b) =>
        (b.onclick = () =>
          action(async () => {
            const i = +b.dataset.node;
            await session.online(i, !s.nodes[i].online);
            network();
          })),
    );
    on('restore', () =>
      action(async () => {
        for (const v of s.nodes) if (!v.online) await session.online(v.i, true);
        network();
      }),
    );
  }
  function saveProof() {
    json(snapshot().config.symbol + '-proof', session.proof());
  }
  function explorer() {
    if (!session) {
      $('explorerBody').innerHTML = empty();
      return;
    }
    const s = snapshot(),
      proof = session.proof(),
      c = s.config;
    $('explorerBody').innerHTML = `<div class="columns"><div class="stack">
<section class="panel"><div class="spread"><h2>${c.symbol} ledger</h2><span class="tag">Block ${s.state.height}</span></div>
<p class="hint">Genesis ID</p><div class="mono">${s.id}</div>
<p class="hint">Verified against the local genesis when you replay this session. Exported files need a separately trusted genesis ID for identity checks.</p>
<div class="tools">${btn('verify', 'Replay & verify', 'primary')}${btn('proof', 'Save proof')}</div>
<div class="notice" id="check" role="status" ${lastProof ? '' : 'hidden'}>${esc(lastProof)}</div></section>
<div class="panel"><h2>Finalized blocks</h2><p class="hint">Showing the most recent 50. The proof includes all blocks.</p>
<div class="scroll">${proof.blocks
      .slice(-50)
      .reverse()
      .map(
        (
          b,
          j,
        ) => `<details class="block" ${j ? '' : 'open'}><summary>#${b.header.height} · ${b.header.transactions.length} tx · ${b.votes.length} votes</summary>
<small>Block hash</small><code>${b.hash}</code><small>Previous</small><code>${b.header.parent}</code><small>State root</small><code>${b.header.stateRoot}</code>
<p>Round ${b.header.round} · Proposed by V${b.header.leader + 1} · Signed by ${b.votes.map((v) => 'V' + (v.index + 1)).join(', ')}</p>
${b.header.transactions.map((v) => `<div class="sheet">${labelTx(v.tx, c)}<small>Account nonce ${v.tx.nonce} · Signature</small><code>${v.signature}</code></div>`).join('')}</details>`,
      )
      .join('')}
<details class="block"><summary>#0 · Genesis distribution</summary>${M.allocation(c)
      .map((n, j) => `<p>${esc(c.accounts[j].name)} · ${amount(c, n)} ${c.symbol}</p>`)
      .join('')}</details></div></div></div>
<div class="stack"><div class="panel"><h2>Fork viewer</h2><p class="hint">Solid branches finalized. Dashed branches lacked signatures. The last 50 local rounds are shown, including stalls.</p>
<div class="scroll">${
      s.history
        .slice()
        .reverse()
        .map(
          (r) =>
            `<div class="block"><h3>Round ${r.round} · Height ${r.height}</h3><small>${r.mode} · ${r.online} validators online</small>${forks(r)}</div>`,
        )
        .join('') || '<p class="hint">Advance a round in Network to see proposals.</p>'
    }</div><button data-page="network" class="wide">Back to network</button></div>
<div class="panel"><h2>Public identities</h2><p class="hint">These local P-256 public keys are not Ethereum wallet addresses.</p>
${[...proof.genesis.accounts, ...proof.genesis.validators].map((k, i) => `<details class="block"><summary>${i < c.accounts.length ? esc(c.accounts[i].name) : 'Validator ' + (i - c.accounts.length + 1)}</summary><code>${k}</code></details>`).join('')}</div></div></div>`;
    on('proof', saveProof);
    on('verify', () =>
      action(async () => {
        $('verify').textContent = 'Replaying…';
        try {
          const result = await session.audit();
          lastProof =
            'Verified ' +
            result.state.height +
            ' blocks · ' +
            short(result.tip) +
            '. Supply, state roots and signatures agree.';
          explorer();
        } finally {
          $('verify').textContent = 'Replay & verify';
        }
      }),
    );
  }
  function exportsPanel() {
    const c = valid;
    if (!c) {
      $('exportBody').innerHTML =
        '<div class="panel empty"><h2>Finish the coin specification</h2><p>Check the highlighted message in Studio.</p><button class="primary" data-page="studio">Review settings</button></div>';
      return;
    }
    const s = snapshot(),
      same = s && JSON.stringify(c) === JSON.stringify(s.config);
    $('exportBody').innerHTML = `<div class="columns"><div class="stack"><div class="panel">
<div class="spread"><h2>${esc(c.name)} · ${c.symbol}</h2><span class="tag lilac">Client review</span></div>
<p class="hint">${M.show(c.supply, 0, true)} units · ${c.decimals} decimal places</p>
<table><thead><tr><th>Constructor order</th><th>Share</th><th>Units</th></tr></thead><tbody>${M.allocation(
      c,
    )
      .map(
        (n, i) =>
          `<tr><td>${i} · ${esc(c.accounts[i].name)}</td><td>${c.accounts[i].share}%</td><td>${amount(c, n)}</td></tr>`,
      )
      .join('')}</tbody></table>
<p class="hint">The last account receives any whole-unit rounding remainder. Ethereum recipients are constructor inputs. The generated code rejects duplicate and zero addresses.</p>
${s && !same ? '<p class="notice">Studio differs from the active network. This kit uses Studio settings and excludes the network proof.</p>' : ''}
<h3 class="sub">Native coin simulator</h3><p class="hint">Run the included Node.js demo with ${c.validators} simulated validators. Try a partition, a rival block and a timed transfer. The native fee starts at ${pct(c.fee)}.</p>
<h3 class="sub">ERC-20 development project</h3><p class="hint">Fixed supply, exact allocations and standard transfers. Includes the Solidity source, dependency versions and local Ethereum VM checks. No mint controls or deployment scripts.</p>
${same ? '<label class="tools"><input id="include" type="checkbox" style="width:auto">Include session proof with public keys and transaction history</label>' : ''}
${btn('zip', 'Download client kit (.zip)', 'primary wide')}
<div class="tools">${btn('config', 'Save coin JSON') + btn('sol', 'Save Solidity') + btn('print', 'Print brief')}</div></div>
<div class="panel"><h2>Review checklist</h2><p class="hint">Check the name, symbol, decimals and allocation order with the client. Run the generated tests locally. A prototype review does not replace an independent security audit.</p></div></div>
<div class="stack"><div class="panel"><div class="spread"><h2>ClientToken.sol</h2><span class="tag lilac">Solidity 0.8.35</span></div>
<pre id="code"></pre><small>Uses <a href="https://docs.openzeppelin.com/contracts/5.x/erc20">OpenZeppelin Contracts</a> 5.6.1. Local testing only.</small></div></div></div>`;
    $('code').textContent = K.contract(c);
    on('sol', () => download('ClientToken.sol', K.contract(c), 'text/plain'));
    on('config', () => json(c.symbol + '-coin', c));
    on('print', () => window.print());
    on('zip', () =>
      action(async () => {
        const include = $('include')?.checked;
        if (include) await session.audit();
        const files = K.files(c, include ? session.proof() : undefined);
        files['concept.svg'] = A.coin(c);
        download(c.symbol + '-client-kit.zip', K.zip(files));
        toast('Client kit prepared. No private keys are included.');
      }),
    );
  }
  function pickFile(type) {
    fileAction = type;
    $('file').click();
  }
  on('load', () => pickFile('config'));
  on('review', () => pickFile('proof'));
  $('file').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    action(async () => {
      try {
        if (file.size > (fileAction === 'config' ? 32000 : 12000000))
          throw Error('Choose a smaller file.');
        const raw = JSON.parse(await file.text());
        if (fileAction === 'config') {
          load(M.validate(raw));
          $('dialog').close();
          go('studio');
          toast('Imported coin settings without replacing the active chain.');
        } else {
          toast('Checking file…');
          const x = await M.audit(raw);
          modal(
            'Proof replay passed',
            `<p>${x.state.height} finalized blocks passed the signature, state and supply checks.</p><h3>Genesis ID</h3><div class="mono">${x.id}</div><h3>Final block</h3><div class="mono">${x.tip}</div><p>${session?.id === x.id ? 'Matches your active network.' : 'Self-contained proof. Compare the genesis and final IDs with a trusted record before relying on it.'}</p>`,
          );
        }
      } finally {
        e.target.value = '';
      }
    });
  };
  load(draft);
  go(location.hash.slice(1) || 'studio');
})();

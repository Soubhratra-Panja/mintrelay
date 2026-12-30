'use strict';
const M = require('./ledger'),
  K = require('./kit');
(async () => {
  for (const c of [
    M.example(),
    {
      ...M.example(),
      supply: '999999999999999999999999999',
      decimals: 18,
      symbol: 'SKY8',
      accounts: Array.from({ length: 8 }, (_, i) => ({ name: 'Pool ' + i, share: i === 7 ? 16 : 12 })),
    },
    {
      ...M.example(),
      supply: '11',
      decimals: 0,
      accounts: [
        { name: 'Alpha', share: 50 },
        { name: 'Beta', share: 50 },
      ],
    },
  ]) {
    const files = K.files(c);
    console.log(
      'EVM checks passed',
      await K.evmCheck(files['erc20/ClientToken.sol'], JSON.parse(files['erc20/allocations.json'])),
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

'use strict';
function MintArt() {
  const palettes = {
    gold: ['#fff4b1', '#ffcb61', '#f29b34', '#b26218', '#6f350d'],
    ice: ['#edfbff', '#b6daff', '#82a5f0', '#4d65b4', '#283782'],
    jade: ['#defcd6', '#79ead1', '#32c29f', '#168775', '#074539'],
    coral: ['#ffe4dd', '#ffba9c', '#ff866d', '#d8554a', '#822443'],
  };
  const colors = ['#6551de', '#28ae95', '#f4ae46', '#e56f80', '#459eea', '#a866c0', '#82ac40', '#856956'];
  function coin(c) {
    const [a, b, d, e, f] = palettes[c.theme],
      ring = (r, content, heavy = false) =>
        `<circle r="${r}" fill="${content}" stroke="${heavy ? f : a}" stroke-width="${heavy ? 2 : 1}"/>`;
    const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
    const stops = (arr) =>
      arr.map((v, i) => `<stop offset="${i / (arr.length - 1)}" stop-color="${v}"/>`).join('');
    const glyph = c.symbol[0];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="360" height="360" role="img" aria-label="${c.symbol} concept coin">
<defs>
<linearGradient id="edge" x2="0.45" y2="1">${stops([f, e, a, b, e, f, d, f, e])}</linearGradient>
<linearGradient id="face" x2=".8" y2="1">${stops([a, b, a, b, d, b, e])}</linearGradient>
<linearGradient id="glow" x1="0" y1="1" x2=".3" y2="0">${stops([d, a, b, d, a])}</linearGradient>
<radialGradient id="center" cx="29%" cy="19%" r="90%">${stops([a, b, d])}</radialGradient>
<path id="typeArc" d="M-119 0A119 119 0 1 1 119 0 A119 119 0 1 1 -119 0"/>
</defs>
<g transform="translate(175 174) rotate(-14) scale(.88 1)">
<circle cx="12" cy="12" r="152" fill="url(#edge)" stroke="${e}" stroke-width="2"/>
${repeat(96, (i) => {
  const t = (i * Math.PI) / 48,
    x = 151 * Math.cos(t),
    y = 151 * Math.sin(t);
  return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l12 12" stroke="${i % 2 ? a : f}" opacity=".67" stroke-width="2"/>`;
})}
${ring(153, 'url(#face)') + ring(147, 'url(#glow)') + ring(141, 'url(#face)')}
${repeat(120, (i) => `<path transform="rotate(${i * 3})" d="M0 -145v${i % 5 === 0 ? 8 : 5}" stroke="${e}" opacity=".75" stroke-width="1.5"/>`)}
<circle r="135" stroke="${e}" stroke-width="1" fill="none"/>
<text font-family="Arial,sans-serif" font-size="13.5" letter-spacing="2.8" font-weight="bold" fill="${f}"><textPath href="#typeArc" startOffset="25%" text-anchor="middle">${c.symbol} · GENESIS · ${c.symbol}</textPath></text>
<text font-family="Arial,sans-serif" font-size="13" letter-spacing="3.5" font-weight="bold" fill="${f}"><textPath href="#typeArc" startOffset="75%" text-anchor="middle">MINTRELAY · TEST COIN</textPath></text>
${ring(111, 'url(#edge)') + ring(107, 'url(#glow)') + ring(101, 'url(#center)')}
${repeat(60, (i) => `<path transform="rotate(${i * 6})" d="M0 -99L8 -67L0 -42L-8 -67Z" fill="none" stroke="${i % 2 ? e : a}" opacity=".34" stroke-width=".8"/>`)}
${repeat(2, (i) => `<path transform="rotate(${i * 180}) translate(123 0)" d="M0 -10 3 -3 9 0 3 3 0 10-3 3-9 0-3-3Z" fill="${f}"/>`)}
<path d="M0-85 74-43 74 43 0 85-74 43-74-43Z" stroke="${e}" fill="url(#face)" stroke-width="3"/>
<path d="M0-80 69-40 69 40 0 80-69 40-69-40Z" stroke="${a}" fill="url(#center)" stroke-width="3"/>
${repeat(6, (i) => `<circle cx="0" cy="-87" r="3.3" fill="${a}" stroke="${e}" transform="rotate(${60 * i})"/>`)}
<g text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-size="113" font-weight="900">
<text y="44" x="3" fill="${f}" stroke="${f}" stroke-width="4">${glyph}</text>
<text y="40" fill="url(#glow)" stroke="${e}" stroke-width="3">${glyph}</text>
<text y="38" x="-1" fill="url(#glow)" stroke="${a}" stroke-width="1.3">${glyph}</text></g>
</g></svg>`;
  }
  function stars() {
    const dots = Array.from(
      { length: 87 },
      (_, i) =>
        `<circle cx="${(i * 79.89) % 680}" cy="${(i * i * 31.2) % 320}" r="${i % 7 === 0 ? 1.7 : 0.75}" fill="#fff" opacity=".48"/>`,
    ).join('');
    return `<svg viewBox="0 0 680 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="halo" cx=".69" cy=".47" r=".6"><stop stop-color="#8962fb"/><stop offset=".6" stop-color="#403475"/><stop offset="1" stop-color="#171632"/></radialGradient></defs><rect width="680" height="320" fill="url(#halo)"/>${dots}<g fill="none" stroke="#e3dafa" transform="translate(454 156) rotate(-28)">${[159, 205, 255, 306, 350, 405].map((r, i) => `<ellipse rx="${r}" ry="${r * 0.39}" stroke-opacity="${0.47 - i * 0.067}"/>`).join('')}<circle cx="-255" r="4" fill="#ffc868"/><circle cx="-173" cy="43" r="4" fill="#b39bff"/><circle cx="140" cy="82" r="3" fill="#ffd178"/></g></svg>`;
  }
  return { coin, stars, palettes, colors };
}
if (typeof module === 'object' && module.exports) module.exports = MintArt();

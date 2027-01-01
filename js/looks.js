// מראה הלוח, הכלים והרקע, ודרגות לפי מספר החידות שנפתרו. הכול ציורים וצבעים משלנו, לא של Chess.com. השמות ב-i18n.js
// להוספת לוח או רקע: שם כאן, צבעים ב-style.css (data-board / data-bg) ושם בשתי השפות
(function (global) {
  'use strict';
  const BOARDS = ['slate', 'wood', 'ocean', 'violet', 'rose', 'gray'], BGS = ['night', 'black', 'forest', 'plum', 'light'];
  const PIECES = ['classic', 'wood', 'modern', 'royal', 'buddies'];

  // צורות מודרניות: 'modern' ו-'royal' באותה צורה ובצבעים אחרים, 'buddies' עם פרצוף
  const BASE = '<rect x="9.5" y="34" width="26" height="6" rx="2.6"/>';
  const MODERN = {
    p: '<path d="M16.5 34 20 20h5l3.5 14z"/><circle cx="22.5" cy="15" r="6"/>',
    r: '<path d="M12.5 8.5h5v4H20v-4h5v4h2.500v-4h5V18l-3 3.500V34h-14V21.500l-3-3.500z"/>',
    b: '<path d="M22.5 9.500c6 4.500 8.500 9 8.500 13.500 0 4.500-2.500 7.500-3.500 11h-10c-1-3.500-3.500-6.500-3.500-11 0-4.500 2.500-9 8.500-13.500z"/><circle cx="22.500" cy="7.500" r="2.600"/>',
    n: '<path d="M14 34c0-5.500 2.500-8.500 5-11.500l-6.500 2.500-3.500-5 8-8.500 1-5 5.500 3.500c7 2 10 8 9.500 15l-1 9z"/>',
    q: '<path d="M14.500 34 10 14.500l7 6 5.500-10 5.500 10 7-6L30.500 34z"/><circle cx="22.500" cy="8" r="2.800"/><circle cx="10" cy="12.800" r="2.300"/><circle cx="35" cy="12.800" r="2.300"/>',
    k: '<path d="M20.500 3.500h4v3.300H28v3.900h-3.500V16h-4v-5.300H17V6.800h3.500z"/><path d="M11.500 17.500c4-2.500 18-2.500 22 0L30 34H15z"/>',
  };
  const DETAIL = { p: '', r: '<path class="ln" d="M16 21.500h13"/>', b: '<path class="ln" d="m25.500 15.500-5.500 7.500"/>', n: '<circle class="eye" cx="20.500" cy="15" r="1.500"/>', q: '<path class="ln" d="M14.800 29.500h15.400"/>', k: '<path class="ln" d="M15 29.500h15"/>' };
  const face = (x, y) => `<circle class="eye" cx="${x - 2.700}" cy="${y}" r="1.500"/><circle class="eye" cx="${x + 2.700}" cy="${y}" r="1.500"/><path class="ln" d="M${x - 2.300} ${y + 3.400}q2.300 2.100 4.600 0"/>`;
  const FACE = { p: face(22.5, 14), r: face(22.5, 24.5), b: face(22.5, 21.5), n: face(21, 16.5), q: face(22.5, 26), k: face(22.5, 23.5) };
  const SHAPES = (set, t) => (set === 'classic' || set === 'wood' ? null : MODERN[t] + BASE + (set === 'buddies' ? FACE : DETAIL)[t]);

  // דרגה = כמה חידות צריך לפתור בשבילה, וציור. הציור והשם של דרגה שעוד לא הושגה לא מוצגים בשום מקום
  const glow = (c, r) => `<circle cx="32" cy="32" r="${r || 29}" fill="${c}"/>`;
  const fire = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-22C3-13 13-9 13 3A13 13 0 0 1-13 3C-13-5-6-8-6-14-2-12 0-9 1-6 2-11 2-16 0-22z" fill="#ff8a2b"/><path d="M0-7C2-2 7 0 7 6A7 7 0 0 1-7 6C-7 1-2-1 0-7z" fill="#ffe08a"/></g>`;
  const star = (x, y, r, c) => `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (i / 5 - .5), q = i % 2 ? r * .45 : r; return (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1); }).join('L')}z" fill="${c}" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
  const RANKS = [
    [0, glow('#3b2c22') + '<g stroke="#ffc25c" stroke-width="4" stroke-linecap="round"><path d="M32 14v10M32 40v10M14 32h10M40 32h10"/><path d="m20 20 5 5M39 39l5 5M44 20l-5 5M25 39l-5 5" stroke="#ff8a2b" stroke-width="3"/></g><circle cx="32" cy="32" r="4.500" fill="#fff3cf"/>'],
    [5, glow('#40303f') + '<rect x="24" y="33" width="16" height="21" rx="3" fill="#f3e6d2"/><path d="M24 38c4 0 3 6 6 6s2-6 10-6v-2a3 3 0 0 0-3-3H27a3 3 0 0 0-3 3z" fill="#d9c3a3"/><path d="M32 34v-6" stroke="#4a3a30" stroke-width="2.500"/>' + fire(32, 21, .62)],
    [20, glow('#2b3350') + '<path d="M26 34h12l-4 23h-4z" fill="#8a5a36"/><path d="M23 29h18l-2.500 8h-13z" fill="#c98b4e"/>' + fire(32, 23, .85)],
    [50, glow('#1f3b3a') + fire(32, 30, 1.050) + '<g stroke="#9a6238" stroke-width="6" stroke-linecap="round"><path d="m17 51 30-8M17 43l30 8"/></g>'],
    [100, glow('#1d3a5c') + '<path d="M32 19 4 12v16zM32 19l28-7v16z" fill="#ffe08a" opacity=".55"/><path d="M26 25h12l4 29H22z" fill="#f4f6f8"/><path d="M25 32h14l1 7H24zM23 46h18l1 8H22z" fill="#d9534f"/><rect x="26" y="14" width="12" height="11" fill="#ffd257"/><path d="M24 14l8-7 8 7z" fill="#d9534f"/>'],
    [200, glow('#26264f') + '<path d="M40 12a21 21 0 1 0 12 30A18 18 0 0 1 40 12z" fill="#f2ecd0"/><circle cx="24" cy="34" r="3" fill="#d4cba4"/><circle cx="32" cy="45" r="2.500" fill="#d4cba4"/>' + star(47, 25, 4, '#fff')],
    [350, glow('#172a4d') + '<path d="M40 33 8 52l20-25z" fill="#57c8ea" opacity=".55"/><path d="M38 31 16 45l14-20z" fill="#bff0ff" opacity=".8"/><circle cx="41" cy="24" r="10" fill="#eafaff"/><circle cx="41" cy="24" r="6" fill="#8fe0f5"/>'],
    [500, glow('#4a2a63') + star(32, 33, 21, '#ffd257') + star(32, 33, 10, '#fff3c4')],
    [750, glow('#7a3320') + '<g stroke="#ffb02e" stroke-width="5" stroke-linecap="round"><path d="M32 7v6M32 51v6M7 32h6M51 32h6M14.300 14.300l4.300 4.300M45.400 45.400l4.300 4.300M49.700 14.300l-4.300 4.300M18.600 45.400l-4.300 4.300"/></g><circle cx="32" cy="32" r="14" fill="#ffd257"/><circle cx="32" cy="32" r="9" fill="#ffe99a"/>'],
    [1000, glow('#180f33') + '<g fill="none" stroke-linecap="round" transform="rotate(-25 32 32)"><ellipse cx="32" cy="32" rx="25" ry="10" stroke="#8a6bff" stroke-width="4"/><ellipse cx="32" cy="32" rx="16" ry="6" stroke="#f08af0" stroke-width="4"/></g><circle cx="32" cy="32" r="5.500" fill="#fff6d8"/>' + star(17, 17, 3, '#fff') + star(49, 47, 3, '#fff') + star(46, 14, 2, '#9fe8ff')],
  ];
  const rankOf = (n) => { let i = 0; while (i + 1 < RANKS.length && n >= RANKS[i + 1][0]) i++; return i; };
  // { i: מספר הדרגה מ-0, next: כמה חידות צריך לדרגה הבאה או 0 בדרגה האחרונה, f: כמה מהדרך נעשה }
  function rank(n) { const i = rankOf(n), a = RANKS[i][0], next = RANKS[i + 1] ? RANKS[i + 1][0] : 0; return { i, next, f: next ? (n - a) / (next - a) : 1 }; }
  const rankSvg = (i) => `<svg class="rk" viewBox="0 0 64 64" aria-hidden="true">${RANKS[i][1]}</svg>`;

  const pick = (list, v) => (list.includes(v) ? v : list[0]);
  function apply(p) {
    const d = document.documentElement.dataset;
    d.board = pick(BOARDS, p.board); d.bg = pick(BGS, p.bg); Looks.pieces = pick(PIECES, p.pieces);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  }
  const Looks = global.Looks = { BOARDS, PIECES, BGS, SHAPES, RANKS, pieces: PIECES[0], pick, apply, rankOf, rank, rankSvg };
})(window);

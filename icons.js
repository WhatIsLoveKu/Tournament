/* icons.js — єдиний набір лінійних SVG-іконок (24×24, stroke) + мапа емодзі → іконка.
   Підключається ПЕРЕД app.js. API: icon(name, extraClass) → рядок <svg>, ICON_EMOJI_RE, ICON_EMOJI_MAP. */
(function () {
  "use strict";
  const C = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}"${fill ? ' fill="currentColor" stroke="none"' : ""}/>`;
  const ICONS = {
    trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8"/>',
    crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.7 6.5 19.7l1.2-6.1L3.2 9.4l6.1-.8z"/>',
    target: C(12, 12, 9) + C(12, 12, 5) + C(12, 12, 1.2, 1),
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/>' + C(9, 9, 1, 1) + C(15, 9, 1, 1) + C(9, 15, 1, 1) + C(15, 15, 1, 1),
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
    up: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
    down: '<path d="m3 7 6 6 4-4 8 8M15 17h6v-6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9V3M7.5 15h9"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.3 1 2 2 2-.5-3 0-6 1-8z"/>',
    swords: '<path d="M4 4l11 11M20 4 9 15M3 17l4 4M21 17l-4 4"/>',
    scroll: '<path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8M8 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2M10 9h6M10 13h6"/>',
    search: C(11, 11, 7) + '<path d="m20 20-3.5-3.5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    landmark: '<path d="m3 10 9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
    save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.3-.6-.6-2.3z"/>',
    medal: C(12, 15, 5) + '<path d="M8.5 3h7L14 10M9 10 7.5 3"/>',
    hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v7M14 10.5V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 14"/>',
    shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
    users: C(9, 8, 3.5) + '<path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14.3c2 .7 3.5 2.4 3.5 5.7"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    goal: '<path d="M3 18V6h18v12M3 12h18M9 6v12M15 6v12"/>',
    user: C(12, 8, 4) + '<path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/>',
    check: C(12, 12, 9) + '<path d="m8 12.5 3 3 5-6"/>',
    hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
    alert: '<path d="M12 3 2 20h20zM12 10v5"/>' + C(12, 17.6, .8, 1),
    sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
    file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/>' + C(9, 10, 1.8) + '<path d="m21 16-5-5-9 9"/>',
    rocket: '<path d="M14 4c3-1 6 0 6 0s1 3 0 6l-6 6-5-5zM9 11l-4 1 2-3 3-.5M13 15l-1 4 3-2 .5-3M5 15c-1 1-1.5 3.5-1.5 5 1.5 0 4-.5 5-1.5"/>',
    skull: '<path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.2 4 2.5 5V19h9v-4c1.3-1 2.5-2.5 2.5-5a7 7 0 0 0-7-7zM10 19v2M14 19v2"/>' + C(9.5, 11, 1.1, 1) + C(14.5, 11, 1.1, 1),
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8c-2 0-4-1-4-3s3-2 4 1c1-3 4-3 4-1s-2 3-4 3z"/>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
  };
  const MAP = {
    "🏆": "trophy", "👑": "crown", "⭐": "star", "🌟": "star", "🎯": "target", "🎲": "dice", "📋": "clipboard",
    "📈": "up", "📉": "down", "📊": "chart", "✍": "pen", "✎": "pen", "🧪": "flask", "🏁": "flag", "🔥": "flame",
    "⚔": "swords", "📜": "scroll", "🔍": "search", "🔄": "refresh", "🔒": "lock", "🗓": "calendar", "🏛": "landmark",
    "💾": "save", "🛠": "wrench", "🏅": "medal", "🎖": "medal", "🥇": "medal gold", "🥈": "medal silver", "🥉": "medal bronze",
    "🧤": "hand", "🖐": "hand", "🛡": "shield", "🤝": "users", "⚡": "bolt", "🥅": "goal", "🧑": "user", "✅": "check",
    "⏳": "hourglass", "⚠": "alert", "✨": "sparkles", "🎩": "sparkles", "💼": "briefcase", "📄": "file", "🖼": "image",
    "🚀": "rocket", "💀": "skull", "☠": "skull", "🎁": "gift", "🔔": "bell",
  };
  // ключ мапи без variation selector; у тексті VS16 (\uFE0F) поглинається регулярним виразом
  const RE = new RegExp("(" + Object.keys(MAP).join("|") + ")\\uFE0F?", "gu");

  window.ICONS = ICONS;
  window.ICON_EMOJI_MAP = MAP;
  window.ICON_EMOJI_RE = RE;
  window.icon = function (name, extra) {
    const parts = String(name).split(" ");
    const body = ICONS[parts[0]] || "";
    const cls = ["i", "i-" + parts[0]].concat(parts.slice(1).map((p) => "i-" + p), extra ? [extra] : []).join(" ");
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  };
})();

const icons={
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2M8 17.5h2"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1.5a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5V20M16 4.7a3.5 3.5 0 0 1 0 6.6m2 2.7q3.5 1 3.5 5v1"/>',
  trophy:'<path d="M6 3h12v6a6 6 0 0 1-12 0zm0 2H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v5m-5 1h10"/>',
  export:'<path d="M12 15V3m-5 5 5-5 5 5M4 13v6q0 2 2 2h12q2 0 2-2v-6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  gear:'<path d="M10 2h4l.6 2.4 2.1.9 2.2-1.2 2.8 3-1.3 2.1.8 2.1 2 .7v2.8l-2.4.6-1 2.1 1 2.1-3 2.7-2-1.4-2 .7-.8 2.4H9l-.6-2.4-2.1-.9-2.2 1.1-2.7-2.9 1.3-2.1-.8-2.1-2-.7v-2.8l2.4-.7 1-2.1-1-2.1 3-2.7 2 1.4 2-.7Z" transform="translate(1.5 .1) scale(.91)"/><circle cx="12" cy="12" r="3.6"/>',
  settings:'<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8"/><circle cx="9" cy="6" r="2.2"/><circle cx="15" cy="12" r="2.2"/><circle cx="11" cy="18" r="2.2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  court:'<rect x="1.5" y="4.5" width="21" height="15" rx="1.5"/><path d="M12 4.5v15M6 5v14m12-14v14M1.5 12H6m12 0h4.5"/>',
  racket:'<ellipse cx="15" cy="9" rx="5.5" ry="7.2" transform="rotate(45 15 9)"/><path d="m10 14-7.5 7.5M9 10.5 7.8 16l5.8-1M3 21l3-3" />',
  spark:'<path d="M10 4c.9 5.7 2.3 7.1 8 8-5.7.9-7.1 2.3-8 8-.9-5.7-2.3-7.1-8-8 5.7-.9 7.1-2.3 8-8Zm9-2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  unlock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8-1m-4 9v2"/>',
  edit:'<path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M10 11.5 18.5 3a2.1 2.1 0 0 1 3 3L13 14.5l-4 1z"/>',
  score:'<rect x="2" y="5" width="20" height="15" rx="2.5"/><path d="M7 3v4m10-4v4m-5-1v13M6 11h2v4m8-4h2v4"/>',
  coffee:'<path d="M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h1.5a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',
  check:'<path d="m4 13 5 5L20 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  saved:'<path d="M20 11v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h8M8 11l4 4L22 4"/>',
  undo:'<path d="m9 5-6 6 6 6m-6-6h11q7 0 7 8"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
  photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m3 17 5-5 3 3 4-5 6 7"/><circle cx="9" cy="8" r="1.2"/>',
  refresh:'<path d="M4 9a8 8 0 0 1 14-3l2 3m0-6v6h-6m6 6a8 8 0 0 1-14 3l-2-3m0 6v-6h6"/>',
  bin:'<path d="M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>'
}
function icon(k,n=18){
  return `<svg class="icon" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`
}

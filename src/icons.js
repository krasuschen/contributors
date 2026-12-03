const paths = {
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  history: '<path d="M3 12a9 9 0 1 1 3 6.7M3 5v7h7m2-5v5l3 2"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16m-5-8h2m6 0h2"/>',
  pull: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 8v8m12 0v-5a4 4 0 0 0-4-4h-2m2-2-2 2 2 2"/>',
  external: '<path d="M13 5h6v6m0-6-8 8m8 1v5H5V5h5"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1"/><path d="m21 16-5-5-8 9"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  play: '<path d="m8 5 11 7-11 7Z"/>',
  house: '<path d="m2.5 10.5 9.5-8 9.5 8M5 9v12h14V9M9.5 21v-7h5v7"/>',
  github: '<path d="M9 19c-4.3 1.3-4.3-2.1-6-2.6m12 5v-3.5a3 3 0 0 0-.8-2.4c2.7-.3 5.6-1.3 5.6-6a4.6 4.6 0 0 0-1.2-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.5 1.2a12.2 12.2 0 0 0-6 0C6.5 2.8 5.5 3.1 5.5 3.1a4.3 4.3 0 0 0-.1 3.2 4.6 4.6 0 0 0-1.2 3.2c0 4.7 2.9 5.7 5.6 6a3 3 0 0 0-.8 2.4v3.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/>',
  hair: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 13c5 0 7-2 9-5 2 3 4 4 7 4M6 16v2m12-2v2"/>',
  eyes: '<path d="M2 12s3.5-5 10-5 10 5 10 5-3.5 5-10 5-10-5-10-5Z"/><circle cx="12" cy="12" r="2.2"/>',
  nose: '<path d="M12 4v5l-3.5 5a2.3 2.3 0 0 0 2 3.6H15m-3.5 2.4H15"/>',
  mouth: '<path d="M4 11c3.5 0 5-2 8-1 3-1 4.5 1 8 1-4 5.8-12 5.8-16 0Z"/>',
  ears: '<path d="M8 14c-1.5-1.5-1.5-5.7.2-7.5a5 5 0 0 1 7-.1c1.7 1.6 1.8 4.3 0 6.3-1.3 1.4-2.5 2.1-2.7 4.3-.2 2.6-3.7 3.3-4.7.9M10 11a2.2 2.2 0 0 1 4.3 0"/>',
  body: '<path d="m9 4-5 3-2 5 4 2 1-2v7h10v-7l1 2 4-2-2-5-5-3a3 3 0 0 1-6 0Z"/>',
  arms: '<path d="m5 18 3-3 2-6 3-3 3 1-2 3-1 3 4-1 2 1-3 5-5 2-3 1"/>',
  shoes: '<path d="M4 8h6l2 4 5 2c2 1 3 2 3 4H4c-1 0-2-1-2-2v-4c0-2 1-4 2-4Z"/><path d="M3 15h15m-5-3-1 2"/>',
  extras: '<path d="M12 2.5 14.8 9l6.7.6-5.1 4.4 1.5 6.5-5.9-3.4-5.9 3.4 1.5-6.5-5.1-4.4 6.7-.6L12 2.5Z"/>',
  skin: '<path d="M12 3c2.5 3.8 6 7.1 6 11a6 6 0 0 1-12 0c0-3.9 3.5-7.2 6-11Z"/><path d="M9.4 15.5a2.9 2.9 0 0 0 2.6 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  shuffle: '<path d="M3 6h3c4 0 6 12 10 12h5m-4-4 4 4-4 4M3 18h3c4 0 6-12 10-12h5m-4-4 4 4-4 4"/>',
  undo: '<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  download: '<path d="M12 4v11m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  link: '<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1.5 1.5m2.5 5.5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1.5-1.5"/>',
  brandX: '<path d="m3 3 14 18h4L7 3Zm0 18 7.2-8.1M21 3l-7.4 8.4"/>'
}

export function icon(name, size = 20) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
}

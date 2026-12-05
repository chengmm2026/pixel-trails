/* Original 16×16 pixel icons. No platform-dependent symbol fonts. */
const PixelIcons = (() => {
  const names = { flag: '旗帜', tree: '树木', house: '小屋', camera: '相机' };
  const shapes = {
    flag: '<path fill="#79533c" d="M3 1h2v14H3zM2 14h5v2H2z"/><path fill="#c56a48" d="M5 2h8v2h-2v3h2v2H5z"/><path fill="#f5cd72" d="M5 2h6v2H5z"/>',
    tree: '<path fill="#825739" d="M7 10h3v6H7z"/><path fill="#426e40" d="M6 1h4v2h2v3h2v5H2V6h2V3h2z"/><path fill="#87ad53" d="M6 2h3v2H6zM4 5h5v2H4z"/><path fill="#315538" d="M3 10h10v2H3z"/>',
    house: '<path fill="#854d35" d="M7 1h2v2h2v2h2v2h2v2H1V7h2V5h2V3h2z"/><path fill="#e6b769" d="M3 9h10v7H3z"/><path fill="#624735" d="M7 11h3v5H7z"/><path fill="#5b94a1" d="M4 10h2v3H4z"/><path fill="#c56a48" d="M5 5h6v2H5z"/>',
    camera: '<path fill="#4b605e" d="M5 2h6v2h4v10H1V4h4z"/><path fill="#c4c9b5" d="M6 6h5v6H6zM5 7h7v4H5z"/><path fill="#548a9c" d="M7 7h3v4H7z"/><path fill="#f5cd72" d="M2 5h2v2H2z"/><path fill="#2e4547" d="M1 13h14v2H1z"/>'
  };
  function markup(kind) {
    const key = shapes[kind] ? kind : 'flag';
    return `<svg class="pixel-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${shapes[key]}</svg>`;
  }
  function create(kind) {
    const span = document.createElement('span');
    span.className = 'place-symbol';
    span.title = names[kind] || names.flag;
    span.innerHTML = markup(kind);
    return span;
  }
  return { markup, create, names };
})();

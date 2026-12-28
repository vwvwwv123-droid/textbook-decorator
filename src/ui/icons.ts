// 선 아이콘 (24×24)
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  pdf: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>',
  settings: '<path d="M10.3 4.8L10.5 1.9L13.5 1.9L13.7 4.8L15.9 5.7L18.1 3.8L20.2 5.9L18.3 8.1L19.2 10.3L22.1 10.5L22.1 13.5L19.2 13.7L18.3 15.9L20.2 18.1L18.1 20.2L15.9 18.3L13.7 19.2L13.5 22.1L10.5 22.1L10.3 19.2L8.1 18.3L5.9 20.2L3.8 18.1L5.7 15.9L4.8 13.7L1.9 13.5L1.9 10.5L4.8 10.3L5.7 8.1L3.8 5.9L5.9 3.8L8.1 5.7z"/><circle cx="12" cy="12" r="3.2"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  more: '<circle cx="5" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="19" cy="12" r=".8"/>',
  list: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  find: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  edit: '<path d="M5 5h9M5 10h6M5 15h4M12 19l1-3 6-6 2 2-6 6z"/>',
  look: '<path d="M3 19L8 6l5 13M5 14.5h6"/><circle cx="18" cy="15.500" r="3.200"/><path d="M21.200 12v7"/>',
  view: '<path d="M4 5h6v14H4zM14 5h6v6h-6zM14 15h6v4h-6z"/>',
  brush: '<path d="M5 19c0-4 2-5 4-5l2 2c0 3-3 4-6 3M10 13l8-9 2 2-8 9z"/>',
  tag: '<path d="M4 12V5h7l9 9-7 7zM8 9h.01"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};

export function icon(name: keyof typeof PATHS): HTMLElement {
  const el = document.createElement('span');
  el.className = 'icon';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="0 0 24 24">${PATHS[name]}</svg>`;
  return el;
}

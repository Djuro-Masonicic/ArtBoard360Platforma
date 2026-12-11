import { designs, scenarios, renderEmail } from './templates.js';

const gallery = document.querySelector('#gallery');
const dialog = document.querySelector('#design-dialog');
const fullFrame = document.querySelector('#full-frame');
const preview = document.querySelector('#full-preview');
const params = new URLSearchParams(location.search);
const storageKey = 'artboard-email-design-favorites-v1';
let scenario = Object.hasOwn(scenarios, params.get('s')) ? params.get('s') : 'purchase';
let view = params.get('v') === 'mobile' ? 'mobile' : 'desktop';
let currentId = null;
let onlyFavorites = false;
let favorites = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) favorites = new Set(saved.filter(id => designs.some(design => design.id === id)));
} catch { /* The gallery also works with storage disabled. */ }
const number = id => String(id).padStart(2, '0');

function fitThumbnail(canvas) {
  const iframe = canvas.querySelector('iframe');
  if (!iframe) return;
  const base = view === 'mobile' ? 360 : 620;
  const scale = Math.min(1, canvas.clientWidth / base);
  iframe.style.width = `${base}px`;
  iframe.style.height = '1500px';
  iframe.style.left = `${Math.max(0, (canvas.clientWidth - base * scale) / 2)}px`;
  iframe.style.transform = `scale(${scale})`;
}
const resize = new ResizeObserver(entries => entries.forEach(entry => fitThumbnail(entry.target)));

function syncView() {
  document.querySelectorAll('[data-view]').forEach(button => {
    if (button.tagName === 'BUTTON') button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
  gallery.querySelectorAll('.thumbnail-canvas').forEach(fitThumbnail);
  preview.dataset.view = view;
  if (dialog.open) requestAnimationFrame(fitFullPreview);
}

function fitFullPreview() {
  if (!fullFrame.contentDocument?.body) return;
  const table = fullFrame.contentDocument.body.lastElementChild;
  if (!table) return;
  fullFrame.style.height = `${Math.ceil(table.getBoundingClientRect().height) + 2}px`;
}

function updateFavoriteControls() {
  document.querySelector('#favorites-count').textContent = favorites.size;
  document.querySelectorAll('.design-card').forEach(card => {
    const selected = favorites.has(Number(card.dataset.id));
    card.classList.toggle('is-favorite', selected);
    const button = card.querySelector('.star');
    button.setAttribute('aria-pressed', String(selected));
    button.textContent = selected ? '★' : '☆';
    button.setAttribute('aria-label', `${selected ? 'Ukloni iz izdvojenih' : 'Izdvoji'} dizajn ${number(card.dataset.id)}`);
  });
  const selected = favorites.has(currentId);
  const button = document.querySelector('#dialog-favorite');
  button.setAttribute('aria-pressed', String(selected));
  button.textContent = selected ? '★ Izdvojen dizajn' : '☆ Izdvoji dizajn';
}

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
  try { localStorage.setItem(storageKey, JSON.stringify([...favorites])); } catch { /* Optional preference. */ }
  if (onlyFavorites) renderGallery(); else updateFavoriteControls();
}

function renderGallery() {
  resize.disconnect();
  const visible = designs.filter(design => !onlyFavorites || favorites.has(design.id));
  gallery.replaceChildren();
  for (const design of visible) {
    const card = document.createElement('article');
    card.className = 'design-card';
    card.dataset.id = design.id;
    card.innerHTML = `<header class="card-head"><div class="card-name"><span class="design-number">${number(design.id)}</span><h2>${design.name}</h2></div><button type="button" class="star" aria-pressed="false" aria-label="Izdvoji dizajn ${number(design.id)}">☆</button></header><button type="button" class="thumbnail-button" aria-label="Otvori dizajn ${number(design.id)} — ${design.name}"><span class="thumbnail-canvas"></span></button><div class="card-info"><p>${design.description}</p><button type="button" class="open-design">Otvori ↗</button></div>`;
    const iframe = document.createElement('iframe');
    iframe.title = `Dizajn ${number(design.id)} — ${design.name}`;
    iframe.setAttribute('sandbox', 'allow-same-origin');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.loading = 'lazy';
    iframe.srcdoc = renderEmail(design.id, scenario);
    const canvas = card.querySelector('.thumbnail-canvas');
    canvas.append(iframe);
    gallery.append(card);
    resize.observe(canvas);
    fitThumbnail(canvas);
    card.querySelector('.star').addEventListener('click', () => toggleFavorite(design.id));
    card.querySelector('.thumbnail-button').addEventListener('click', () => openDesign(design.id));
    card.querySelector('.open-design').addEventListener('click', () => openDesign(design.id));
  }
  document.querySelector('#visible-count').textContent = `${visible.length} ${visible.length === 1 ? 'dizajn' : 'dizajna'}`;
  document.querySelector('#empty-state').hidden = visible.length !== 0;
  document.querySelector('#favorites-filter').setAttribute('aria-pressed', String(onlyFavorites));
  updateFavoriteControls();
}

function saveUrl() {
  const query = new URLSearchParams();
  if (currentId) query.set('d', number(currentId));
  if (scenario !== 'purchase') query.set('s', scenario);
  if (view !== 'desktop') query.set('v', view);
  history.replaceState(null, '', location.pathname + (query.size ? `?${query}` : ''));
}

function openDesign(id) {
  const design = designs.find(item => item.id === Number(id));
  if (!design) return;
  currentId = design.id;
  document.querySelector('#dialog-index').textContent = `DIZAJN ${number(design.id)} / 20`;
  document.querySelector('#dialog-title').textContent = design.name;
  document.querySelector('#mail-subject').textContent = scenarios[scenario].subject;
  fullFrame.title = `ArtBoard mejl — ${number(design.id)} ${design.name}`;
  fullFrame.onload = fitFullPreview;
  fullFrame.srcdoc = renderEmail(design.id, scenario);
  fullFrame.style.height = '900px';
  preview.scrollTop = 0;
  preview.dataset.view = view;
  if (!dialog.open) dialog.showModal();
  document.body.style.overflow = 'hidden';
  updateFavoriteControls();
  saveUrl();
}

function moveDesign(direction) {
  const index = designs.findIndex(design => design.id === currentId);
  openDesign(designs[(index + direction + designs.length) % designs.length].id);
}

document.querySelector('#scenario').value = scenario;
document.querySelector('#scenario').addEventListener('change', event => {
  scenario = event.target.value;
  renderGallery();
  if (currentId) openDesign(currentId); else saveUrl();
});
document.querySelectorAll('button[data-view]').forEach(button => button.addEventListener('click', () => {
  view = button.dataset.view;
  syncView();
  saveUrl();
}));
document.querySelector('#favorites-filter').addEventListener('click', () => { onlyFavorites = !onlyFavorites; renderGallery(); });
document.querySelector('#show-all').addEventListener('click', () => { onlyFavorites = false; renderGallery(); });
document.querySelector('#dialog-favorite').addEventListener('click', () => toggleFavorite(currentId));
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
document.querySelector('#previous-design').addEventListener('click', () => moveDesign(-1));
document.querySelector('#next-design').addEventListener('click', () => moveDesign(1));
dialog.addEventListener('close', () => { currentId = null; document.body.style.overflow = ''; saveUrl(); });
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
document.addEventListener('keydown', event => {
  if (!dialog.open) return;
  if (event.key === 'ArrowRight') { event.preventDefault(); moveDesign(1); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveDesign(-1); }
});
window.addEventListener('resize', () => { if (dialog.open) requestAnimationFrame(fitFullPreview); });

renderGallery();
syncView();
if (params.get('d')) openDesign(Number(params.get('d')));

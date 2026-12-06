import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDbAMt6e-bvMd-HlqApb6i7G3OsiknksUY',
  authDomain: 'resepmu-c83fe.firebaseapp.com',
  projectId: 'resepmu-c83fe',
  storageBucket: 'resepmu-c83fe.firebasestorage.app',
  messagingSenderId: '94035035742',
  appId: '1:94035035742:web:5851482916b8715a4b96cf'
};

const AUTH_ERROR_MESSAGE = 'Error gagal melakukan login atau gagal membuat akun';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

let currentUser = null;
let authMode = 'login';
let allRecipes = [];
let activeRecipeId = null;
let activeFolderType = null;
let activeLightboxUrl = '';
let sharedRecipe = null;
let sharedRecipePhotos = [];
let pendingSaveShared = false;
const videoMetaCache = new Map();

function renderBrandLogos() {
  const logoHtml = `
    <span class="logo-mark">
      <span class="logo-icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
          <path d="M18 27c0-6.2 6.2-11 14-11s14 4.8 14 11c0 3.8-2.1 7.1-5.2 9v10H23.2V36c-3.1-1.9-5.2-5.2-5.2-9z" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4.5" stroke-linejoin="round"/>
          <rect x="23" y="48" width="18" height="5" rx="2.5" fill="#D9592C" stroke="#1A1A1A" stroke-width="3.5"/>
        </svg>
      </span>
      <span class="logo-wordmark">Dapur<span class="logo-accent">Kita</span></span>
    </span>
  `;

  document.querySelectorAll('[data-brand-logo]').forEach(el => {
    el.innerHTML = logoHtml;
  });
}

function hideBootSplash() {
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  setTimeout(() => {
    splash.classList.add('fade-out');
    setTimeout(() => splash.classList.add('hidden'), 300);
  }, 350);
}

renderBrandLogos();
hideBootSplash();

function showAuthAlert(msg = AUTH_ERROR_MESSAGE) {
  const el = document.getElementById('auth-alert');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function getSharedRecipeIdFromUrl() {
  return new URLSearchParams(window.location.search).get('resep') || '';
}

function getShareLink(recipeId) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('resep', recipeId);
  return url.toString();
}

async function openSharedRecipe(recipeId) {
  const notice = document.getElementById('shared-notice');
  const titleEl = document.getElementById('shared-title');
  const saveWrap = document.getElementById('shared-save-wrap');
  const saveBtn = document.getElementById('btn-save-shared');

  document.getElementById('view-auth').classList.add('hidden');
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('view-shared').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  notice.textContent = 'Membuka resep yang dibagikan...';
  titleEl.textContent = 'Memuat resep';
  saveWrap.classList.add('hidden');
  saveBtn.disabled = true;
  sharedRecipe = null;
  renderSharedPhotos([]);
  renderSharedVideoRefList('shared-videos-list', []);
  renderSharedArticleRefList('shared-articles-list', []);

  try {
    const snap = await getDoc(doc(db, 'sharedRecipes', recipeId));
    if (!snap.exists()) {
      titleEl.textContent = 'Resep Tidak Ditemukan';
      notice.textContent = 'Tautan resep tidak ditemukan atau sudah dihapus.';
      return;
    }

    const data = snap.data();
    sharedRecipe = { id: snap.id, ...data };
    notice.textContent = 'Resep dibagikan oleh si pemilik. Kamu bisa melihatnya tanpa masuk.';
    titleEl.textContent = data.title || 'Resep Tanpa Judul';
    document.getElementById('shared-category').innerHTML = `<span class="pill-dot"></span> ${escapeHtml(data.category || 'Resep')}`;
    document.getElementById('shared-ingredients').textContent = data.ingredients || '-';
    document.getElementById('shared-steps').textContent = data.steps || '-';

    const notesBox = document.getElementById('shared-notes-box');
    if (data.notes) {
      document.getElementById('shared-notes').textContent = data.notes;
      notesBox.classList.remove('hidden');
    } else {
      notesBox.classList.add('hidden');
    }

    const videos = Array.isArray(data.videoUrls) ? data.videoUrls : [];
    const articles = Array.isArray(data.articleUrls) ? data.articleUrls : [];
    renderSharedVideoRefList('shared-videos-list', videos);
    renderSharedArticleRefList('shared-articles-list', articles);
    renderSharedPhotos(Array.isArray(data.photos) ? data.photos : []);

    saveWrap.classList.remove('hidden');
    saveBtn.disabled = false;
    saveBtn.textContent = currentUser ? 'Simpan ke Dapur Saya' : 'Masuk untuk Menyimpan';
  } catch (err) {
    titleEl.textContent = 'Gagal Memuat Resep';
    notice.textContent = 'Gagal memuat resep: ' + err.message;
  }
}

function renderSharedPhotos(photos) {
  sharedRecipePhotos = Array.isArray(photos) ? photos : [];
  const resCount = sharedRecipePhotos.filter(p => p.type === 'result').length;
  const procCount = sharedRecipePhotos.filter(p => p.type !== 'result').length;
  document.getElementById('shared-count-result').textContent = `${resCount} foto`;
  document.getElementById('shared-count-process').textContent = `${procCount} foto`;
  document.getElementById('shared-folder-view').classList.add('hidden');
  document.getElementById('shared-folder-photos').innerHTML = '';
  document.getElementById('shared-folder-status').textContent = '';
}

function openSharedFolder(type) {
  const isResult = type === 'result';
  const photos = sharedRecipePhotos.filter(p => (isResult ? p.type === 'result' : p.type !== 'result'));
  const title = isResult ? 'Folder: Hasil Akhir' : 'Folder: Proses';
  document.getElementById('shared-folder-title').textContent = title;
  document.getElementById('shared-folder-status').textContent = `${photos.length} gambar tersimpan`;

  const grid = document.getElementById('shared-folder-photos');
  if (!photos.length) {
    grid.innerHTML = `<div class="sheet-card" style="grid-column:1/-1;text-align:center;"><p class="muted-text">Belum ada foto di folder ini.</p></div>`;
  } else {
    grid.innerHTML = photos.map((p, idx) => `
      <div class="gallery-card">
        <img src="${escapeHtml(p.url)}" alt="Foto ${idx + 1}" class="gallery-img shared-photo-img" data-url="${escapeHtml(p.url)}" />
      </div>
    `).join('');

    grid.querySelectorAll('.shared-photo-img').forEach(img => {
      img.addEventListener('click', () => openLightbox(img.dataset.url));
    });
  }

  document.getElementById('shared-folder-view').classList.remove('hidden');
}

document.getElementById('shared-folder-result').addEventListener('click', () => openSharedFolder('result'));
document.getElementById('shared-folder-process').addEventListener('click', () => openSharedFolder('process'));
document.getElementById('shared-folder-close').addEventListener('click', () => {
  document.getElementById('shared-folder-view').classList.add('hidden');
});

function renderSharedVideoRefList(containerId, urls) {
  const wrap = document.getElementById(containerId);
  if (!urls.length) {
    wrap.innerHTML = `<p class="muted-text">Belum ada video ditambahkan.</p>`;
    return;
  }

  wrap.innerHTML = urls.map((url, idx) => {
    const vid = extractYouTubeId(url);
    const initialThumb = vid
      ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg`
      : 'https://placehold.co/320x180/F4EAE0/1A1A1A?text=Video';

    return `
      <div class="video-ref-card" data-shared-video-idx="${idx}">
        <div class="video-thumb-box">
          <img src="${initialThumb}" alt="Preview Video" class="video-thumb-img" />
          <span class="video-play-badge">▶</span>
        </div>
        <div class="video-ref-body">
          <div class="video-ref-title">Memuat judul video...</div>
          <div class="video-ref-sub">YouTube</div>
          <div class="ref-actions">
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">Buka Video ↗</a>
            <button type="button" class="btn btn-ghost btn-xs btn-copy-ref" data-copy-url="${escapeHtml(url)}">Salin Link</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  wrap.querySelectorAll('.btn-copy-ref').forEach(btn => {
    btn.addEventListener('click', () => copyTextWithFeedback(btn.dataset.copyUrl, btn));
  });

  urls.forEach(async (url, idx) => {
    const meta = await fetchYouTubeMetadata(url);
    const card = wrap.querySelector(`[data-shared-video-idx="${idx}"]`);
    if (!card) return;
    card.querySelector('.video-ref-title').textContent = meta.title;
    card.querySelector('.video-ref-sub').textContent = meta.author;
    card.querySelector('.video-thumb-img').src = meta.thumb;
  });
}

function renderSharedArticleRefList(containerId, urls) {
  const wrap = document.getElementById(containerId);
  if (!urls.length) {
    wrap.innerHTML = `<p class="muted-text">Belum ada artikel ditambahkan.</p>`;
    return;
  }

  wrap.innerHTML = urls.map(url => `
    <div class="ref-item">
      <span class="ref-url">${escapeHtml(url)}</span>
      <div class="ref-actions">
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">Buka Artikel ↗</a>
        <button type="button" class="btn btn-ghost btn-xs btn-copy-ref" data-copy-url="${escapeHtml(url)}">Salin Link</button>
      </div>
    </div>
  `).join('');

  wrap.querySelectorAll('.btn-copy-ref').forEach(btn => {
    btn.addEventListener('click', () => copyTextWithFeedback(btn.dataset.copyUrl, btn));
  });
}

function buildSharedPayload(recipe) {
  return {
    sourceRecipeId: recipe.id,
    ownerUserId: recipe.userId || currentUser?.uid || '',
    title: recipe.title || '',
    category: recipe.category || '',
    ingredients: recipe.ingredients || '',
    steps: recipe.steps || '',
    notes: recipe.notes || '',
    videoUrls: getRecipeVideos(recipe),
    articleUrls: getRecipeArticles(recipe),
    photos: Array.isArray(recipe.photos) ? recipe.photos : [],
    sharedAt: serverTimestamp()
  };
}

async function publishSharedRecipe(recipe) {
  const payload = buildSharedPayload(recipe);
  await setDoc(doc(db, 'sharedRecipes', recipe.id), payload);
  return getShareLink(recipe.id);
}

async function syncSharedRecipeIfExists(recipe) {
  try {
    const sharedRef = doc(db, 'sharedRecipes', recipe.id);
    const snap = await getDoc(sharedRef);
    if (snap.exists()) {
      await setDoc(sharedRef, buildSharedPayload(recipe));
    }
  } catch (_) {}
}

async function saveSharedRecipeToMyKitchen() {
  if (!sharedRecipe || !currentUser) {
    pendingSaveShared = true;
    document.getElementById('view-shared').classList.add('hidden');
    document.getElementById('view-auth').classList.remove('hidden');
    showAuthAlert('Masuk atau daftar dulu untuk menyimpan resep ini ke dapurmu.');
    return;
  }

  const btn = document.getElementById('btn-save-shared');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';
  try {
    const payload = {
      userId: currentUser.uid,
      title: sharedRecipe.title || '',
      category: sharedRecipe.category || 'Masakan Utama',
      ingredients: sharedRecipe.ingredients || '',
      steps: sharedRecipe.steps || '',
      notes: sharedRecipe.notes || '',
      videoUrls: Array.isArray(sharedRecipe.videoUrls) ? sharedRecipe.videoUrls : [],
      articleUrls: Array.isArray(sharedRecipe.articleUrls) ? sharedRecipe.articleUrls : [],
      photos: Array.isArray(sharedRecipe.photos) ? sharedRecipe.photos : [],
      sharedFrom: sharedRecipe.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const savedDoc = await addDoc(collection(db, 'recipes'), payload);
    await loadRecipes();

    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('resep');
    window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

    sharedRecipe = null;
    pendingSaveShared = false;
    document.getElementById('view-shared').classList.add('hidden');
    document.getElementById('view-auth').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    openDetail(savedDoc.id);
  } catch (err) {
    alert('Gagal menyimpan resep: ' + err.message);
    btn.disabled = false;
    btn.textContent = currentUser ? 'Simpan ke Dapur Saya' : 'Masuk untuk Menyimpan';
  }
}

function showFormAlert(msg) {
  const el = document.getElementById('form-alert');
  el.textContent = msg;
  el.classList.remove('hidden');
}

document.getElementById('toggle-password').addEventListener('click', () => {
  const input = document.getElementById('auth-password');
  const eyeOpen = document.getElementById('eye-open');
  const eyeClosed = document.getElementById('eye-closed');
  const isHidden = input.type === 'password';

  input.type = isHidden ? 'text' : 'password';
  eyeOpen.classList.toggle('hidden', !isHidden);
  eyeClosed.classList.toggle('hidden', isHidden);
});

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-register').classList.toggle('active', mode === 'register');
  document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Masuk ke Dapur' : 'Daftar Akun';
  document.getElementById('auth-alert').classList.add('hidden');
}

document.getElementById('tab-login').addEventListener('click', () => setAuthMode('login'));
document.getElementById('tab-register').addEventListener('click', () => setAuthMode('register'));

document.getElementById('btn-google-login').addEventListener('click', async () => {
  document.getElementById('auth-alert').classList.add('hidden');
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (_) {
    showAuthAlert(AUTH_ERROR_MESSAGE);
  }
});

document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  document.getElementById('auth-alert').classList.add('hidden');

  try {
    if (authMode === 'login') {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      await createUserWithEmailAndPassword(auth, email, password);
      showAuthAlert('Akun berhasil dibuat.');
    }
  } catch (_) {
    showAuthAlert(AUTH_ERROR_MESSAGE);
  }
});

onAuthStateChanged(auth, (user) => {
  const sharedId = getSharedRecipeIdFromUrl();
  if (user && pendingSaveShared && sharedRecipe) {
    currentUser = user;
    document.getElementById('view-auth').classList.add('hidden');
    document.getElementById('view-shared').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    pendingSaveShared = false;
    saveSharedRecipeToMyKitchen();
    return;
  }

  if (sharedId) {
    document.getElementById('view-auth').classList.add('hidden');
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('view-shared').classList.remove('hidden');
    if (user) {
      currentUser = user;
      openSharedRecipe(sharedId);
      loadRecipes();
    } else {
      currentUser = null;
      openSharedRecipe(sharedId);
    }
    return;
  }

  if (user) {
    currentUser = user;
    document.getElementById('view-auth').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    if (pendingSaveShared && sharedRecipe) {
      pendingSaveShared = false;
      document.getElementById('view-shared').classList.remove('hidden');
      saveSharedRecipeToMyKitchen();
      return;
    }
    loadRecipes();
  } else {
    currentUser = null;
    document.getElementById('view-auth').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
  }
});

function navigate(viewName) {
  ['view-dashboard', 'view-form', 'view-detail', 'view-folder', 'view-shared'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(`view-${viewName}`).classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('btn-copy-share-link').addEventListener('click', async (e) => {
  const link = document.getElementById('share-link-input').value;
  if (!link) return;
  const btn = e.currentTarget;
  const original = btn.innerHTML;
  const showCopied = () => {
    btn.classList.add('copied');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  };
  try {
    await navigator.clipboard.writeText(link);
    showCopied();
  } catch (_) {
    const temp = document.createElement('input');
    temp.value = link;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
    showCopied();
  }
  setTimeout(() => {
    btn.classList.remove('copied');
    btn.innerHTML = original;
  }, 1600);
});

document.getElementById('btn-share-wa').addEventListener('click', () => {
  const link = document.getElementById('share-link-input').value;
  if (!link) return;
  const text = `Lihat resep ini dari DapurKita: ${document.getElementById('detail-title').textContent}\n${link}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
});

document.getElementById('btn-close-share').addEventListener('click', () => {
  document.getElementById('share-panel').classList.add('hidden');
});

document.getElementById('btn-save-shared').addEventListener('click', saveSharedRecipeToMyKitchen);

document.getElementById('btn-logout').addEventListener('click', async () => {
  pendingSaveShared = false;
  await signOut(auth);
});

document.getElementById('brand-home').addEventListener('click', (e) => {
  e.preventDefault();
  navigate('dashboard');
});
document.getElementById('btn-open-form').addEventListener('click', () => openForm());
document.getElementById('btn-cancel-form').addEventListener('click', () => navigate('dashboard'));
document.getElementById('btn-back-detail').addEventListener('click', () => navigate('dashboard'));
document.getElementById('btn-back-to-detail').addEventListener('click', () => {
  if (activeRecipeId) openDetail(activeRecipeId);
  else navigate('dashboard');
});
document.getElementById('search-input').addEventListener('input', renderRecipes);
document.getElementById('category-filter').addEventListener('change', renderRecipes);

function formatTimestamp(ts, withTime = true) {
  if (!ts) return '';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  if (!withTime) return datePart;
  const timePart = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit'
  });
  return `${datePart}, ${timePart}`;
}

function createLinkRow(containerId, placeholder, value = '') {
  const container = document.getElementById(containerId);
  const row = document.createElement('div');
  row.className = 'link-row';

  const input = document.createElement('input');
  input.type = 'url';
  input.className = 'form-control link-input';
  input.placeholder = placeholder;
  input.value = value;

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'btn btn-ghost btn-xs';
  removeBtn.textContent = '✕';
  removeBtn.addEventListener('click', () => {
    if (container.children.length > 1) {
      row.remove();
    } else {
      input.value = '';
    }
  });

  row.appendChild(input);
  row.appendChild(removeBtn);
  container.appendChild(row);
}

function populateLinkInputs(videoUrls, articleUrls) {
  const vList = document.getElementById('video-links-list');
  const aList = document.getElementById('article-links-list');
  vList.innerHTML = '';
  aList.innerHTML = '';

  const vids = videoUrls && videoUrls.length ? videoUrls : [''];
  const arts = articleUrls && articleUrls.length ? articleUrls : [''];

  vids.forEach(u => createLinkRow('video-links-list', 'https://youtube.com/...', u));
  arts.forEach(u => createLinkRow('article-links-list', 'https://artikel-resep.com/...', u));
}

document.getElementById('btn-add-video').addEventListener('click', () => {
  createLinkRow('video-links-list', 'https://youtube.com/...');
});

document.getElementById('btn-add-article').addEventListener('click', () => {
  createLinkRow('article-links-list', 'https://artikel-resep.com/...');
});

function collectLinks(containerId) {
  return Array.from(document.querySelectorAll(`#${containerId} .link-input`))
    .map(el => el.value.trim())
    .filter(Boolean);
}

async function loadRecipes() {
  if (!currentUser) return;
  const q = query(collection(db, 'recipes'), where('userId', '==', currentUser.uid));
  const snap = await getDocs(q);

  allRecipes = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const timeA = a.updatedAt?.seconds || a.createdAt?.seconds || 0;
      const timeB = b.updatedAt?.seconds || b.createdAt?.seconds || 0;
      return timeB - timeA;
    });

  const totalPhotos = allRecipes.reduce((acc, r) => acc + (Array.isArray(r.photos) ? r.photos.length : 0), 0);
  document.getElementById('stat-total-recipes').textContent = allRecipes.length;
  document.getElementById('stat-total-photos').textContent = totalPhotos;
  renderRecipes();
}

function getRecipeVideos(recipe) {
  if (Array.isArray(recipe.videoUrls)) return recipe.videoUrls;
  return recipe.videoUrl ? [recipe.videoUrl] : [];
}

function getRecipeArticles(recipe) {
  if (Array.isArray(recipe.articleUrls)) return recipe.articleUrls;
  return recipe.articleUrl ? [recipe.articleUrl] : [];
}

function renderRecipes() {
  const keyword = document.getElementById('search-input').value.toLowerCase();
  const category = document.getElementById('category-filter').value;
  const grid = document.getElementById('recipe-grid');

  const filtered = allRecipes.filter(r => {
    const matchText = (r.title || '').toLowerCase().includes(keyword) || (r.ingredients || '').toLowerCase().includes(keyword);
    const matchCat = category === 'ALL' || r.category === category;
    return matchText && matchCat;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="sheet-card" style="grid-column:1/-1;text-align:center;padding:36px;">
      <h3>Belum ada resep</h3>
      <p class="muted-text" style="margin-top:6px;">Klik "+ Resep Baru" untuk mulai mencatat.</p>
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map(recipe => {
    const photos = Array.isArray(recipe.photos) ? recipe.photos : [];
    const mainPhoto = photos.find(p => p.type === 'result') || photos[0];
    const thumb = mainPhoto ? mainPhoto.url : 'https://placehold.co/600x400/F4EAE0/1A1A1A?text=Resep';
    const vCount = getRecipeVideos(recipe).length;
    const aCount = getRecipeArticles(recipe).length;

    const editedText = formatTimestamp(recipe.updatedAt, false);
    const createdText = formatTimestamp(recipe.createdAt, false);
    const dateLabel = editedText
      ? `Diedit ${editedText}`
      : (createdText ? `Dibuat ${createdText}` : 'Baru saja');

    return `
      <article class="recipe-card" data-id="${recipe.id}">
        <img class="card-thumb" src="${thumb}" alt="${escapeHtml(recipe.title)}" />
        <div class="card-body">
          <div><span class="pill-badge">${escapeHtml(recipe.category)}</span></div>
          <h3 class="card-title">${escapeHtml(recipe.title)}</h3>
          <div class="card-date">${escapeHtml(dateLabel)}</div>
          <div class="card-meta">
            <span class="tag-mini">${photos.length} Foto</span>
            ${vCount ? `<span class="tag-mini">${vCount} Video</span>` : ''}
            ${aCount ? `<span class="tag-mini">${aCount} Artikel</span>` : ''}
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.recipe-card').forEach(card => {
    card.addEventListener('click', () => openDetail(card.dataset.id));
  });
}

let removedPhotoIndices = new Set();

function renderExistingPhotos(photos) {
  const existingWrap = document.getElementById('existing-photos-wrap');
  const existingGrid = document.getElementById('existing-photos-grid');

  if (!Array.isArray(photos) || !photos.length) {
    existingWrap.classList.add('hidden');
    existingGrid.innerHTML = '';
    return;
  }

  existingWrap.classList.remove('hidden');
  existingGrid.innerHTML = photos.map((p, idx) => {
    const isRemoved = removedPhotoIndices.has(idx);
    const badgeText = isRemoved ? 'Dihapus' : (p.type === 'result' ? 'Hasil' : 'Proses');
    const actionLabel = isRemoved ? 'Batal' : '✕';

    return `
      <div class="mini-thumb-item ${isRemoved ? 'mini-thumb-removed' : ''}">
        <img src="${p.url}" alt="Foto ${idx + 1}" />
        <span class="mini-tag">${badgeText}</span>
        <button type="button" class="mini-thumb-remove" data-photo-idx="${idx}" title="${isRemoved ? 'Batalkan hapus' : 'Hapus foto'}">${actionLabel}</button>
      </div>
    `;
  }).join('');

  existingGrid.querySelectorAll('.mini-thumb-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.photoIdx);
      if (removedPhotoIndices.has(idx)) {
        removedPhotoIndices.delete(idx);
      } else {
        removedPhotoIndices.add(idx);
      }
      renderExistingPhotos(photos);
    });
  });
}

function openForm(recipe = null) {
  document.getElementById('recipe-form').reset();
  document.getElementById('form-alert').classList.add('hidden');
  removedPhotoIndices = new Set();

  if (recipe) {
    document.getElementById('form-heading').textContent = 'Edit Resep';
    document.getElementById('recipe-id').value = recipe.id;
    document.getElementById('recipe-title').value = recipe.title || '';
    document.getElementById('recipe-category').value = recipe.category || 'Masakan Utama';
    document.getElementById('recipe-ingredients').value = recipe.ingredients || '';
    document.getElementById('recipe-steps').value = recipe.steps || '';
    document.getElementById('recipe-notes').value = recipe.notes || '';
    populateLinkInputs(getRecipeVideos(recipe), getRecipeArticles(recipe));
    renderExistingPhotos(recipe.photos || []);
  } else {
    document.getElementById('form-heading').textContent = 'Catat Resep Baru';
    document.getElementById('recipe-id').value = '';
    renderExistingPhotos([]);
    populateLinkInputs([''], ['']);
  }

  navigate('form');
}

function compressToBase64(file, maxWidth = 560, quality = 0.62) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
    };
    reader.onerror = reject;
  });
}

document.getElementById('recipe-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('save-recipe-btn');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';
  document.getElementById('form-alert').classList.add('hidden');

  try {
    const existingId = document.getElementById('recipe-id').value;
    const oldRecipe = existingId ? allRecipes.find(r => r.id === existingId) : null;
    const keptOldPhotos = (oldRecipe && Array.isArray(oldRecipe.photos))
      ? oldRecipe.photos.filter((_, idx) => !removedPhotoIndices.has(idx))
      : [];
    const photos = [...keptOldPhotos];

    const resultFiles = Array.from(document.getElementById('photo-result').files);
    for (const file of resultFiles) {
      const url = await compressToBase64(file);
      photos.unshift({ url, type: 'result' });
    }

    const processFiles = Array.from(document.getElementById('photo-process').files);
    for (const file of processFiles) {
      const url = await compressToBase64(file);
      photos.push({ url, type: 'process' });
    }

    const payload = {
      userId: currentUser.uid,
      title: document.getElementById('recipe-title').value.trim(),
      category: document.getElementById('recipe-category').value,
      ingredients: document.getElementById('recipe-ingredients').value.trim(),
      steps: document.getElementById('recipe-steps').value.trim(),
      notes: document.getElementById('recipe-notes').value.trim(),
      videoUrls: collectLinks('video-links-list'),
      articleUrls: collectLinks('article-links-list'),
      photos
    };

    if (new Blob([JSON.stringify(payload)]).size > 900000) {
      throw new Error('Ukuran total foto melebihi batas dokumen Firestore. Kurangi jumlah foto.');
    }

    let targetId = existingId;
    if (existingId) {
      await updateDoc(doc(db, 'recipes', existingId), {
        ...payload,
        updatedAt: serverTimestamp()
      });
      await syncSharedRecipeIfExists({ id: existingId, ...payload });
    } else {
      const refDoc = await addDoc(collection(db, 'recipes'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      targetId = refDoc.id;
    }

    await loadRecipes();
    openDetail(targetId);
  } catch (err) {
    showFormAlert('Gagal menyimpan: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Resep';
  }
});

function extractYouTubeId(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace('/', '').split('/')[0] || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.searchParams.get('v')) return parsed.searchParams.get('v');
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live'].includes(parts[0]) && parts[1]) return parts[1];
    }
  } catch (_) {}
  return null;
}

async function fetchYouTubeMetadata(url) {
  if (videoMetaCache.has(url)) return videoMetaCache.get(url);

  const videoId = extractYouTubeId(url);
  const fallbackThumb = videoId
    ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
    : 'https://placehold.co/320x180/F4EAE0/1A1A1A?text=Video';

  const fallbackMeta = {
    title: videoId ? 'Video Referensi YouTube' : 'Video Referensi',
    author: 'YouTube',
    thumb: fallbackThumb
  };

  try {
    const res = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(url)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.error && data.title) {
        const meta = {
          title: data.title,
          author: data.author_name || 'YouTube',
          thumb: data.thumbnail_url || fallbackThumb
        };
        videoMetaCache.set(url, meta);
        return meta;
      }
    }
  } catch (_) {}

  videoMetaCache.set(url, fallbackMeta);
  return fallbackMeta;
}

async function copyTextWithFeedback(text, btn, defaultLabel = 'Salin Link') {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Tersalin!';
  } catch (_) {
    const temp = document.createElement('input');
    temp.value = text;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
    btn.textContent = 'Tersalin!';
  }
  setTimeout(() => {
    btn.textContent = defaultLabel;
  }, 1600);
}

function openDetail(recipeId) {
  const recipe = allRecipes.find(r => r.id === recipeId);
  if (!recipe) return;
  activeRecipeId = recipe.id;

  document.getElementById('share-panel').classList.add('hidden');
  document.getElementById('share-link-input').value = '';

  document.getElementById('detail-category').innerHTML = `<span class="pill-dot"></span> ${escapeHtml(recipe.category)}`;
  document.getElementById('detail-title').textContent = recipe.title;

  const createdStr = formatTimestamp(recipe.createdAt, true);
  const updatedStr = formatTimestamp(recipe.updatedAt, true);
  const timeChips = [];
  if (createdStr) timeChips.push(`<span class="time-chip">Dibuat: ${escapeHtml(createdStr)}</span>`);
  if (updatedStr && updatedStr !== createdStr) {
    timeChips.push(`<span class="time-chip">Terakhir diedit: ${escapeHtml(updatedStr)}</span>`);
  }
  document.getElementById('detail-timestamps').innerHTML = timeChips.join('');

  document.getElementById('detail-ingredients').textContent = recipe.ingredients || '-';
  document.getElementById('detail-steps').textContent = recipe.steps || '-';

  const notesBox = document.getElementById('detail-notes-box');
  if (recipe.notes) {
    notesBox.classList.remove('hidden');
    document.getElementById('detail-notes').textContent = recipe.notes;
  } else {
    notesBox.classList.add('hidden');
  }

  const photos = Array.isArray(recipe.photos) ? recipe.photos : [];
  const resCount = photos.filter(p => p.type === 'result').length;
  const procCount = photos.filter(p => p.type !== 'result').length;
  document.getElementById('count-result-photos').textContent = `${resCount} foto`;
  document.getElementById('count-process-photos').textContent = `${procCount} foto`;

  renderVideoRefList('detail-videos-list', getRecipeVideos(recipe));
  renderArticleRefList('detail-articles-list', getRecipeArticles(recipe));

  const shareBtn = document.getElementById('btn-share-detail');
  const shareDefaultHtml = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg><span class="btn-label">Bagikan</span>';
  shareBtn.innerHTML = shareDefaultHtml;
  shareBtn.onclick = async () => {
    shareBtn.disabled = true;
    shareBtn.innerHTML = '<span class="btn-label">Menyiapkan...</span>';
    try {
      const link = await publishSharedRecipe(recipe);
      window.shareLinkForResep = link;
      document.getElementById('share-link-input').value = link;
      document.getElementById('share-panel').classList.remove('hidden');
      shareBtn.innerHTML = shareDefaultHtml;
    } catch (err) {
      alert('Gagal menyiapkan tautan: ' + err.message);
      shareBtn.innerHTML = shareDefaultHtml;
    } finally {
      shareBtn.disabled = false;
    }
  };

  document.getElementById('btn-edit-detail').onclick = () => openForm(recipe);
  document.getElementById('btn-delete-detail').onclick = () => deleteRecipe(recipe.id);

  navigate('detail');
}

function renderVideoRefList(containerId, urls) {
  const wrap = document.getElementById(containerId);
  if (!urls.length) {
    wrap.innerHTML = `<p class="muted-text">Belum ada video ditambahkan.</p>`;
    return;
  }

  wrap.innerHTML = urls.map((url, idx) => {
    const vid = extractYouTubeId(url);
    const initialThumb = vid
      ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg`
      : 'https://placehold.co/320x180/F4EAE0/1A1A1A?text=Video';

    return `
      <div class="video-ref-card" data-video-idx="${idx}">
        <div class="video-thumb-box">
          <img src="${initialThumb}" alt="Preview Video" class="video-thumb-img" />
          <span class="video-play-badge">▶</span>
        </div>
        <div class="video-ref-body">
          <div class="video-ref-title">Memuat judul video...</div>
          <div class="video-ref-sub">YouTube</div>
          <div class="ref-actions">
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">Buka Video ↗</a>
            <button type="button" class="btn btn-ghost btn-xs btn-copy-ref" data-copy-url="${escapeHtml(url)}">Salin Link</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  wrap.querySelectorAll('.btn-copy-ref').forEach(btn => {
    btn.addEventListener('click', () => copyTextWithFeedback(btn.dataset.copyUrl, btn));
  });

  urls.forEach(async (url, idx) => {
    const meta = await fetchYouTubeMetadata(url);
    const card = wrap.querySelector(`[data-video-idx="${idx}"]`);
    if (!card) return;
    card.querySelector('.video-ref-title').textContent = meta.title;
    card.querySelector('.video-ref-sub').textContent = meta.author;
    card.querySelector('.video-thumb-img').src = meta.thumb;
  });
}

function renderArticleRefList(containerId, urls) {
  const wrap = document.getElementById(containerId);
  if (!urls.length) {
    wrap.innerHTML = `<p class="muted-text">Belum ada artikel ditambahkan.</p>`;
    return;
  }

  wrap.innerHTML = urls.map(url => `
    <div class="ref-item">
      <span class="ref-url">${escapeHtml(url)}</span>
      <div class="ref-actions">
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">Buka Artikel ↗</a>
        <button type="button" class="btn btn-ghost btn-xs btn-copy-ref" data-copy-url="${escapeHtml(url)}">Salin Link</button>
      </div>
    </div>
  `).join('');

  wrap.querySelectorAll('.btn-copy-ref').forEach(btn => {
    btn.addEventListener('click', () => copyTextWithFeedback(btn.dataset.copyUrl, btn));
  });
}

document.getElementById('folder-result').addEventListener('click', () => openFolder('result'));
document.getElementById('folder-process').addEventListener('click', () => openFolder('process'));

function openFolder(type) {
  const recipe = allRecipes.find(r => r.id === activeRecipeId);
  if (!recipe) return;
  activeFolderType = type;

  const isResult = type === 'result';
  document.getElementById('folder-view-badge').textContent = recipe.title;
  document.getElementById('folder-view-title').textContent = isResult ? 'Folder: Hasil Akhir' : 'Folder: Proses';

  const photos = (Array.isArray(recipe.photos) ? recipe.photos : []).filter(p =>
    isResult ? p.type === 'result' : p.type !== 'result'
  );

  document.getElementById('folder-view-status').textContent = `${photos.length} gambar tersimpan`;
  const grid = document.getElementById('folder-photos-grid');

  if (!photos.length) {
    grid.innerHTML = `<div class="sheet-card" style="grid-column:1/-1;text-align:center;">
      <p class="muted-text">Belum ada foto di folder ini.</p>
    </div>`;
    navigate('folder');
    return;
  }

  grid.innerHTML = photos.map((p, idx) => `
    <div class="gallery-card">
      <img src="${p.url}" alt="Foto ${idx + 1}" class="gallery-img" data-url="${p.url}" />
      <div class="gallery-actions">
        <button type="button" class="btn btn-ghost btn-xs action-zoom" data-url="${p.url}">Perbesar</button>
        <button type="button" class="btn btn-primary btn-xs action-copy" data-url="${p.url}">Salin</button>
        <button type="button" class="btn btn-accent btn-xs action-dl" data-url="${p.url}" data-idx="${idx + 1}">Download</button>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.gallery-img, .action-zoom').forEach(el => {
    el.addEventListener('click', () => openLightbox(el.dataset.url));
  });

  grid.querySelectorAll('.action-copy').forEach(btn => {
    btn.addEventListener('click', async () => {
      await copyImageUrlOrBlob(btn.dataset.url, (msg) => {
        btn.textContent = msg;
        setTimeout(() => { btn.textContent = 'Salin'; }, 1500);
      });
    });
  });

  grid.querySelectorAll('.action-dl').forEach(btn => {
    btn.addEventListener('click', () => {
      downloadDataUrl(btn.dataset.url, `${type}-${btn.dataset.idx}.jpg`);
    });
  });

  navigate('folder');
}

function openLightbox(url) {
  activeLightboxUrl = url;
  document.getElementById('lightbox-img').src = url;
  document.getElementById('lightbox-feedback').classList.add('hidden');
  document.getElementById('lightbox').classList.remove('hidden');
}

function showLightboxFeedback(msg) {
  const fb = document.getElementById('lightbox-feedback');
  fb.textContent = msg;
  fb.classList.remove('hidden');
}

document.getElementById('lightbox-close').addEventListener('click', () => {
  document.getElementById('lightbox').classList.add('hidden');
});

document.getElementById('lightbox').addEventListener('click', (e) => {
  if (e.target.id === 'lightbox') e.currentTarget.classList.add('hidden');
});

document.getElementById('lightbox-copy').addEventListener('click', async () => {
  await copyImageUrlOrBlob(activeLightboxUrl, (msg) => showLightboxFeedback(msg));
});

document.getElementById('lightbox-download').addEventListener('click', () => {
  if (!activeLightboxUrl) return;
  downloadDataUrl(activeLightboxUrl, `dokumentasi-${activeFolderType || 'foto'}.jpg`);
  showLightboxFeedback('Gambar mulai diunduh.');
});

async function copyImageUrlOrBlob(dataUrl, onDone) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      onDone('Tersalin');
      return;
    }
  } catch (_) {}

  try {
    await navigator.clipboard.writeText(dataUrl);
    onDone('Link/Data tersalin');
  } catch (_) {
    onDone('Gagal menyalin');
  }
}

function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function deleteRecipe(recipeId) {
  if (!confirm('Hapus resep ini?')) return;
  try {
    await deleteDoc(doc(db, 'recipes', recipeId));
    try {
      await deleteDoc(doc(db, 'sharedRecipes', recipeId));
    } catch (_) {}
    await loadRecipes();
    navigate('dashboard');
  } catch (err) {
    alert('Gagal menghapus: ' + err.message);
  }
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
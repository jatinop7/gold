(() => {
  const themeToggle = document.querySelector('[data-theme-toggle]');
  const themeIcon = document.querySelector('[data-theme-icon]');
  const themeLabel = document.querySelector('[data-theme-label]');
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function syncThemeControl() {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', `Switch to ${nextTheme} mode`);
      themeToggle.title = `Switch to ${nextTheme} mode`;
    }
    if (themeIcon) themeIcon.textContent = isDark ? '☀' : '☾';
    if (themeLabel) themeLabel.textContent = isDark ? 'Light' : 'Dark';
    themeColor?.setAttribute('content', isDark ? '#191d19' : '#faf6f0');
  }

  syncThemeControl();
  themeToggle?.addEventListener('click', () => {
    const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;
    try { localStorage.setItem('aurum-theme', nextTheme); } catch (_) {}
    syncThemeControl();
  });

  const toast = document.getElementById('toast');
  let toastTimer;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2300);
  }

  async function postJSON(url, payload) {
    const options = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
    if (payload) options.body = JSON.stringify(payload);
    const response = await fetch(url, options);
    if (!response.ok) throw new Error('Could not update your little bag. Please try again.');
    return response.json();
  }

  document.addEventListener('click', async (event) => {
    const addButton = event.target.closest('[data-add-to-cart]');
    const wishlistButton = event.target.closest('[data-wishlist]');
    const quantityButton = event.target.closest('[data-quantity][data-slug]');

    if (addButton) {
      const slug = addButton.dataset.addToCart;
      addButton.disabled = true;
      try {
        const result = await postJSON(`/api/cart/add/${slug}`);
        const count = document.getElementById('bag-count');
        if (count) count.textContent = result.count;
        showToast(`${result.message} — looking lovely already.`);
      } catch (error) {
        showToast(error.message);
      } finally {
        addButton.disabled = false;
      }
    }

    if (wishlistButton) {
      const slug = wishlistButton.dataset.wishlist;
      try {
        const result = await postJSON(`/api/wishlist/toggle/${slug}`);
        wishlistButton.classList.toggle('is-saved', result.saved);
        if (wishlistButton.classList.contains('wish-button')) {
          wishlistButton.textContent = result.saved ? '♥' : '♡';
        } else {
          wishlistButton.textContent = result.saved ? '♥  Saved with love' : '♡  Save this little love';
        }
        showToast(result.message);
        if (!result.saved && document.querySelector('.wishlist-section')) {
          wishlistButton.closest('.product-card')?.remove();
          if (!document.querySelector('.wishlist-section .product-card')) window.location.reload();
        }
      } catch (error) {
        showToast(error.message);
      }
    }

    if (quantityButton) {
      try {
        await postJSON(`/api/cart/update/${quantityButton.dataset.slug}`, { quantity: Number(quantityButton.dataset.quantity) });
        window.location.reload();
      } catch (error) {
        showToast(error.message);
      }
    }
  });

  const menuButton = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.category-nav');
  menuButton?.addEventListener('click', () => {
    const isOpen = menuButton.getAttribute('aria-expanded') !== 'true';
    menuButton.setAttribute('aria-expanded', String(isOpen));
    nav?.classList.toggle('is-open', isOpen);
  });

  const photoPanel = document.querySelector('[data-photo-panel]');
  const avatarPanel = document.querySelector('[data-avatar-panel]');
  const videoPanel = document.querySelector('[data-video-panel]');
  const turntablePanel = document.querySelector('[data-360-panel]');
  const modelPanel = document.querySelector('[data-3d-panel]');
  const photoLabel = document.querySelector('[data-photo-label]');
  const photoTab = document.querySelector('[data-show-photo]');
  const avatarTab = document.querySelector('[data-show-avatar]');
  const videoTab = document.querySelector('[data-show-video]');
  const turntableTab = document.querySelector('[data-show-360]');
  const modelTab = document.querySelector('[data-show-3d]');
  const skuVideo = document.querySelector('[data-sku-video]');
  const productPanels = { photo: photoPanel, avatar: avatarPanel, video: videoPanel, '360': turntablePanel, '3d': modelPanel };
  const productTabs = { photo: photoTab, avatar: avatarTab, video: videoTab, '360': turntableTab, '3d': modelTab };
  let currentProductView = 'photo';
  let viewSwitchTimer;
  function selectProductView(view) {
    const incoming = productPanels[view];
    const outgoing = productPanels[currentProductView];
    if (!incoming || !outgoing || currentProductView === view) return;
    window.clearTimeout(viewSwitchTimer);
    Object.entries(productPanels).forEach(([name, panel]) => {
      if (!panel) return;
      panel.classList.remove('view-entering', 'view-leaving');
      if (name !== currentProductView && name !== view) panel.hidden = true;
    });
    incoming.hidden = false;
    incoming.classList.add('view-entering');
    void incoming.offsetWidth;
    requestAnimationFrame(() => {
      incoming.classList.remove('view-entering');
      outgoing.classList.add('view-leaving');
    });
    viewSwitchTimer = window.setTimeout(() => {
      outgoing.hidden = true;
      outgoing.classList.remove('view-leaving');
    }, 260);
    currentProductView = view;
    if (skuVideo) {
      if (view === 'video') skuVideo.play().catch(() => undefined);
      else skuVideo.pause();
    }
    if (photoLabel) photoLabel.hidden = view !== 'photo';
    Object.entries(productTabs).forEach(([name, tab]) => {
      tab?.classList.toggle('is-active', name === view);
      tab?.setAttribute('aria-selected', String(name === view));
    });
    window.dispatchEvent(new Event('resize'));
  }
  photoTab?.addEventListener('click', () => selectProductView('photo'));
  avatarTab?.addEventListener('click', () => selectProductView('avatar'));
  videoTab?.addEventListener('click', () => selectProductView('video'));
  turntableTab?.addEventListener('click', () => selectProductView('360'));
  modelTab?.addEventListener('click', () => selectProductView('3d'));

  document.getElementById('newsletter-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    event.currentTarget.reset();
    showToast('Lovely — you are on the list.');
  });
})();

(() => {
  const product = document.querySelector('[data-turntable]');
  if (!product) return;

  const sheets = [...product.querySelectorAll('[data-turntable-image]')];
  const controls = document.querySelector('[data-360-panel]');
  const indicators = [...controls.querySelectorAll('[data-frame]')];
  const productName = product.dataset.productName || 'Gold jewellery';
  const column = [0, 1, 2, 0, 1, 2];
  const row = [0, 0, 0, 1, 1, 1];
  let frame = 0;
  let activeSheet = 0;
  let zoom = 1;
  let dragging = false;
  let lastX = 0;
  let dragRemainder = 0;

  function paintSheet(sheet, angle) {
    sheet.style.width = (300 * zoom) + '%';
    sheet.style.height = (200 * zoom) + '%';
    sheet.style.left = (-100 * column[angle] * zoom) + '%';
    sheet.style.top = (-100 * row[angle] * zoom) + '%';
  }

  function paintAllSheets() {
    sheets.forEach(sheet => paintSheet(sheet, frame));
  }

  function setFrame(value) {
    const nextFrame = (value + 6) % 6;
    if (nextFrame !== frame) {
      frame = nextFrame;
      const nextSheet = 1 - activeSheet;
      const incoming = sheets[nextSheet];
      const outgoing = sheets[activeSheet];
      if (incoming && outgoing) {
        paintSheet(incoming, frame);
        void incoming.offsetWidth;
        incoming.classList.add('is-active');
        outgoing.classList.remove('is-active');
        activeSheet = nextSheet;
      }
    }

    product.setAttribute('aria-label', productName + ', ' + (indicators[frame]?.getAttribute('aria-label') || 'product view') + '. Drag to rotate.');
    indicators.forEach((indicator, index) => indicator.classList.toggle('is-active', index === frame));
  }

  function setZoom(value) {
    zoom = Math.min(1.5, Math.max(1, value));
    paintAllSheets();
  }

  product.addEventListener('pointerdown', event => {
    if (event.button !== undefined && event.button !== 0) return;
    dragging = true;
    lastX = event.clientX;
    dragRemainder = 0;
    product.setPointerCapture(event.pointerId);
    product.classList.add('is-dragging');
  });
  product.addEventListener('pointermove', event => {
    if (!dragging) return;
    dragRemainder += event.clientX - lastX;
    lastX = event.clientX;
    while (Math.abs(dragRemainder) >= 36) {
      const direction = dragRemainder > 0 ? -1 : 1;
      setFrame(frame + direction);
      dragRemainder -= Math.sign(dragRemainder) * 36;
    }
  });
  const endDrag = () => {
    dragging = false;
    product.classList.remove('is-dragging');
  };
  product.addEventListener('pointerup', endDrag);
  product.addEventListener('pointercancel', endDrag);
  product.addEventListener('lostpointercapture', endDrag);
  product.addEventListener('wheel', event => {
    event.preventDefault();
    setZoom(zoom + (event.deltaY < 0 ? 0.1 : -0.1));
  }, { passive: false });

  indicators.forEach(indicator => indicator.addEventListener('click', () => setFrame(Number(indicator.dataset.frame))));
  controls.querySelector('[data-zoom-in]')?.addEventListener('click', () => setZoom(zoom + 0.12));
  controls.querySelector('[data-zoom-out]')?.addEventListener('click', () => setZoom(zoom - 0.12));
  controls.querySelector('[data-reset-view]')?.addEventListener('click', () => {
    setZoom(1);
    setFrame(0);
  });
  product.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') setFrame(frame + 1);
    if (event.key === 'ArrowLeft') setFrame(frame - 1);
  });

  sheets.forEach((sheet, index) => {
    sheet.classList.toggle('is-active', index === activeSheet);
    paintSheet(sheet, frame);
  });
  setFrame(0);
})();

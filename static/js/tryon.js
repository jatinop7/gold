(() => {
  const modal = document.querySelector('[data-tryon-modal]');
  if (!modal) return;

  const dialog = modal.querySelector('.tryon-dialog');
  const stage = modal.querySelector('[data-tryon-stage]');
  const empty = modal.querySelector('[data-tryon-empty]');
  const video = modal.querySelector('[data-tryon-video]');
  const photo = modal.querySelector('[data-tryon-photo]');
  const overlay = modal.querySelector('[data-tryon-overlay]');
  const input = modal.querySelector('[data-tryon-input]');
  const cameraButton = modal.querySelector('[data-start-camera]');
  const adjustments = modal.querySelector('[data-tryon-adjustments]');
  const positionControl = modal.querySelector('[data-necklace-position]');
  const sizeControl = modal.querySelector('[data-necklace-size]');
  const positionValue = modal.querySelector('[data-position-value]');
  const sizeValue = modal.querySelector('[data-size-value]');
  const status = modal.querySelector('[data-tryon-status]');
  const tryonType = modal.dataset.tryonType || 'necklace';
  const earringNodes = [...modal.querySelectorAll('[data-earring-side]')];
  const hasEarringPair = tryonType === 'earrings' && earringNodes.length === 2;
  const faceWidthScale = Number(modal.dataset.tryonScale) || 1.25;
  const earringScale = Number(modal.dataset.tryonScale) || .28;
  const faceOffset = Number(modal.dataset.tryonOffset) || .42;
  const earringAnchorY = Number(overlay?.dataset.earringAnchor) || 48;
  const itemLabel = tryonType === 'earrings' ? 'earrings' : 'necklace';

  const sdkUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs';
  const wasmUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
  const faceModelUrl = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const poseModelUrl = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  let cameraStream = null;
  let photoUrl = null;
  let lastFocus = null;
  let cameraRequest = 0;
  let animationFrame = 0;
  let lastVideoTime = -1;
  let lastDetectTimestamp = 0;
  let lastPoseDetectionAt = 0;
  let poseEarSeenAt = 0;
  let faceLostAt = 0;
  let dragOrigin = null;
  let xPosition = 50;
  let yPosition = tryonType === 'earrings' ? 48 : 61;
  let verticalOffset = 0;
  let sizePercent = 100;
  let faceAnchor = null;
  let poseEarAnchors = null;
  let visionRuntimePromise = null;
  let faceModelPromise = null;
  let poseModelPromise = null;
  let faceModeQueue = Promise.resolve();
  let poseModeQueue = Promise.resolve();
  let faceTaskMode = 'VIDEO';
  let poseTaskMode = 'VIDEO';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const smooth = (oldValue, newValue, amount) => oldValue + (newValue - oldValue) * amount;

  function updateFit() {
    const bounds = stage.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;

    if (hasEarringPair) {
      const anchors = poseEarAnchors || faceAnchor?.ears || null;
      earringNodes.forEach(node => {
        const anchor = anchors?.[node.dataset.earringSide];
        if (!anchor || !width || !height) {
          node.hidden = true;
          return;
        }
        node.hidden = false;
        const x = anchor.x + (xPosition - 50) / 100 * width;
        const y = anchor.y + verticalOffset / 100 * height;
        const referenceWidth = anchor.width || faceAnchor?.width || width * .3;
        const earringWidth = referenceWidth * earringScale * sizePercent / 100;
        node.style.setProperty('--earring-x', x + 'px');
        node.style.setProperty('--earring-y', y + 'px');
        node.style.setProperty('--earring-width', earringWidth + 'px');
        node.style.setProperty('--earring-anchor-y', '-' + earringAnchorY + '%');
        node.style.setProperty('--earring-rotation', (anchor.rotation || 0) + 'deg');
      });
      positionControl.value = String(Math.round(verticalOffset));
      sizeControl.value = String(Math.round(sizePercent));
      positionValue.textContent = (verticalOffset > 0 ? '+' : '') + Math.round(verticalOffset) + '%';
      sizeValue.textContent = Math.round(sizePercent) + '%';
      return;
    }

    let x;
    let y;
    let necklaceWidth;
    let rotation = 0;
    if (faceAnchor && width && height) {
      x = faceAnchor.x + (xPosition - 50) / 100 * width;
      y = faceAnchor.y + verticalOffset / 100 * height;
      necklaceWidth = faceAnchor.width * faceWidthScale * sizePercent / 100;
      rotation = faceAnchor.rotation;
    } else {
      x = xPosition / 100 * width;
      y = (yPosition + verticalOffset) / 100 * height;
      necklaceWidth = width * .84 * sizePercent / 100;
    }

    stage.style.setProperty('--necklace-x', x + 'px');
    stage.style.setProperty('--necklace-y', y + 'px');
    stage.style.setProperty('--necklace-width', necklaceWidth + 'px');
    stage.style.setProperty('--necklace-rotation', rotation + 'deg');
    positionControl.value = String(Math.round(verticalOffset));
    sizeControl.value = String(Math.round(sizePercent));
    positionValue.textContent = (verticalOffset > 0 ? '+' : '') + Math.round(verticalOffset) + '%';
    sizeValue.textContent = Math.round(sizePercent) + '%';
  }

  function getVisionRuntime() {
    if (!visionRuntimePromise) {
      visionRuntimePromise = (async () => {
        const visionSdk = await import(sdkUrl);
        const vision = await visionSdk.FilesetResolver.forVisionTasks(wasmUrl);
        return { visionSdk, vision };
      })();
    }
    return visionRuntimePromise;
  }

  async function createFaceModel() {
    const { visionSdk, vision } = await getVisionRuntime();
    const options = {
      baseOptions: { modelAssetPath: faceModelUrl, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: .55,
      minFacePresenceConfidence: .55,
      minTrackingConfidence: .55,
      outputFaceBlendshapes: false
    };
    try {
      return await visionSdk.FaceLandmarker.createFromOptions(vision, options);
    } catch (gpuError) {
      options.baseOptions.delegate = 'CPU';
      return visionSdk.FaceLandmarker.createFromOptions(vision, options);
    }
  }

  async function createPoseModel() {
    const { visionSdk, vision } = await getVisionRuntime();
    const options = {
      baseOptions: { modelAssetPath: poseModelUrl, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: .45,
      minPosePresenceConfidence: .4,
      minTrackingConfidence: .4,
      outputSegmentationMasks: false
    };
    try {
      return await visionSdk.PoseLandmarker.createFromOptions(vision, options);
    } catch (gpuError) {
      options.baseOptions.delegate = 'CPU';
      return visionSdk.PoseLandmarker.createFromOptions(vision, options);
    }
  }

  function getFaceModel() {
    if (!faceModelPromise) faceModelPromise = createFaceModel();
    return faceModelPromise;
  }

  function getPoseModel() {
    if (!poseModelPromise) poseModelPromise = createPoseModel();
    return poseModelPromise;
  }

  function runWithMode(mode, operation) {
    const queued = faceModeQueue.then(async () => {
      const task = await getFaceModel();
      if (faceTaskMode !== mode) {
        await task.setOptions({ runningMode: mode });
        faceTaskMode = mode;
      }
      return operation(task);
    });
    faceModeQueue = queued.catch(() => undefined);
    return queued;
  }

  function runPoseWithMode(mode, operation) {
    const queued = poseModeQueue.then(async () => {
      const task = await getPoseModel();
      if (poseTaskMode !== mode) {
        await task.setOptions({ runningMode: mode });
        poseTaskMode = mode;
      }
      return operation(task);
    });
    poseModeQueue = queued.catch(() => undefined);
    return queued;
  }

  function mapPoint(point, sourceWidth, sourceHeight, mirror) {
    const bounds = stage.getBoundingClientRect();
    const scale = Math.max(bounds.width / sourceWidth, bounds.height / sourceHeight);
    const drawnWidth = sourceWidth * scale;
    const drawnHeight = sourceHeight * scale;
    let x = point.x * drawnWidth + (bounds.width - drawnWidth) / 2;
    const y = point.y * drawnHeight + (bounds.height - drawnHeight) / 2;
    if (mirror) x = bounds.width - x;
    return { x, y };
  }

  function anchorFromLandmarks(points, sourceWidth, sourceHeight, mirror) {
    if (!points || points.length < 455 || !sourceWidth || !sourceHeight) return null;
    const cheekA = mapPoint(points[234], sourceWidth, sourceHeight, mirror);
    const cheekB = mapPoint(points[454], sourceWidth, sourceHeight, mirror);
    const chin = mapPoint(points[152], sourceWidth, sourceHeight, mirror);
    const eyeA = mapPoint(points[33], sourceWidth, sourceHeight, mirror);
    const eyeB = mapPoint(points[263], sourceWidth, sourceHeight, mirror);
    const faceWidth = Math.hypot(cheekB.x - cheekA.x, cheekB.y - cheekA.y);
    const stageWidth = stage.getBoundingClientRect().width;
    if (!Number.isFinite(faceWidth) || faceWidth < stageWidth * .12 || faceWidth > stageWidth * 1.4) return null;

    const eyes = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];
    const cheeks = cheekA.x <= cheekB.x ? [cheekA, cheekB] : [cheekB, cheekA];
    const eyeAngle = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x) * 180 / Math.PI;
    const eyeCenterY = (eyeA.y + eyeB.y) / 2;
    const rotation = clamp(eyeAngle * .55, -16, 16);
    const earY = eyeCenterY + faceWidth * faceOffset;
    return {
      x: (cheekA.x + cheekB.x) / 2,
      y: tryonType === 'earrings' ? earY : chin.y + faceWidth * .42,
      width: faceWidth,
      rotation,
      ears: hasEarringPair ? {
        left: { x: cheeks[0].x, y: earY, width: faceWidth * 1.28, rotation },
        right: { x: cheeks[1].x, y: earY, width: faceWidth * 1.28, rotation }
      } : null
    };
  }

  function earringAnchorsFromPose(points, sourceWidth, sourceHeight, mirror) {
    if (!points || points.length < 9 || !sourceWidth || !sourceHeight) return null;
    const stageWidth = stage.getBoundingClientRect().width;
    const detected = [points[7], points[8]]
      .filter(point => point && Math.min(point.visibility ?? 1, point.presence ?? 1) >= .32)
      .map(point => ({ ...mapPoint(point, sourceWidth, sourceHeight, mirror), confidence: Math.min(point.visibility ?? 1, point.presence ?? 1) }));
    if (!detected.length) return null;
    detected.sort((a, b) => a.x - b.x);
    const gap = detected.length === 2 ? Math.hypot(detected[1].x - detected[0].x, detected[1].y - detected[0].y) : 0;
    if (gap && (gap < stageWidth * .16 || gap > stageWidth * 1.25)) return null;
    const referenceWidth = gap || (faceAnchor?.width ? faceAnchor.width * 1.28 : stageWidth * .34);
    const rotation = gap ? clamp(Math.atan2(detected[1].y - detected[0].y, detected[1].x - detected[0].x) * 180 / Math.PI * .55, -16, 16) : (faceAnchor?.rotation || 0);
    const lowerEarOffset = referenceWidth * .035;
    const anchors = {};
    detected.forEach((point, index) => {
      const side = point.x < stageWidth / 2 ? 'left' : 'right';
      anchors[side] = {
        x: point.x,
        y: point.y + lowerEarOffset,
        width: referenceWidth,
        rotation,
        confidence: point.confidence
      };
    });
    return anchors;
  }

  function applyFaceAnchor(nextAnchor, amount) {
    if (!nextAnchor) return false;
    if (faceAnchor) {
      const oldEars = faceAnchor.ears || {};
      const newEars = nextAnchor.ears || {};
      faceAnchor = {
        x: smooth(faceAnchor.x, nextAnchor.x, amount),
        y: smooth(faceAnchor.y, nextAnchor.y, amount),
        width: smooth(faceAnchor.width, nextAnchor.width, amount),
        rotation: smooth(faceAnchor.rotation, nextAnchor.rotation, amount),
        ears: hasEarringPair ? Object.fromEntries(['left', 'right'].map(side => {
          const previous = oldEars[side];
          const next = newEars[side];
          if (!next) return [side, null];
          return [side, previous ? {
            x: smooth(previous.x, next.x, amount),
            y: smooth(previous.y, next.y, amount),
            width: smooth(previous.width, next.width, amount),
            rotation: smooth(previous.rotation, next.rotation, amount)
          } : next];
        })) : null
      };
    } else {
      faceAnchor = nextAnchor;
    }
    updateFit();
    return true;
  }

  function applyPoseEarAnchors(nextAnchors, amount, timestamp) {
    if (!nextAnchors) return false;
    const previous = poseEarAnchors || {};
    poseEarAnchors = Object.fromEntries(['left', 'right'].map(side => {
      const next = nextAnchors[side];
      const old = previous[side];
      if (!next) return [side, null];
      return [side, old ? {
        x: smooth(old.x, next.x, amount),
        y: smooth(old.y, next.y, amount),
        width: smooth(old.width, next.width, amount),
        rotation: smooth(old.rotation, next.rotation, amount),
        confidence: next.confidence
      } : next];
    }));
    poseEarSeenAt = timestamp;
    updateFit();
    return true;
  }

  function stopTracking() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    lastVideoTime = -1;
    lastPoseDetectionAt = 0;
    poseEarSeenAt = 0;
    faceLostAt = 0;
    faceAnchor = null;
    poseEarAnchors = null;
  }

  function stopCamera() {
    stopTracking();
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    video.pause();
    video.srcObject = null;
    video.hidden = true;
  }

  function clearPhoto() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    photo.onload = null;
    photo.onerror = null;
    photo.removeAttribute('src');
    photo.hidden = true;
  }

  function showPreview(message) {
    empty.hidden = true;
    overlay.hidden = false;
    adjustments.hidden = false;
    status.textContent = message;
    updateFit();
  }

  function resetFit() {
    xPosition = 50;
    yPosition = tryonType === 'earrings' ? 48 : 61;
    verticalOffset = 0;
    sizePercent = 100;
    updateFit();
  }

  function resetPreview() {
    cameraRequest += 1;
    stopCamera();
    clearPhoto();
    empty.hidden = false;
    overlay.hidden = true;
    adjustments.hidden = true;
    cameraButton.disabled = false;
    input.value = '';
    dragOrigin = null;
    resetFit();
    status.textContent = `On-device face tracking lines up the ${itemLabel}. Your image stays in this browser.`;
  }

  function openModal() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('tryon-open');
    window.requestAnimationFrame(() => dialog.focus());
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('tryon-open');
    resetPreview();
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function runCameraTracking(request, faceTask, poseTask) {
    const trackFrame = () => {
      if (request !== cameraRequest || modal.hidden || !cameraStream) return;
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const timestamp = Math.max(performance.now(), lastDetectTimestamp + 1);
        lastDetectTimestamp = timestamp;
        try {
          const result = faceTask.detectForVideo(video, timestamp);
          const nextAnchor = anchorFromLandmarks(result.faceLandmarks[0], video.videoWidth, video.videoHeight, true);
          if (applyFaceAnchor(nextAnchor, .38)) {
            faceLostAt = 0;
          } else {
            if (!faceLostAt) faceLostAt = timestamp;
            if (timestamp - faceLostAt > 850 && faceAnchor) {
              faceAnchor = null;
              updateFit();
            }
          }
        } catch (error) {
          faceAnchor = null;
          updateFit();
        }

        if (hasEarringPair && poseTask && timestamp - lastPoseDetectionAt >= 110) {
          lastPoseDetectionAt = timestamp;
          try {
            const poseResult = poseTask.detectForVideo(video, timestamp);
            const earAnchors = earringAnchorsFromPose(poseResult.poseLandmarks[0], video.videoWidth, video.videoHeight, true);
            if (earAnchors) {
              applyPoseEarAnchors(earAnchors, .52, timestamp);
            } else if (poseEarAnchors && timestamp - poseEarSeenAt > 500) {
              poseEarAnchors = null;
              updateFit();
            }
          } catch (error) {
            poseTask = null;
            poseEarAnchors = null;
            updateFit();
          }
        }

        if (hasEarringPair) {
          status.textContent = poseEarAnchors
            ? 'Both ears tracked — each earring follows its own ear.'
            : faceAnchor
              ? 'Using face tracking to estimate both earring positions.'
              : 'Keep your face and ears visible to align the earrings.';
        } else {
          status.textContent = faceAnchor
            ? 'Face tracked — the necklace follows as you move.'
            : 'Center your face in the frame to align the necklace.';
        }
      }
      animationFrame = window.requestAnimationFrame(trackFrame);
    };
    animationFrame = window.requestAnimationFrame(trackFrame);
  }

  async function startCamera() {
    const request = ++cameraRequest;
    stopCamera();
    clearPhoto();
    resetFit();
    showPreview('Starting the camera and loading on-device face alignment…');
    cameraButton.disabled = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } });
      if (request !== cameraRequest || modal.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      cameraStream = stream;
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      status.textContent = 'Loading on-device face and ear tracking…';
      const faceTask = await runWithMode('VIDEO', model => model);
      let poseTask = null;
      if (hasEarringPair) {
        try {
          poseTask = await runPoseWithMode('VIDEO', model => model);
        } catch (error) {
          status.textContent = 'Ear tracking is unavailable; face-based earring placement will be used.';
        }
      }
      if (request === cameraRequest && !modal.hidden) runCameraTracking(request, faceTask, poseTask);
    } catch (error) {
      if (request === cameraRequest) {
        if (cameraStream && video.srcObject) {
          stopTracking();
          showPreview('Face alignment is unavailable. You can still drag the jewellery over your camera preview.');
        } else {
          stopCamera();
          empty.hidden = false;
          overlay.hidden = true;
          adjustments.hidden = true;
          status.textContent = 'Camera is unavailable. Upload a photo to try on this jewellery.';
        }
      }
    } finally {
      cameraButton.disabled = false;
    }
  }

  async function alignPhoto(request) {
    showPreview(`Finding your face and ears to align the ${itemLabel}…`);
    try {
      const faceResult = await runWithMode('IMAGE', model => model.detect(photo));
      if (request !== cameraRequest || modal.hidden || !photo.src) return;
      const face = anchorFromLandmarks(faceResult.faceLandmarks[0], photo.naturalWidth, photo.naturalHeight, false);
      if (face) applyFaceAnchor(face, 1);

      let earsFound = false;
      if (hasEarringPair) {
        try {
          const poseResult = await runPoseWithMode('IMAGE', model => model.detect(photo));
          if (request !== cameraRequest || modal.hidden || !photo.src) return;
          const ears = earringAnchorsFromPose(poseResult.poseLandmarks[0], photo.naturalWidth, photo.naturalHeight, false);
          if (ears) earsFound = applyPoseEarAnchors(ears, 1, performance.now());
        } catch (error) {
          poseEarAnchors = null;
        }
      }

      if (face || earsFound) {
        status.textContent = hasEarringPair
          ? earsFound
            ? 'Both ears found. Each earring is placed separately; drag to fine-tune.'
            : 'Face found. Using a face-based fit; drag the earrings for a finer fit.'
          : 'Face aligned. Drag the necklace for a finer fit.';
      } else {
        faceAnchor = null;
        poseEarAnchors = null;
        updateFit();
        status.textContent = 'No clear face or ears found. Use a front-facing photo or drag the jewellery into place.';
      }
    } catch (error) {
      if (request === cameraRequest && !modal.hidden) {
        faceAnchor = null;
        poseEarAnchors = null;
        updateFit();
        status.textContent = 'Face alignment could not load. You can still drag and resize the jewellery.';
      }
    }
  }

  function loadPhoto(file) {
    if (!file || !file.type.startsWith('image/')) {
      status.textContent = 'Please choose an image file for the try-on.';
      return;
    }
    const request = ++cameraRequest;
    stopCamera();
    clearPhoto();
    photoUrl = URL.createObjectURL(file);
    photo.hidden = false;
    photo.onload = () => {
      if (request === cameraRequest && !modal.hidden) alignPhoto(request);
    };
    photo.onerror = () => {
      clearPhoto();
      empty.hidden = false;
      status.textContent = 'That image could not be opened. Try another photo.';
    };
    photo.src = photoUrl;
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-open-tryon]')) openModal();
    if (event.target.closest('[data-close-tryon]')) closeModal();
    if (event.target.closest('[data-start-camera]')) startCamera();
    if (event.target.closest('[data-select-photo]')) input.click();
    if (event.target.closest('[data-reset-tryon]')) resetFit();
  });

  input.addEventListener('change', () => loadPhoto(input.files[0]));
  positionControl.addEventListener('input', () => {
    verticalOffset = Number(positionControl.value);
    updateFit();
  });
  sizeControl.addEventListener('input', () => {
    sizePercent = Number(sizeControl.value);
    updateFit();
  });
  overlay.addEventListener('pointerdown', event => {
    if (overlay.hidden || event.button !== 0 && event.pointerType === 'mouse') return;
    const bounds = stage.getBoundingClientRect();
    dragOrigin = { x: event.clientX, y: event.clientY, xPosition, yPosition, verticalOffset, width: bounds.width, height: bounds.height };
    const captureTarget = event.target.closest('[data-earring-side]') || overlay;
    captureTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  overlay.addEventListener('pointermove', event => {
    if (!dragOrigin) return;
    const dx = (event.clientX - dragOrigin.x) / dragOrigin.width * 100;
    const dy = (event.clientY - dragOrigin.y) / dragOrigin.height * 100;
    if (faceAnchor || poseEarAnchors) {
      xPosition = clamp(50 + dx, 15, 85);
      verticalOffset = clamp(dragOrigin.verticalOffset + dy, -20, 30);
    } else {
      xPosition = clamp(dragOrigin.xPosition + dx, 8, 92);
      yPosition = clamp(dragOrigin.yPosition + dy, 35, 90);
    }
    updateFit();
  });
  const endDrag = () => { dragOrigin = null; };
  overlay.addEventListener('pointerup', endDrag);
  overlay.addEventListener('pointercancel', endDrag);
  overlay.addEventListener('lostpointercapture', endDrag);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeModal();
  });

  updateFit();
})();

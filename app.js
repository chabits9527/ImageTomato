/* ============================================================
   ImageTomato · 交互逻辑
   - Gilbert（广义 Hilbert）曲线 + 黄金比例循环偏移
   - 加密：dst[curve[(i + offset) mod N]] = src[curve[i]]
   - 解密：dst[curve[i]] = src[curve[(i + offset) mod N]]
   ============================================================ */
(function () {
  'use strict';

  var GOLDEN = 0.6180339887498949; // (√5 − 1) / 2

  /* ---------- Gilbert 曲线索引序列 ---------- */
  function gilbertIndices(width, height) {
    var total = width * height;
    var indices = new Uint32Array(total);
    var ptr = 0;

    function generate(x, y, ax, ay, bx, by) {
      var w = Math.abs(ax + ay);
      var h = Math.abs(bx + by);
      var dax = Math.sign(ax), day = Math.sign(ay);
      var dbx = Math.sign(bx), dby = Math.sign(by);
      var i;

      if (h === 1) {
        for (i = 0; i < w; i++) {
          indices[ptr++] = y * width + x;
          x += dax;
          y += day;
        }
        return;
      }
      if (w === 1) {
        for (i = 0; i < h; i++) {
          indices[ptr++] = y * width + x;
          x += dbx;
          y += dby;
        }
        return;
      }

      // 负数除以 2 必须向下取整
      var ax2 = Math.floor(ax / 2), ay2 = Math.floor(ay / 2);
      var bx2 = Math.floor(bx / 2), by2 = Math.floor(by / 2);
      var w2 = Math.abs(ax2 + ay2);
      var h2 = Math.abs(bx2 + by2);

      if (2 * w > 3 * h) {
        if (w2 % 2 !== 0 && w > 2) {
          ax2 += dax;
          ay2 += day;
        }
        generate(x, y, ax2, ay2, bx, by);
        generate(x + ax2, y + ay2, ax - ax2, ay - ay2, bx, by);
      } else {
        if (h2 % 2 !== 0 && h > 2) {
          bx2 += dbx;
          by2 += dby;
        }
        generate(x, y, bx2, by2, ax2, ay2);
        generate(x + bx2, y + by2, ax, ay, bx - bx2, by - by2);
        generate(
          x + (ax - dax) + (bx2 - dbx),
          y + (ay - day) + (by2 - dby),
          -bx2, -by2,
          -(ax - ax2), -(ay - ay2)
        );
      }
    }

    if (width >= height) generate(0, 0, width, 0, 0, height);
    else generate(0, 0, 0, height, width, 0);

    return indices;
  }

  /* ---------- 像素置换（RGBA 四字节整体搬运） ---------- */
  function permutePixels(src, width, height, decrypt) {
    var total = width * height;
    var curve = gilbertIndices(width, height);
    var offset = Math.round(GOLDEN * total);
    var dst = new Uint32Array(total);
    var i, j;

    if (!decrypt) {
      for (i = 0; i < total; i++) {
        j = i + offset;
        if (j >= total) j -= total;
        dst[curve[j]] = src[curve[i]];
      }
    } else {
      for (i = 0; i < total; i++) {
        j = i + offset;
        if (j >= total) j -= total;
        dst[curve[i]] = src[curve[j]];
      }
    }
    return dst;
  }

  /* ---------- 元素 ---------- */
  var stage = document.getElementById('stage');
  var dropzone = document.getElementById('dropzone');
  var previewWrap = document.getElementById('previewWrap');
  var canvas = document.getElementById('previewCanvas');
  var ctx = canvas.getContext('2d', { willReadFrequently: true });
  var statusChip = document.getElementById('statusChip');
  var statusText = document.getElementById('statusText');
  var stageOverlay = document.getElementById('stageOverlay');
  var overlayTitle = document.getElementById('overlayTitle');
  var fileCard = document.getElementById('fileCard');
  var fileNameEl = document.getElementById('fileName');
  var fileMetaEl = document.getElementById('fileMeta');
  var statePill = document.getElementById('statePill');
  var outFormat = document.getElementById('outFormat');
  var btnEncrypt = document.getElementById('btnEncrypt');
  var btnDecrypt = document.getElementById('btnDecrypt');
  var btnDownload = document.getElementById('btnDownload');
  var btnReupload = document.getElementById('btnReupload');
  var fileInput = document.getElementById('fileInput');
  var toast = document.getElementById('toast');
  var toastText = document.getElementById('toastText');
  var toastIconUse = document.getElementById('toastIconUse');
  var mobileDock = document.getElementById('mobileDock');
  var dockUpload = document.getElementById('dockUpload');
  var dockEncrypt = document.getElementById('dockEncrypt');
  var dockDecrypt = document.getElementById('dockDecrypt');
  var dockDownload = document.getElementById('dockDownload');

  var state = {
    status: 'empty', // empty | original | encrypted | decrypted
    busy: false,
    fileName: '',
    fileSize: 0,
    width: 0,
    height: 0
  };

  var STATUS_LABEL = {
    empty: '未上传',
    original: '原图',
    encrypted: '已加密',
    decrypted: '已解密'
  };

  /* ---------- 工具 ---------- */
  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  }

  function extOf(name) {
    var m = /\.([a-zA-Z0-9]+)$/.exec(name || '');
    return m ? m[1].toUpperCase() : 'IMG';
  }

  function baseName(name) {
    return (name || 'image').replace(/\.[^.]+$/, '');
  }

  var toastTimer = null;
  function showToast(message, isError) {
    toastText.textContent = message;
    toast.classList.toggle('is-error', !!isError);
    toastIconUse.setAttribute('href', isError ? '#i-alert' : '#i-check');
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 2600);
  }

  function setOverlay(visible, title) {
    if (visible) {
      overlayTitle.textContent = title || '处理中…';
      stageOverlay.hidden = false;
    } else {
      stageOverlay.hidden = true;
    }
  }

  function nextFrame() {
    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        requestAnimationFrame(resolve);
      });
    });
  }

  /* ---------- 渲染 ---------- */
  function render() {
    var hasImage = state.status !== 'empty';

    dropzone.hidden = hasImage;
    previewWrap.hidden = !hasImage;
    stage.classList.toggle('is-loaded', hasImage);
    document.body.classList.toggle('has-image', hasImage);
    mobileDock.hidden = !hasImage;

    if (hasImage) {
      statusChip.dataset.status = state.status;
      statusText.textContent = STATUS_LABEL[state.status];

      fileCard.dataset.empty = 'false';
      fileNameEl.textContent = state.fileName;
      fileNameEl.title = state.fileName;
      fileMetaEl.textContent =
        extOf(state.fileName) + ' · ' + state.width + ' × ' + state.height + ' · ' + formatBytes(state.fileSize);
      fileMetaEl.title = fileMetaEl.textContent;
    } else {
      fileCard.dataset.empty = 'true';
      fileNameEl.textContent = '尚未上传图片';
      fileNameEl.removeAttribute('title');
      fileMetaEl.textContent = '选择图片后显示名称、尺寸与大小';
      fileMetaEl.removeAttribute('title');
    }

    statePill.dataset.status = state.status;
    statePill.textContent = STATUS_LABEL[state.status];

    var lock = state.busy;
    btnEncrypt.disabled = !hasImage || lock;
    btnDecrypt.disabled = !hasImage || lock;
    btnDownload.disabled = !hasImage || lock;
    dockUpload.disabled = lock;
    dockEncrypt.disabled = !hasImage || lock;
    dockDecrypt.disabled = !hasImage || lock;
    dockDownload.disabled = !hasImage || lock;
  }

  /* ---------- 读取图片 ---------- */
  function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(file).catch(function () {
        return decodeWithImageElement(file);
      });
    }
    return decodeWithImageElement(file);
  }

  function decodeWithImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('decode failed'));
      };
      img.src = url;
    });
  }

  function loadFile(file) {
    if (!file || state.busy) return;
    if (!/^image\//.test(file.type || '')) {
      showToast('请选择图片文件（JPG、PNG、WebP 或 GIF）', true);
      return;
    }

    state.busy = true;
    render();
    setOverlay(true, '正在载入图片…');

    decodeImage(file)
      .then(function (source) {
        var w = source.width || source.naturalWidth;
        var h = source.height || source.naturalHeight;
        if (!w || !h) throw new Error('empty image');

        canvas.width = w;
        canvas.height = h;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(source, 0, 0, w, h);
        if (source.close) source.close();

        state.status = 'original';
        state.fileName = file.name || 'image';
        state.fileSize = file.size || 0;
        state.width = w;
        state.height = h;
        state.busy = false;

        setOverlay(false);
        render();
        flashPreview();
        showToast('图片已载入，可点击「加密」或「解密」');
      })
      .catch(function () {
        state.busy = false;
        setOverlay(false);
        render();
        showToast('无法读取这张图片，请更换文件后重试', true);
      });
  }

  function flashPreview() {
    canvas.classList.remove('swap');
    // 强制重排以重启动画
    void canvas.offsetWidth;
    canvas.classList.add('swap');
  }

  /* ---------- 加密 / 解密 ---------- */
  function transform(mode) {
    if (state.busy || state.status === 'empty') return;

    var isDecrypt = mode === 'decrypt';
    state.busy = true;
    render();
    setOverlay(true, isDecrypt ? '正在解密…' : '正在加密…');

    nextFrame()
      .then(function () {
        var w = canvas.width;
        var h = canvas.height;
        var imageData = ctx.getImageData(0, 0, w, h);
        var pixels = new Uint32Array(imageData.data.buffer);
        var result = permutePixels(pixels, w, h, isDecrypt);
        imageData.data.set(new Uint8Array(result.buffer));
        ctx.putImageData(imageData, 0, 0);

        state.status = isDecrypt ? 'decrypted' : 'encrypted';
        state.busy = false;
        setOverlay(false);
        render();
        flashPreview();
        showToast(isDecrypt ? '解密完成，结果已替换当前预览' : '加密完成，结果已替换当前预览');
      })
      .catch(function () {
        state.busy = false;
        setOverlay(false);
        render();
        showToast('处理失败，图片可能过大，请更换图片后重试', true);
      });
  }

  /* ---------- 下载 ---------- */
  function downloadName() {
    var suffix = '';
    if (state.status === 'encrypted') suffix = '_encrypted';
    else if (state.status === 'decrypted') suffix = '_decrypted';
    return baseName(state.fileName) + suffix + '.png';
  }

  function download() {
    if (state.busy || state.status === 'empty') return;
    var name = downloadName();
    canvas.toBlob(function (blob) {
      if (!blob) {
        showToast('导出失败，请重试', true);
        return;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 2000);
      showToast('已开始下载 ' + name);
    }, 'image/png');
  }

  /* ---------- 事件绑定 ---------- */
  function pickFile() {
    if (state.busy) return;
    fileInput.value = '';
    fileInput.click();
  }

  dropzone.addEventListener('click', pickFile);
  dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickFile();
    }
  });

  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    if (file) loadFile(file);
  });

  btnEncrypt.addEventListener('click', function () {
    transform('encrypt');
  });
  btnDecrypt.addEventListener('click', function () {
    transform('decrypt');
  });
  btnDownload.addEventListener('click', download);
  btnReupload.addEventListener('click', pickFile);

  /* 移动端底部操作栏 */
  dockEncrypt.addEventListener('click', function () {
    transform('encrypt');
  });
  dockDecrypt.addEventListener('click', function () {
    transform('decrypt');
  });
  dockDownload.addEventListener('click', download);
  dockUpload.addEventListener('click', pickFile);

  /* 拖拽上传（整块舞台接收） */
  var dragDepth = 0;
  function hasFiles(e) {
    var types = e.dataTransfer && e.dataTransfer.types;
    if (!types) return false;
    for (var i = 0; i < types.length; i++) {
      if (types[i] === 'Files') return true;
    }
    return false;
  }

  stage.addEventListener('dragenter', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    if (!state.busy) stage.classList.add('is-dragging');
  });

  stage.addEventListener('dragover', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  stage.addEventListener('dragleave', function (e) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) stage.classList.remove('is-dragging');
  });

  stage.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    stage.classList.remove('is-dragging');
    var file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  // 避免拖到页面其他区域时浏览器直接打开图片
  window.addEventListener('dragover', function (e) {
    if (hasFiles(e)) e.preventDefault();
  });
  window.addEventListener('drop', function (e) {
    if (hasFiles(e)) e.preventDefault();
  });

  /* ---------- 放大全屏查看 ---------- */
  var lightbox = document.getElementById('lightbox');
  var lightboxViewport = document.getElementById('lightboxViewport');
  var lightboxCanvas = document.getElementById('lightboxCanvas');
  var lightboxCtx = lightboxCanvas.getContext('2d');
  var lbTitle = document.getElementById('lightboxTitle');
  var lbSub = document.getElementById('lightboxSub');
  var btnView = document.getElementById('btnView');
  var lbClose = document.getElementById('lbClose');
  var lbZoomIn = document.getElementById('lbZoomIn');
  var lbZoomOut = document.getElementById('lbZoomOut');
  var lbZoomLabel = document.getElementById('lbZoomLabel');
  var lbFit = document.getElementById('lbFit');
  var lbActual = document.getElementById('lbActual');
  var lbFullscreen = document.getElementById('lbFullscreen');
  var lbFullscreenText = document.getElementById('lbFullscreenText');

  var viewer = {
    open: false,
    w: 0,
    h: 0,
    scale: 1,
    fitScale: 1,
    tx: 0,
    ty: 0,
    manual: false
  };
  var activePointers = {};
  var dragState = null;
  var pinchStartDist = 0;
  var pinchStartScale = 1;

  var VIEWER_MIN_SCALE = 0.02;
  var VIEWER_MAX_SCALE = 16;
  var VIEWER_FIT_PAD_X = 48;
  var VIEWER_FIT_PAD_Y = 152;

  function clampViewerScale(value) {
    var min = Math.min(viewer.fitScale, VIEWER_MIN_SCALE * 2);
    return Math.max(min, Math.min(VIEWER_MAX_SCALE, value));
  }

  function applyViewerTransform() {
    lightboxCanvas.style.transform =
      'translate(' + viewer.tx + 'px, ' + viewer.ty + 'px) scale(' + viewer.scale + ')';
    lbZoomLabel.textContent = Math.round(viewer.scale * 100) + '%';
  }

  function fitViewer() {
    if (!viewer.w || !viewer.h) return;
    var vw = lightboxViewport.clientWidth || window.innerWidth;
    var vh = lightboxViewport.clientHeight || window.innerHeight;
    var availW = Math.max(80, vw - VIEWER_FIT_PAD_X);
    var availH = Math.max(80, vh - VIEWER_FIT_PAD_Y);
    viewer.fitScale = Math.min(1, availW / viewer.w, availH / viewer.h);
    viewer.fitScale = Math.max(viewer.fitScale, VIEWER_MIN_SCALE);
    viewer.scale = viewer.fitScale;
    viewer.tx = (vw - viewer.w * viewer.scale) / 2;
    viewer.ty = (vh - viewer.h * viewer.scale) / 2;
    viewer.manual = false;
    applyViewerTransform();
  }

  function zoomViewerAt(clientX, clientY, targetScale) {
    var rect = lightboxViewport.getBoundingClientRect();
    var px = clientX - rect.left;
    var py = clientY - rect.top;
    var next = clampViewerScale(targetScale);
    if (next === viewer.scale) return;
    var cx = (px - viewer.tx) / viewer.scale;
    var cy = (py - viewer.ty) / viewer.scale;
    viewer.scale = next;
    viewer.tx = px - cx * next;
    viewer.ty = py - cy * next;
    viewer.manual = true;
    applyViewerTransform();
  }

  function zoomViewerCenter(factor) {
    var rect = lightboxViewport.getBoundingClientRect();
    zoomViewerAt(rect.left + rect.width / 2, rect.top + rect.height / 2, viewer.scale * factor);
  }

  function showViewerAtActualSize() {
    var rect = lightboxViewport.getBoundingClientRect();
    zoomViewerAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1);
  }

  function openLightbox() {
    if (state.busy || state.status === 'empty') return;
    viewer.w = canvas.width;
    viewer.h = canvas.height;
    lightboxCanvas.width = viewer.w;
    lightboxCanvas.height = viewer.h;
    lightboxCanvas.style.width = viewer.w + 'px';
    lightboxCanvas.style.height = viewer.h + 'px';
    lightboxCtx.clearRect(0, 0, viewer.w, viewer.h);
    lightboxCtx.drawImage(canvas, 0, 0);

    lbTitle.textContent = state.fileName;
    lbSub.textContent =
      STATUS_LABEL[state.status] + ' · ' + viewer.w + ' × ' + viewer.h + ' · ' + formatBytes(state.fileSize);

    activePointers = {};
    dragState = null;
    lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    viewer.open = true;
    lightboxViewport.classList.remove('is-dragging');
    fitViewer();
    lbClose.focus();
  }

  function closeLightbox() {
    if (!viewer.open) return;
    if (document.fullscreenElement === lightbox && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
    viewer.open = false;
    lightbox.hidden = true;
    document.body.classList.remove('lightbox-open');
    activePointers = {};
    dragState = null;
    lightboxViewport.classList.remove('is-dragging');
    if (btnView && btnView.focus) btnView.focus();
  }

  function syncFullscreenText() {
    lbFullscreenText.textContent = document.fullscreenElement === lightbox ? '退出全屏' : '全屏';
  }

  function toggleFullscreen() {
    if (document.fullscreenElement === lightbox) {
      if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
      return;
    }
    if (lightbox.requestFullscreen) {
      lightbox.requestFullscreen().catch(function () {
        showToast('当前浏览器不支持网页全屏，可直接在遮罩层中查看', true);
      });
    } else {
      showToast('当前浏览器不支持网页全屏，可直接在遮罩层中查看', true);
    }
  }

  function pointerDistance(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  btnView.addEventListener('click', function (e) {
    e.stopPropagation();
    openLightbox();
  });
  canvas.addEventListener('click', openLightbox);
  canvas.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openLightbox();
    }
  });

  lbClose.addEventListener('click', closeLightbox);
  lbZoomIn.addEventListener('click', function () {
    zoomViewerCenter(1.25);
  });
  lbZoomOut.addEventListener('click', function () {
    zoomViewerCenter(0.8);
  });
  lbFit.addEventListener('click', fitViewer);
  lbActual.addEventListener('click', showViewerAtActualSize);
  lbFullscreen.addEventListener('click', toggleFullscreen);

  lightboxViewport.addEventListener('pointerdown', function (e) {
    if (!viewer.open) return;
    activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try {
      lightboxViewport.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 忽略指针捕获失败 */
    }
    var ids = Object.keys(activePointers);
    if (ids.length === 1) {
      dragState = { x: e.clientX, y: e.clientY, tx: viewer.tx, ty: viewer.ty };
      lightboxViewport.classList.add('is-dragging');
    } else {
      dragState = null;
      var p1 = activePointers[ids[0]];
      var p2 = activePointers[ids[1]];
      pinchStartDist = pointerDistance(p1, p2) || 1;
      pinchStartScale = viewer.scale;
    }
  });

  lightboxViewport.addEventListener('pointermove', function (e) {
    if (!viewer.open || !activePointers[e.pointerId]) return;
    activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(activePointers);
    if (ids.length >= 2) {
      var p1 = activePointers[ids[0]];
      var p2 = activePointers[ids[1]];
      var dist = pointerDistance(p1, p2) || 1;
      var midX = (p1.x + p2.x) / 2;
      var midY = (p1.y + p2.y) / 2;
      zoomViewerAt(midX, midY, pinchStartScale * (dist / pinchStartDist));
      return;
    }
    if (dragState) {
      viewer.tx = dragState.tx + (e.clientX - dragState.x);
      viewer.ty = dragState.ty + (e.clientY - dragState.y);
      viewer.manual = true;
      applyViewerTransform();
    }
  });

  function endViewerPointer(e) {
    if (!activePointers[e.pointerId]) return;
    delete activePointers[e.pointerId];
    try {
      lightboxViewport.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* 忽略释放失败 */
    }
    var ids = Object.keys(activePointers);
    if (ids.length === 1) {
      var p = activePointers[ids[0]];
      dragState = { x: p.x, y: p.y, tx: viewer.tx, ty: viewer.ty };
    } else {
      dragState = null;
      lightboxViewport.classList.remove('is-dragging');
    }
  }

  lightboxViewport.addEventListener('pointerup', endViewerPointer);
  lightboxViewport.addEventListener('pointercancel', endViewerPointer);

  lightboxViewport.addEventListener('dblclick', function (e) {
    if (!viewer.open) return;
    var zoomedIn = viewer.manual && viewer.scale > viewer.fitScale * 1.01;
    if (zoomedIn) {
      fitViewer();
    } else {
      zoomViewerAt(e.clientX, e.clientY, Math.max(1, viewer.fitScale * 2));
    }
  });

  lightboxViewport.addEventListener(
    'wheel',
    function (e) {
      if (!viewer.open) return;
      e.preventDefault();
      var factor = Math.exp(-e.deltaY * 0.0015);
      factor = Math.max(0.5, Math.min(2, factor));
      zoomViewerAt(e.clientX, e.clientY, viewer.scale * factor);
    },
    { passive: false }
  );

  document.addEventListener('keydown', function (e) {
    if (!viewer.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLightbox();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomViewerCenter(1.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomViewerCenter(0.8);
    } else if (e.key === '0') {
      e.preventDefault();
      fitViewer();
    } else if (e.key === '1') {
      e.preventDefault();
      showViewerAtActualSize();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    }
  });

  document.addEventListener('fullscreenchange', function () {
    syncFullscreenText();
    if (viewer.open && !viewer.manual) fitViewer();
  });

  window.addEventListener('resize', function () {
    if (viewer.open && !viewer.manual) fitViewer();
  });

  /* 初始化 */
  render();
})();

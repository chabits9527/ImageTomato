(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const SCOPE_LABELS = {
    main: '只导入主图',
    sku: '只导入 SKU 图',
    both: '主图 SKU 图都导入',
  };

  const SCOPE_STATUS = {
    main: '将导入 2 个主图文件',
    sku: '将导入 2 个 SKU 图文件',
    both: '将导入 4 个图片文件',
  };

  const SKU_SAMPLE_ROWS = [
    {
      rowNo: 1,
      productId: '698741235601',
      oldSkuId: '884109',
      newSkuId: '884210',
      name: '冰雾蓝-白',
      fileName: '冰雾蓝-白.jpg',
      importable: true,
      tip: '可导入',
      tone: 'tone-ice',
    },
    {
      rowNo: 2,
      productId: '698741235601',
      oldSkuId: '884109',
      newSkuId: '884211',
      name: '冰雾蓝-黑',
      fileName: '冰雾蓝-黑.jpg',
      importable: true,
      tip: '可导入',
      tone: 'tone-ink',
    },
    {
      rowNo: 3,
      productId: '698741235601',
      oldSkuId: '884110',
      newSkuId: '884212',
      name: '云杉绿-白',
      fileName: '',
      importable: false,
      tip: '未找到命名为「云杉绿-白」的图片',
      tone: '',
    },
  ];

  const state = {
    rule: '',
    scope: '',
    skuOrigin: 'page',
    rows: [],
    selected: new Set(),
    skuLoading: false,
    skuFileName: '',
    skuError: '',
    skuTimer: null,
    recognitionTimer: null,
    stagedCount: 0,
  };

  const ruleDialog = $('#ruleDialog');
  const skuDialog = $('#skuDialog');
  const previewDialog = $('#previewDialog');
  const toastRegion = $('#toastRegion');

  const ruleTitle = $('#ruleTitle');
  const skuTitle = $('#skuTitle');
  const previewTitle = $('#previewTitle');

  const openRuleBtn = $('#openRuleBtn');
  const ruleTriggerLabel = $('#ruleTriggerLabel');
  const openSkuDirectBtn = $('#openSkuDirectBtn');

  const ruleCards = $$('.rule-card');
  const ruleRadios = $$('input[name="rule"]');
  const scopeRadios = $$('input[name="scope"]');
  const scopeField = $('#scopeField');
  const scopeRequired = $('#scopeRequired');
  const ruleFolderFileRows = $$('#ruleFolderPanel .file-row');
  const ruleFolderStatus = $('#ruleFolderStatus');

  const closeRuleBtn = $('#closeRuleBtn');
  const cancelRuleBtn = $('#cancelRuleBtn');
  const confirmRuleBtn = $('#confirmRuleBtn');
  const ruleSummary = $('#ruleSummary');
  const ruleSummaryText = $('#ruleSummaryText');

  const closeSkuBtn = $('#closeSkuBtn');
  const cancelSkuBtn = $('#cancelSkuBtn');
  const confirmSkuBtn = $('#confirmSkuBtn');
  const downloadTemplateBtn = $('#downloadTemplateBtn');
  const uploadExcelBtn = $('#uploadExcelBtn');
  const uploadExcelLabel = $('#uploadExcelLabel');
  const skuFileName = $('#skuFileName');
  const skuFileNameText = $('#skuFileNameText');
  const skuSummary = $('#skuSummary');
  const removeSelectedBtn = $('#removeSelectedBtn');
  const skuError = $('#skuError');
  const skuEmpty = $('#skuEmpty');
  const skuLoading = $('#skuLoading');
  const skuTableScroll = $('#skuTableScroll');
  const skuTableBody = $('#skuTableBody');

  const previewStage = $('#previewStage');
  const previewSubtitle = $('#previewSubtitle');
  const closePreviewBtn = $('#closePreviewBtn');
  const previewDoneBtn = $('#previewDoneBtn');

  const batchStagedMeta = $('#batchStagedMeta');
  const pendingStat = $('#pendingStat');

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[char]));
  }

  function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&apos;',
    }[char]));
  }

  /* ------------------------------------------------------------
     Toasts
     ------------------------------------------------------------ */

  function topOpenDialog() {
    const openDialogs = $$('dialog[open]');
    return openDialogs.length ? openDialogs[openDialogs.length - 1] : null;
  }

  function showToast(message, variant = 'success') {
    const host = topOpenDialog() || document.body;
    if (toastRegion.parentElement !== host) {
      toastRegion.replaceChildren();
      host.appendChild(toastRegion);
    }
    toastRegion.classList.toggle('is-over-dialog', host !== document.body);

    const toast = document.createElement('div');
    toast.className = `toast${variant === 'success' ? '' : ` is-${variant}`}`;

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'icon');
    icon.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', variant === 'warning' ? '#i-alert' : variant === 'info' ? '#i-info' : '#i-check-circle');
    icon.appendChild(use);

    const text = document.createElement('span');
    text.className = 'toast-text';
    text.textContent = message;
    toast.append(icon, text);
    toastRegion.appendChild(toast);

    window.requestAnimationFrame(() => {
      toast.classList.add('is-visible');
    });

    window.setTimeout(() => {
      toast.classList.remove('is-visible');
      window.setTimeout(() => toast.remove(), 200);
    }, 2800);
  }

  /* ------------------------------------------------------------
     Rule dialog
     ------------------------------------------------------------ */

  function resetRuleState() {
    state.rule = '';
    state.scope = '';
    ruleRadios.forEach((radio) => { radio.checked = false; });
    scopeRadios.forEach((radio) => { radio.checked = false; });
    renderRuleUI();
  }

  function selectRule(rule) {
    if (!rule) return;
    state.rule = rule;
    ruleRadios.forEach((radio) => { radio.checked = radio.value === rule; });
    renderRuleUI();
  }

  function selectScope(scope) {
    if (state.rule !== 'folder') return;
    state.scope = scope;
    scopeRadios.forEach((radio) => { radio.checked = radio.value === scope; });
    renderRuleUI();
  }

  function currentSummary() {
    if (!state.rule) {
      return { tone: 'idle', text: '请选择一种命名规则' };
    }
    if (state.rule === 'folder' && !state.scope) {
      return { tone: 'warning', text: '已选「文件夹结构」，请继续选择导入范围' };
    }
    if (state.rule === 'folder') {
      return {
        tone: 'ready',
        text: `将按「文件夹结构 · ${SCOPE_LABELS[state.scope]}」重新识别`,
      };
    }
    if (state.rule === 'flat') {
      return { tone: 'ready', text: '将按「共享目录平铺」重新识别' };
    }
    return { tone: 'ready', text: '将打开「新旧SKU换图导入」弹窗' };
  }

  function renderRuleUI() {
    ruleCards.forEach((card) => {
      const selected = card.dataset.rule === state.rule;
      card.classList.toggle('is-selected', selected);
    });

    const folderSelected = state.rule === 'folder';
    scopeField.disabled = !folderSelected;

    const scopeMissing = folderSelected && !state.scope;
    scopeRequired.textContent = scopeMissing ? '请选择' : folderSelected ? '已选择' : '必选';
    scopeRequired.classList.toggle('is-missing', scopeMissing);

    const activeScope = folderSelected ? state.scope : '';
    ruleFolderFileRows.forEach((row) => {
      row.classList.remove('is-included', 'is-dimmed');
      if (!activeScope) return;
      if (activeScope === 'both') {
        row.classList.add('is-included');
        return;
      }
      const included = activeScope === row.dataset.kind;
      row.classList.toggle('is-included', included);
      row.classList.toggle('is-dimmed', !included);
    });

    ruleFolderStatus.classList.remove('is-active', 'is-neutral');
    if (!folderSelected) {
      ruleFolderStatus.textContent = state.rule ? '选择规则1后高亮' : '选择范围后高亮';
    } else if (!state.scope) {
      ruleFolderStatus.textContent = '请选择导入范围';
      ruleFolderStatus.classList.add('is-active');
    } else {
      ruleFolderStatus.textContent = SCOPE_STATUS[state.scope];
      ruleFolderStatus.classList.add('is-active');
    }

    const summary = currentSummary();
    ruleSummary.className = `foot-summary is-${summary.tone}`;
    ruleSummaryText.textContent = summary.text;

    const canConfirm = state.rule === 'folder' ? Boolean(state.scope) : Boolean(state.rule);
    confirmRuleBtn.disabled = !canConfirm;
  }

  function openRuleDialog({ fresh = false } = {}) {
    if (fresh) resetRuleState();
    if (!ruleDialog.open) ruleDialog.showModal();

    const selectedRadio = ruleRadios.find((radio) => radio.value === state.rule);
    window.requestAnimationFrame(() => {
      if (selectedRadio) {
        selectedRadio.focus({ preventScroll: true });
      } else {
        ruleTitle.focus({ preventScroll: true });
      }
    });
  }

  function closeRuleDialogToPage() {
    if (ruleDialog.open) ruleDialog.close();
    resetRuleState();
    openRuleBtn.focus({ preventScroll: true });
  }

  function startRecognition(label) {
    if (state.recognitionTimer) {
      window.clearTimeout(state.recognitionTimer);
      state.recognitionTimer = null;
    }

    openRuleBtn.disabled = true;
    openRuleBtn.classList.add('is-loading');
    openRuleBtn.setAttribute('aria-busy', 'true');
    ruleTriggerLabel.textContent = '识别中…';
    openSkuDirectBtn.disabled = true;

    state.recognitionTimer = window.setTimeout(() => {
      state.recognitionTimer = null;
      openRuleBtn.disabled = false;
      openRuleBtn.classList.remove('is-loading');
      openRuleBtn.removeAttribute('aria-busy');
      openSkuDirectBtn.disabled = false;
      ruleTriggerLabel.textContent = '未识别到？';
      showToast(`已按「${label}」重新识别完成`, 'success');
    }, 900);
  }

  function handleRuleConfirm() {
    if (confirmRuleBtn.disabled) return;

    if (state.rule === 'swap') {
      state.skuOrigin = 'rule';
      if (ruleDialog.open) ruleDialog.close();
      openSkuDialog();
      return;
    }

    const rule = state.rule;
    const scope = state.scope;
    const label = rule === 'folder'
      ? `文件夹结构 · ${SCOPE_LABELS[scope]}`
      : '共享目录平铺';

    if (ruleDialog.open) ruleDialog.close();
    resetRuleState();
    openRuleBtn.focus({ preventScroll: true });
    startRecognition(label);
  }

  function bindRuleEvents() {
    ruleRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if (radio.checked) selectRule(radio.value);
      });
      radio.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          selectRule(radio.value);
        }
      });
    });

    scopeRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if (radio.checked) selectScope(radio.value);
      });
    });

    ruleCards.forEach((card) => {
      card.addEventListener('click', (event) => {
        const inScope = event.target.closest('.scope-field');
        if (inScope) {
          if (state.rule !== 'folder') selectRule('folder');
          return;
        }
        if (state.rule !== card.dataset.rule) selectRule(card.dataset.rule);
      });
    });

    closeRuleBtn.addEventListener('click', closeRuleDialogToPage);
    cancelRuleBtn.addEventListener('click', closeRuleDialogToPage);
    confirmRuleBtn.addEventListener('click', handleRuleConfirm);

    ruleDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeRuleDialogToPage();
    });

    openRuleBtn.addEventListener('click', () => {
      if (openRuleBtn.disabled) return;
      openRuleDialog({ fresh: true });
    });
  }

  /* ------------------------------------------------------------
     SKU swap import dialog
     ------------------------------------------------------------ */

  function clearSkuTimer() {
    if (state.skuTimer) {
      window.clearTimeout(state.skuTimer);
      state.skuTimer = null;
    }
  }

  function resetSkuState() {
    clearSkuTimer();
    state.rows = [];
    state.selected = new Set();
    state.skuLoading = false;
    state.skuFileName = '';
    state.skuError = '';
    renderSkuUI();
  }

  function selectedValidRows() {
    return state.rows.filter((row) => row.importable && state.selected.has(row.rowNo));
  }

  function importableRows() {
    return state.rows.filter((row) => row.importable);
  }

  function syncSkuMeta() {
    const importableCount = importableRows().length;
    const selectedCount = selectedValidRows().length;

    skuSummary.textContent = `可导入 ${importableCount} 行 · 已选 ${selectedCount} 行`;
    removeSelectedBtn.disabled = selectedCount === 0;
    confirmSkuBtn.disabled = selectedCount === 0;
    confirmSkuBtn.textContent = selectedCount ? `确认导入（${selectedCount}）` : '确认导入';

    skuFileName.hidden = !state.skuFileName;
    skuFileNameText.textContent = state.skuFileName;
    skuFileName.title = state.skuFileName;

    uploadExcelBtn.classList.toggle('is-loading', state.skuLoading);
    uploadExcelBtn.disabled = state.skuLoading;
    uploadExcelLabel.textContent = state.skuLoading ? '解析中…' : '上传 Excel';

    skuError.hidden = !state.skuError;
    skuError.textContent = state.skuError;
  }

  function renderSkuRows() {
    if (!state.rows.length) {
      skuTableBody.replaceChildren();
      return;
    }

    skuTableBody.innerHTML = state.rows.map((row) => {
      const checked = state.selected.has(row.rowNo);
      const disabled = !row.importable;
      const rowClass = disabled ? ' class="is-invalid"' : '';
      const checkbox = `<input type="checkbox" data-row-toggle="${row.rowNo}" aria-label="选择第 ${row.rowNo} 行${disabled ? '（不可导入）' : ''}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''} />`;

      let imageCell = '<td class="sku-image-cell"><span class="no-image">无</span></td>';
      if (row.fileName) {
        imageCell = `
          <td class="sku-image-cell">
            <div class="image-cell-inner">
              <button class="thumb-button ${row.tone}" type="button" data-preview-no="${row.rowNo}" aria-label="预览第 ${row.rowNo} 行图片：${escapeHtml(row.fileName)}" title="点击预览图片">
                <svg class="product-art" viewBox="0 0 80 80" role="img" aria-label="${escapeHtml(row.fileName)}"><use href="#art-bag"></use></svg>
              </button>
              <span class="thumb-caption" title="${escapeHtml(row.fileName)}">${escapeHtml(row.fileName)}</span>
            </div>
          </td>`;
      }

      const tipClass = row.importable ? 'is-ok' : 'is-error';
      const tipText = row.importable ? (row.tip || '可导入') : (row.tip || '不可导入');

      return `
        <tr${rowClass}>
          <td class="sku-check-cell">${checkbox}</td>
          <td class="sku-index">${row.rowNo}</td>
          <td class="cell-ellipsis" title="${escapeHtml(row.productId)}">${escapeHtml(row.productId)}</td>
          <td class="cell-ellipsis" title="${escapeHtml(row.oldSkuId)}">${escapeHtml(row.oldSkuId)}</td>
          <td class="cell-ellipsis" title="${escapeHtml(row.newSkuId)}">${escapeHtml(row.newSkuId)}</td>
          <td class="cell-ellipsis" title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</td>
          ${imageCell}
          <td><span class="sku-tip ${tipClass}">${escapeHtml(tipText)}</span></td>
        </tr>`;
    }).join('');
  }

  function renderSkuUI() {
    const hasRows = state.rows.length > 0;

    skuEmpty.hidden = state.skuLoading || hasRows;
    skuLoading.hidden = !state.skuLoading;
    skuTableScroll.hidden = state.skuLoading || !hasRows;

    if (!state.skuLoading) {
      renderSkuRows();
    }
    syncSkuMeta();
  }

  function openSkuDialog() {
    resetSkuState();
    if (!skuDialog.open) skuDialog.showModal();

    window.requestAnimationFrame(() => {
      if (state.skuOrigin === 'rule') {
        skuTitle.focus({ preventScroll: true });
      } else {
        uploadExcelBtn.focus({ preventScroll: true });
      }
    });
  }

  function dismissSkuDialog() {
    const origin = state.skuOrigin;
    state.skuOrigin = 'page';

    clearSkuTimer();
    if (skuDialog.open) skuDialog.close();
    resetSkuState();

    if (origin === 'rule') {
      openRuleDialog({ fresh: false });
    } else {
      openSkuDirectBtn.focus({ preventScroll: true });
    }
  }

  function handleUploadExcel() {
    if (state.skuLoading) return;

    clearSkuTimer();
    state.skuLoading = true;
    state.skuError = '';
    state.skuFileName = '';
    state.rows = [];
    state.selected = new Set();
    renderSkuUI();

    state.skuTimer = window.setTimeout(() => {
      state.skuTimer = null;
      state.skuLoading = false;
      state.skuFileName = '新旧SKU换图导入_20261229.xlsx';
      state.rows = SKU_SAMPLE_ROWS.map((row) => ({ ...row }));
      state.selected = new Set(state.rows.filter((row) => row.importable).map((row) => row.rowNo));
      renderSkuUI();
    }, 450);
  }

  function handleRowToggle(checkbox) {
    const rowNo = Number(checkbox.dataset.rowToggle);
    const row = state.rows.find((item) => item.rowNo === rowNo);
    if (!row || !row.importable) {
      checkbox.checked = false;
      return;
    }
    if (checkbox.checked) {
      state.selected.add(rowNo);
    } else {
      state.selected.delete(rowNo);
    }
    syncSkuMeta();
  }

  function removeSelectedRows() {
    const selected = selectedValidRows();
    if (!selected.length) return;

    state.rows = state.rows.filter((row) => !(row.importable && state.selected.has(row.rowNo)));
    state.selected = new Set();
    renderSkuUI();
    uploadExcelBtn.focus({ preventScroll: true });
  }

  function handleSkuConfirm() {
    const selected = selectedValidRows();
    if (!selected.length) return;

    const count = selected.length;
    const origin = state.skuOrigin;
    state.skuOrigin = 'page';

    clearSkuTimer();
    if (skuDialog.open) skuDialog.close();
    resetSkuState();

    if (origin === 'rule' && ruleDialog.open) {
      ruleDialog.close();
    }
    resetRuleState();

    state.stagedCount += count;
    if (batchStagedMeta) batchStagedMeta.textContent = `已暂存 ${state.stagedCount} 行`;
    if (pendingStat) pendingStat.textContent = String(state.stagedCount);

    if (origin === 'rule') {
      openRuleBtn.focus({ preventScroll: true });
    } else {
      openSkuDirectBtn.focus({ preventScroll: true });
    }

    showToast(`已暂存 ${count} 行 SKU 换图，提交时才会登记素材`, 'success');
  }

  function openImagePreview(row) {
    if (!row.fileName) return;

    previewSubtitle.textContent = `${row.fileName} · 商品 ${row.productId} · 新 SKU ${row.newSkuId}`;
    previewStage.className = `preview-stage ${row.tone}`;
    previewStage.innerHTML = `<svg class="product-art" viewBox="0 0 80 80" role="img" aria-label="${escapeHtml(row.fileName)}"><use href="#art-bag"></use></svg>`;

    if (!previewDialog.open) previewDialog.showModal();
    window.requestAnimationFrame(() => {
      previewTitle.focus({ preventScroll: true });
    });
  }

  function closeImagePreview() {
    if (previewDialog.open) previewDialog.close();
  }

  function bindSkuEvents() {
    closeSkuBtn.addEventListener('click', dismissSkuDialog);
    cancelSkuBtn.addEventListener('click', dismissSkuDialog);
    confirmSkuBtn.addEventListener('click', handleSkuConfirm);
    uploadExcelBtn.addEventListener('click', handleUploadExcel);
    removeSelectedBtn.addEventListener('click', removeSelectedRows);
    downloadTemplateBtn.addEventListener('click', downloadTemplate);
    openSkuDirectBtn.addEventListener('click', () => {
      state.skuOrigin = 'page';
      openSkuDialog();
    });

    skuDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      dismissSkuDialog();
    });

    skuTableBody.addEventListener('change', (event) => {
      const checkbox = event.target.closest('input[data-row-toggle]');
      if (!checkbox) return;
      handleRowToggle(checkbox);
    });

    skuTableBody.addEventListener('click', (event) => {
      const button = event.target.closest('[data-preview-no]');
      if (!button) return;
      const row = state.rows.find((item) => item.rowNo === Number(button.dataset.previewNo));
      if (row) openImagePreview(row);
    });

    closePreviewBtn.addEventListener('click', closeImagePreview);
    previewDoneBtn.addEventListener('click', closeImagePreview);

    previewDialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeImagePreview();
    });
  }

  /* ------------------------------------------------------------
     Local Excel template (.xlsx) generation
     ------------------------------------------------------------ */

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) {
        value = (value & 1) ? (0xEDB88320 ^ (value >>> 1)) : (value >>> 1);
      }
      table[index] = value >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let index = 0; index < bytes.length; index += 1) {
      crc = CRC_TABLE[(crc ^ bytes[index]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11)
      | ((now.getMinutes() & 0x3F) << 5)
      | (Math.floor(now.getSeconds() / 2) & 0x1F);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9)
      | (((now.getMonth() + 1) & 0x0F) << 5)
      | (now.getDate() & 0x1F);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach((file) => {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
      const crc = crc32(dataBytes);

      const local = new Uint8Array(30 + nameBytes.length);
      const localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034B50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, dosTime, true);
      localView.setUint16(12, dosDate, true);
      localView.setUint32(14, crc, true);
      localView.setUint32(18, dataBytes.length, true);
      localView.setUint32(22, dataBytes.length, true);
      localView.setUint16(26, nameBytes.length, true);
      localView.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, dataBytes);

      const central = new Uint8Array(46 + nameBytes.length);
      const centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014B50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, dosTime, true);
      centralView.setUint16(14, dosDate, true);
      centralView.setUint32(16, crc, true);
      centralView.setUint32(20, dataBytes.length, true);
      centralView.setUint32(24, dataBytes.length, true);
      centralView.setUint16(28, nameBytes.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      centralParts.push(central);
      offset += local.length + dataBytes.length;
    });

    const centralOffset = offset;
    const centralSize = centralParts.reduce((total, part) => total + part.length, 0);

    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);
    eocdView.setUint32(0, 0x06054B50, true);
    eocdView.setUint16(4, 0, true);
    eocdView.setUint16(6, 0, true);
    eocdView.setUint16(8, files.length, true);
    eocdView.setUint16(10, files.length, true);
    eocdView.setUint32(12, centralSize, true);
    eocdView.setUint32(16, centralOffset, true);
    eocdView.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  function buildTemplateWorkbook() {
    const rows = [
      ['商品ID', '旧SKU ID', '新SKU ID', '命名'],
      ['698741235601', '884109', '884210', '冰雾蓝-白'],
      ['698741235601', '884109', '884211', '冰雾蓝-黑'],
      ['698741235601', '884110', '884212', '云杉绿-白'],
    ];
    const columns = ['A', 'B', 'C', 'D'];
    const sheetRows = rows.map((cells, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const xmlCells = cells.map((value, columnIndex) => {
        const ref = `${columns[columnIndex]}${rowNumber}`;
        return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
      }).join('');
      return `<row r="${rowNumber}">${xmlCells}</row>`;
    }).join('');

    const files = [
      {
        name: '[Content_Types].xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          + '<Default Extension="xml" ContentType="application/xml"/>'
          + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
          + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
          + '</Types>',
      },
      {
        name: '_rels/.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
          + '</Relationships>',
      },
      {
        name: 'xl/workbook.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
          + '<sheets><sheet name="换图导入" sheetId="1" r:id="rId1"/></sheets>'
          + '</workbook>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
          + '</Relationships>',
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          + '<cols><col min="1" max="1" width="16" customWidth="1"/><col min="2" max="3" width="12" customWidth="1"/><col min="4" max="4" width="16" customWidth="1"/></cols>'
          + `<sheetData>${sheetRows}</sheetData>`
          + '</worksheet>',
      },
    ];

    return buildZip(files);
  }

  function downloadTemplate() {
    const blob = buildTemplateWorkbook();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '新旧SKU换图导入模板.xlsx';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('已下载模板：新旧SKU换图导入模板.xlsx', 'success');
  }

  /* ------------------------------------------------------------
     Boot
     ------------------------------------------------------------ */

  function init() {
    [ruleTitle, skuTitle, previewTitle].forEach((heading) => {
      heading.tabIndex = -1;
    });

    bindRuleEvents();
    bindSkuEvents();
    resetRuleState();
    resetSkuState();
    openRuleDialog({ fresh: true });
  }

  init();
})();

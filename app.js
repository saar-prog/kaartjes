/* Kaartjes: klantenkaarten, alleen lokaal opgeslagen. */
(function () {
  'use strict';

  var VER = '1.3.0';
  var KEY = 'kaartjes.v1';

  var FORMATS = [
    ['auto', 'Automatisch'],
    ['ean13', 'EAN-13 (13 cijfers)'],
    ['ean8', 'EAN-8 (8 cijfers)'],
    ['upca', 'UPC-A (12 cijfers)'],
    ['code128', 'Code 128 (letters en cijfers)'],
    ['code39', 'Code 39'],
    ['code93', 'Code 93'],
    ['interleaved2of5', 'ITF'],
    ['rationalizedCodabar', 'Codabar'],
    ['qrcode', 'QR-code'],
    ['pdf417', 'PDF417'],
    ['azteccode', 'Aztec'],
    ['datamatrix', 'Data Matrix']
  ];
  var LABEL = {};
  FORMATS.forEach(function (f) { LABEL[f[0]] = f[1]; });
  var SQUARE = { qrcode: 1, azteccode: 1, datamatrix: 1 };
  var NUMERIC = { ean13: 1, ean8: 1, upca: 1, interleaved2of5: 1 };

  // ZXing-naam -> bwip-js-naam
  var ZX2BWIP = {
    QR_CODE: 'qrcode', EAN_13: 'ean13', EAN_8: 'ean8', UPC_A: 'upca', UPC_E: 'upce',
    CODE_128: 'code128', CODE_39: 'code39', CODE_93: 'code93', ITF: 'interleaved2of5',
    CODABAR: 'rationalizedCodabar', PDF_417: 'pdf417', AZTEC: 'azteccode', DATA_MATRIX: 'datamatrix'
  };
  LABEL.upce = 'UPC-E';

  var COLORS = ['#4F6B3D', '#A84A25', '#E2A72E', '#9CAF88', '#3B2A20', '#0b5cad', '#00a0e2', '#e0301e', '#ff6f00', '#c2185b', '#5e35b1', '#ffffff'];

  var $ = function (id) { return document.getElementById(id); };
  var cards = load();
  var editingId = null;
  var chosenColor = COLORS[0];
  var wakeLock = null;

  /* ---------- opslag ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(validCard) : [];
    } catch (e) { return []; }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(cards));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      return true;
    } catch (e) {
      toast('Opslaan lukte niet. Is de opslag van je iPhone vol?');
      return false;
    }
  }
  function validCard(c) {
    return c && typeof c.name === 'string' && typeof c.number === 'string' && c.name.trim() && c.number.trim();
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* ---------- barcode tekenen ---------- */
  function checkDigitOk(d) {
    var sum = 0, n = d.length;
    for (var i = 0; i < n - 1; i++) {
      var w = ((n - 1 - i) % 2 === 1) ? 3 : 1;
      sum += +d[i] * w;
    }
    return (10 - (sum % 10)) % 10 === +d[n - 1];
  }
  function resolveFormat(fmt, number) {
    if (fmt && fmt !== 'auto') return fmt;
    var d = number.replace(/\s+/g, '');
    if (/^\d+$/.test(d)) {
      if (d.length === 13 && checkDigitOk(d)) return 'ean13';
      if (d.length === 8 && checkDigitOk(d)) return 'ean8';
      if (d.length === 12 && checkDigitOk(d)) return 'upca';
    }
    return 'code128';
  }
  function drawCode(canvas, fmt, number, big) {
    var bcid = resolveFormat(fmt, number);
    var text = NUMERIC[bcid] ? number.replace(/\s+/g, '') : number;
    var sq = !!SQUARE[bcid];
    var opts = {
      bcid: bcid, text: text, includetext: false,
      scale: sq ? (big ? 10 : 5) : (big ? 4 : 2),
      backgroundcolor: 'FFFFFF',
      paddingwidth: sq ? 4 : 12, paddingheight: 4
    };
    if (!sq) opts.height = bcid === 'pdf417' ? undefined : (big ? 22 : 12);
    if (bcid === 'pdf417') { opts.scale = big ? 3 : 2; opts.rowmult = 3; }
    canvas.classList.toggle('square', sq);
    window.bwipjs.toCanvas(canvas, opts);
    return bcid;
  }

  /* ---------- lijst ---------- */
  function isLight(hex) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 160;
  }
  function render() {
    var list = $('list');
    list.textContent = '';
    var q = norm($('q').value);
    var sorted = cards.filter(function (c) { return !q || norm(c.name + ' ' + (c.note || '')).indexOf(q) > -1; }).sort(function (a, b) {
      if (q) { var sa = norm(a.name).indexOf(q) === 0, sb = norm(b.name).indexOf(q) === 0; if (sa !== sb) return sa ? -1 : 1; }
      return a.name.localeCompare(b.name, 'nl', { sensitivity: 'base' });
    });
    sorted.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'card' + (isLight(c.color || COLORS[0]) ? ' light' : '');
      b.style.background = c.color || COLORS[0];
      if ((c.color || '').toLowerCase() === '#ffffff') b.style.boxShadow = 'inset 0 0 0 1px #d0d0d0, 0 2px 8px rgba(0,0,0,.12)';
      var n = document.createElement('b'); n.textContent = c.name;
      var s = document.createElement('small'); s.textContent = c.note || c.number;
      b.appendChild(n); b.appendChild(s);
      b.addEventListener('click', function () { openShow(c.id); });
      list.appendChild(b);
    });
    $('empty').hidden = cards.length > 0;
    $('searchBar').hidden = cards.length === 0;
    $('noHits').hidden = !(cards.length && q && !sorted.length);
    $('installHint').hidden = isStandalone();
  }
  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  $('q').addEventListener('input', render);
  $('q').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); var first = $('list').querySelector('.card'); this.blur(); if (first && norm(this.value)) first.click(); }
  });

  function isStandalone() {
    return window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  }

  /* ---------- schermen openen en sluiten ---------- */
  function openSheet(id) { $(id).hidden = false; document.body.style.overflow = 'hidden'; }
  function closeSheet(id) {
    $(id).hidden = true;
    if (id === 'scanner') stopScan();
    if (id === 'show') releaseWake();
    if (['show', 'form', 'menu'].every(function (s) { return $(s).hidden; })) document.body.style.overflow = '';
  }
  document.querySelectorAll('[data-close]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      closeSheet(b.closest('section').id);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('confirm').hidden) { $('confirmNo').click(); return; }
    ['scanner', 'menu', 'form', 'show'].some(function (id) {
      if (!$(id).hidden) { closeSheet(id); return true; }
    });
  });

  /* ---------- kaart tonen ---------- */
  var showingId = null;
  function openShow(id) {
    var c = find(id); if (!c) return;
    showingId = id;
    $('showName').textContent = c.name;
    $('showNumber').textContent = c.number;
    $('showNote').textContent = c.note || '';
    $('codeErr').hidden = true;
    $('codeCanvas').hidden = false;
    try { drawCode($('codeCanvas'), c.format, c.number, true); }
    catch (e) {
      $('codeCanvas').hidden = true;
      $('codeErr').hidden = false;
      $('codeErr').textContent = 'Deze barcode kon niet getekend worden. Laat het nummer hieronder zien, of wijzig de soort code.';
    }
    openSheet('show');
    requestWake();
  }
  function find(id) { for (var i = 0; i < cards.length; i++) if (cards[i].id === id) return cards[i]; return null; }
  $('btnEdit').addEventListener('click', function () { var id = showingId; closeSheet('show'); openForm(id); });

  function requestWake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () {});
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && !$('show').hidden) requestWake();
  });

  /* ---------- formulier ---------- */
  var sel = $('fFormat');
  FORMATS.forEach(function (f) { var o = document.createElement('option'); o.value = f[0]; o.textContent = f[1]; sel.appendChild(o); });
  var upce = document.createElement('option'); upce.value = 'upce'; upce.textContent = 'UPC-E'; sel.appendChild(upce);

  COLORS.forEach(function (col) {
    var b = document.createElement('button');
    b.type = 'button'; b.style.background = col; b.setAttribute('aria-label', 'Kleur ' + col);
    b.dataset.color = col;
    b.addEventListener('click', function () { setColor(col); });
    $('colors').appendChild(b);
  });
  function setColor(col) {
    chosenColor = col;
    $('colors').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.color === col ? 'true' : 'false'); });
  }

  function openForm(id) {
    editingId = id || null;
    var c = id ? find(id) : null;
    $('formTitle').textContent = c ? 'Kaart wijzigen' : 'Nieuwe kaart';
    $('fName').value = c ? c.name : '';
    $('fNumber').value = c ? c.number : '';
    $('fNote').value = c ? (c.note || '') : '';
    sel.value = c ? (c.format || 'auto') : 'auto';
    setColor(c ? (c.color || COLORS[0]) : COLORS[cards.length % (COLORS.length - 1)]);
    $('btnDelete').hidden = !c;
    $('scanMsg').hidden = true;
    $('filePhoto').value = '';
    updatePreview();
    openSheet('form');
  }
  $('btnAdd').addEventListener('click', function () { openForm(null); });

  function updatePreview() {
    var num = $('fNumber').value.trim();
    var cv = $('prevCanvas');
    $('prevErr').hidden = true;
    if (!num) { cv.hidden = true; return true; }
    try { drawCode(cv, sel.value, num, false); cv.hidden = false; return true; }
    catch (e) {
      cv.hidden = true;
      $('prevErr').hidden = false;
      $('prevErr').textContent = 'Dit nummer past niet bij ' + (LABEL[sel.value] || sel.value) + '. Kies Automatisch of Code 128, of controleer het nummer.';
      return false;
    }
  }
  $('fNumber').addEventListener('input', updatePreview);
  sel.addEventListener('change', updatePreview);

  $('cardForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('fName').value.trim();
    var number = $('fNumber').value.trim();
    if (!name) { $('fName').focus(); toast('Vul de naam van de winkel in.'); return; }
    if (!number) { $('fNumber').focus(); toast('Vul het kaartnummer in of scan de kaart.'); return; }
    if (!updatePreview()) { toast('De barcode klopt nog niet, zie de melding onderaan.'); return; }
    var data = { name: name, number: number, format: sel.value, color: chosenColor, note: $('fNote').value.trim() };
    if (editingId) {
      var c = find(editingId);
      Object.keys(data).forEach(function (k) { c[k] = data[k]; });
      c.updated = Date.now();
    } else {
      data.id = uid(); data.created = Date.now();
      cards.push(data);
    }
    if (save()) { closeSheet('form'); render(); toast(editingId ? 'Kaart bijgewerkt.' : 'Kaart bewaard.'); }
  });

  $('btnDelete').addEventListener('click', function () {
    var c = find(editingId); if (!c) return;
    ask('Weet je zeker dat je "' + c.name + '" wilt verwijderen? Dit kun je niet ongedaan maken.', 'Verwijder', function () {
      cards = cards.filter(function (x) { return x.id !== c.id; });
      save(); closeSheet('form'); render(); toast('Kaart verwijderd.');
    });
  });

  /* ---------- scannen: decoder ---------- */
  var reader = null;
  function getReader() {
    if (reader) return reader;
    var Z = window.ZXing;
    var hints = new Map();
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    reader = new Z.MultiFormatReader();
    reader.setHints(hints);
    return reader;
  }
  function decodeCanvas(canvas, alt) {
    var Z = window.ZXing;
    try {
      var src = new Z.HTMLCanvasElementLuminanceSource(canvas);
      var bin = alt ? new Z.GlobalHistogramBinarizer(src) : new Z.HybridBinarizer(src);
      var res = getReader().decode(new Z.BinaryBitmap(bin));
      return { text: res.getText(), format: Z.BarcodeFormat[res.getBarcodeFormat()] };
    } catch (e) { return null; }
  }
  function foundCode(r) {
    var bcid = ZX2BWIP[r.format] || 'code128';
    var text = r.text;
    // UPC-A wordt soms als EAN-13 met voorloopnul gelezen; dat is prima.
    $('fNumber').value = text;
    sel.value = bcid;
    if (!updatePreview()) { sel.value = 'auto'; updatePreview(); }
    var m = $('scanMsg');
    m.hidden = false; m.className = 'msg ok';
    m.textContent = 'Gevonden: ' + (LABEL[bcid] || r.format) + '. Controleer of het nummer klopt met je pasje' + ($('fName').value ? '' : ' en vul de naam in') + '.';
    if (!$('fName').value) $('fName').focus();
  }

  /* ---------- scannen: live camera ---------- */
  var stream = null, scanTimer = null, scanCanvas = document.createElement('canvas'), flip = false;
  $('btnScan').addEventListener('click', function () {
    var m = $('scanMsg');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
      m.hidden = false; m.className = 'msg bad';
      m.textContent = 'De live camera werkt hier niet. Gebruik "Uit foto of screenshot": maak een foto van de barcode.';
      return;
    }
    openSheet('scanner');
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then(function (s) {
        if ($('scanner').hidden) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s;
        var v = $('video');
        v.srcObject = s;
        var p = v.play(); if (p && p.catch) p.catch(function () {});
        tick();
      })
      .catch(function (err) {
        closeSheet('scanner');
        m.hidden = false; m.className = 'msg bad';
        m.textContent = (err && err.name === 'NotAllowedError')
          ? 'Geen toegang tot de camera. Sta de camera toe (Instellingen, Safari, Camera) of gebruik "Uit foto of screenshot".'
          : 'De camera kon niet starten. Gebruik "Uit foto of screenshot".';
      });
  });
  function tick() {
    scanTimer = setTimeout(function () {
      if (!stream) return;
      var v = $('video');
      if (v.readyState >= 2 && v.videoWidth) {
        // middelste deel van het beeld, waar het kader staat
        var vw = v.videoWidth, vh = v.videoHeight;
        var cw = vw * 0.8, ch = Math.min(vh * 0.6, cw / 1.2);
        var sx = (vw - cw) / 2, sy = (vh - ch) / 2;
        var scale = Math.min(1, 1000 / cw);
        scanCanvas.width = Math.round(cw * scale); scanCanvas.height = Math.round(ch * scale);
        var ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(v, sx, sy, cw, ch, 0, 0, scanCanvas.width, scanCanvas.height);
        flip = !flip;
        var r = decodeCanvas(scanCanvas, flip);
        if (r) { closeSheet('scanner'); foundCode(r); return; }
      }
      tick();
    }, 120);
  }
  function stopScan() {
    clearTimeout(scanTimer);
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    $('video').srcObject = null;
  }

  /* ---------- scannen: uit foto ---------- */
  $('filePhoto').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var m = $('scanMsg');
    m.hidden = false; m.className = 'msg'; m.textContent = 'Bezig met zoeken naar een barcode...';
    var url = URL.createObjectURL(f);
    var img = new Image();
    img.onload = function () {
      setTimeout(function () {
        var r = decodeImage(img);
        URL.revokeObjectURL(url);
        if (r) foundCode(r);
        else {
          m.className = 'msg bad';
          m.textContent = 'Geen barcode gevonden. Maak een scherpe foto van dichtbij, recht van voren en zonder schittering. Of typ het nummer over.';
        }
      }, 30);
    };
    img.onerror = function () { URL.revokeObjectURL(url); m.className = 'msg bad'; m.textContent = 'Deze foto kon niet geopend worden.'; };
    img.src = url;
  });
  function decodeImage(img) {
    var sizes = [1400, 900, 2000];
    for (var i = 0; i < sizes.length; i++) {
      for (var rot = 0; rot < 2; rot++) {
        var c = document.createElement('canvas');
        var w = img.naturalWidth, h = img.naturalHeight;
        var s = Math.min(1, sizes[i] / Math.max(w, h));
        var dw = Math.round(w * s), dh = Math.round(h * s);
        c.width = rot ? dh : dw; c.height = rot ? dw : dh;
        var ctx = c.getContext('2d', { willReadFrequently: true });
        if (rot) { ctx.translate(dh, 0); ctx.rotate(Math.PI / 2); }
        ctx.drawImage(img, 0, 0, dw, dh);
        var r = decodeCanvas(c, false) || decodeCanvas(c, true);
        if (r) return r;
      }
    }
    return null;
  }

  /* ---------- menu en back-up ---------- */
  $('btnMenu').addEventListener('click', function () {
    $('menuMsg').hidden = true;
    $('ver').textContent = VER;
    var info = $('persistInfo');
    info.textContent = '';
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (p) {
        info.textContent = p ? 'Je iPhone heeft beloofd deze gegevens niet zelf op te ruimen.' : (isStandalone() ? '' : 'Let op: open de app via het icoontje op je beginscherm. Websites in Safari die je een paar weken niet opent, kunnen hun gegevens kwijtraken.');
      }).catch(function () {});
    }
    openSheet('menu');
  });

  $('btnExport').addEventListener('click', function () {
    if (!cards.length) { menuMsg('Er zijn nog geen kaarten om te bewaren.', true); return; }
    var d = new Date();
    var stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    var json = JSON.stringify({ app: 'kaartjes', version: 1, exported: d.toISOString(), cards: cards }, null, 2);
    var name = 'kaartjes-backup-' + stamp + '.json';
    var file = null;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Kaartjes back-up' })
        .then(function () { menuMsg('Back-up gemaakt. Kies bij het delen bijvoorbeeld "Bewaar in Bestanden".'); })
        .catch(function (e) { if (e && e.name !== 'AbortError') downloadBlob(json, name); });
    } else {
      downloadBlob(json, name);
    }
  });
  function downloadBlob(json, name) {
    var url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    menuMsg('Back-up gedownload als ' + name + '.');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function menuMsg(t, bad) { var m = $('menuMsg'); m.hidden = false; m.className = 'msg' + (bad ? ' bad' : ' ok'); m.textContent = t; }

  $('fileImport').addEventListener('change', function () {
    var f = this.files && this.files[0]; var input = this; if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      input.value = '';
      var data;
      try { data = JSON.parse(fr.result); } catch (e) { menuMsg('Dit is geen geldig back-upbestand.', true); return; }
      var list = Array.isArray(data) ? data : (data && data.cards);
      if (!Array.isArray(list)) { menuMsg('In dit bestand staan geen kaarten.', true); return; }
      var added = 0, skipped = 0;
      list.forEach(function (c) {
        if (!validCard(c)) { skipped++; return; }
        var dup = cards.some(function (x) { return x.id === c.id || (x.name === c.name && x.number === c.number); });
        if (dup) { skipped++; return; }
        cards.push({
          id: typeof c.id === 'string' ? c.id : uid(), name: String(c.name).slice(0, 40), number: String(c.number).slice(0, 500),
          format: FORMATS.some(function (x) { return x[0] === c.format; }) || c.format === 'upce' ? c.format : 'auto',
          color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : COLORS[0], note: typeof c.note === 'string' ? c.note.slice(0, 80) : '',
          created: +c.created || Date.now()
        });
        added++;
      });
      save(); render();
      menuMsg(added + ' kaart' + (added === 1 ? '' : 'en') + ' teruggezet' + (skipped ? ', ' + skipped + ' overgeslagen (stonden er al).' : '.'));
    };
    fr.onerror = function () { menuMsg('Het bestand kon niet gelezen worden.', true); };
    fr.readAsText(f);
  });

  /* ---------- kleine hulpjes ---------- */
  var confirmCb = null;
  function ask(text, yesLabel, cb) {
    $('confirmText').textContent = text; $('confirmYes').textContent = yesLabel; confirmCb = cb;
    $('confirm').hidden = false; $('confirmNo').focus();
  }
  $('confirmNo').addEventListener('click', function () { $('confirm').hidden = true; confirmCb = null; });
  $('confirmYes').addEventListener('click', function () { $('confirm').hidden = true; var cb = confirmCb; confirmCb = null; if (cb) cb(); });

  var toastT = null;
  function toast(t) {
    var el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 2600);
  }

  render();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(function () {});
    // Nieuwe versie geïnstalleerd: één keer herladen zodat je hem meteen ziet.
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !window.__herladen) { window.__herladen = true; location.reload(); }
    });
  }
})();

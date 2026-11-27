/* Cartes à tirer — atelier formateur + carte étudiant, sans serveur. */
(function () {
  'use strict';

  var MAX_CHARS = 500;
  var MAX_CARDS = 60;
  var STORE_KEY = 'cartes-a-tirer.jeux.v1';
  var app = document.getElementById('app');

  // ---------- utilitaires ----------

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    [].concat(children || []).forEach(function (c) {
      if (c == null) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function toast(msg) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var t = h('div', { class: 'toast', role: 'status', text: msg });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function shuffle(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = a[j]; a[j] = a[k]; a[k] = tmp;
    }
    return a;
  }

  // Texte <-> base64url (UTF-8), pour loger la carte dans le fragment du lien.
  function encode(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(str) {
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function cardUrl(deckName, text) {
    return location.origin + location.pathname + '#c=' + encode([deckName, text]);
  }

  function qrSvg(data) {
    var qr = qrcode(0, 'L');
    qr.addData(data);
    qr.make();
    var n = qr.getModuleCount();
    var margin = 2;
    var d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += 'M' + (c + margin) + ' ' + (r + margin) + 'h1v1h-1z';
      }
    }
    var size = n + margin * 2;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR code de la carte');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#000');
    svg.appendChild(path);
    return svg;
  }

  // ---------- stockage ----------

  function loadDecks() {
    try {
      var v = JSON.parse(localStorage.getItem(STORE_KEY));
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  function saveDecks(decks) {
    localStorage.setItem(STORE_KEY, JSON.stringify(decks));
  }

  function getDeck(id) {
    return loadDecks().filter(function (d) { return d.id === id; })[0] || null;
  }

  function putDeck(deck) {
    var decks = loadDecks();
    var i = decks.map(function (d) { return d.id; }).indexOf(deck.id);
    if (i >= 0) decks[i] = deck; else decks.unshift(deck);
    saveDecks(decks);
  }

  function resetDraw(deck) {
    deck.order = shuffle(deck.cards.length);
    deck.drawn = [];
  }

  // Accepte un jeu importé seulement s'il a la bonne forme.
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cards)) return null;
    var cards = raw.cards
      .filter(function (c) { return typeof c === 'string' && c.trim(); })
      .slice(0, MAX_CARDS)
      .map(function (c) { return c.trim().slice(0, MAX_CHARS); });
    if (!cards.length) return null;
    var deck = { id: uid(), name: String(raw.name || 'Jeu importé').slice(0, 80), cards: cards };
    resetDraw(deck);
    return deck;
  }

  // ---------- vues ----------

  function render(nodes) {
    app.replaceChildren.apply(app, [].concat(nodes));
    window.scrollTo(0, 0);
  }

  function viewHome() {
    var decks = loadDecks();
    var fileInput = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: function () {
        var f = fileInput.files[0];
        if (!f) return;
        f.text().then(function (txt) {
          var deck = null;
          try { deck = sanitize(JSON.parse(txt)); } catch (e) { /* fichier illisible */ }
          if (!deck) { toast('Fichier non reconnu'); return; }
          putDeck(deck);
          toast('Jeu importé');
          viewHome();
        });
      }
    });

    var list = decks.length
      ? decks.map(function (d) {
          var left = d.cards.length - (d.drawn || []).length;
          return h('section', { class: 'deck' }, [
            h('h2', { text: d.name }),
            h('div', { class: 'muted', text: d.cards.length + ' carte' + (d.cards.length > 1 ? 's' : '') +
              ((d.drawn || []).length ? ' · ' + left + ' encore face cachée' : '') }),
            h('div', { class: 'row' }, [
              h('a', { class: 'btn primary', href: '#/tirage/' + d.id, text: 'Tirer' }),
              h('a', { class: 'btn', href: '#/jeu/' + d.id, text: 'Modifier' }),
              h('button', { text: 'Dupliquer', onclick: function () {
                var copy = { id: uid(), name: d.name + ' (copie)', cards: d.cards.slice() };
                resetDraw(copy); putDeck(copy); viewHome();
              } }),
              h('button', { text: 'Exporter', onclick: function () { exportDeck(d); } })
            ])
          ]);
        })
      : [h('div', { class: 'empty' }, [
          h('p', { text: 'Aucun jeu pour l’instant.' }),
          h('p', { class: 'muted', text: 'Crée un jeu, saisis le texte de chaque carte, puis lance le tirage.' })
        ])];

    render([
      h('h1', { text: 'Cartes à tirer' }),
      h('div', {}, list),
      fileInput,
      h('div', { class: 'sticky' }, h('div', { class: 'row' }, [
        h('a', { class: 'btn primary', href: '#/jeu/nouveau', text: 'Nouveau jeu' }),
        h('button', { text: 'Importer', onclick: function () { fileInput.click(); } })
      ]))
    ]);
  }

  function exportDeck(d) {
    var blob = new Blob([JSON.stringify({ name: d.name, cards: d.cards }, null, 2)], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: (d.name || 'jeu').replace(/[^\w\- ]+/g, '').trim() + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function viewEdit(id) {
    var existing = id === 'nouveau' ? null : getDeck(id);
    if (id !== 'nouveau' && !existing) { location.hash = '#/'; return; }

    var name = existing ? existing.name : '';
    var texts = existing ? existing.cards.slice() : ['', '', '', '', '', ''];

    var nameInput = h('input', { type: 'text', id: 'nom', maxlength: 80, value: name, placeholder: 'Ex. Évènements — cas Dupont',
      oninput: function () { name = nameInput.value; } });
    var countInput = h('input', { type: 'number', id: 'nb', min: 1, max: MAX_CARDS, inputmode: 'numeric', value: texts.length,
      onchange: function () { setCount(parseInt(countInput.value, 10)); } });
    var fields = h('div');

    function setCount(n) {
      if (!(n >= 1)) n = 1;
      if (n > MAX_CARDS) n = MAX_CARDS;
      // On ne supprime jamais du texte déjà saisi sans le dire.
      var lost = texts.slice(n).filter(function (t) { return t.trim(); }).length;
      if (lost && !confirm(lost + ' carte' + (lost > 1 ? 's' : '') + ' déjà remplie' + (lost > 1 ? 's' : '') + ' sera supprimée. Continuer ?')) {
        n = texts.length;
      }
      while (texts.length < n) texts.push('');
      texts.length = n;
      countInput.value = n;
      drawFields();
    }

    function drawFields() {
      fields.replaceChildren.apply(fields, texts.map(function (t, i) {
        var counter = h('span', { class: 'count', text: t.length + ' / ' + MAX_CHARS });
        var ta = h('textarea', { id: 'carte' + i, maxlength: MAX_CHARS, rows: 3, oninput: function () {
          texts[i] = ta.value;
          counter.textContent = ta.value.length + ' / ' + MAX_CHARS;
          counter.classList.toggle('over', ta.value.length >= MAX_CHARS);
        } });
        ta.value = t;
        return h('div', { class: 'cardfield' }, [
          h('label', { for: 'carte' + i }, ['Carte ' + (i + 1), counter]),
          ta
        ]);
      }));
    }

    function save() {
      var cards = texts.map(function (t) { return t.trim(); }).filter(Boolean);
      if (!cards.length) { toast('Remplis au moins une carte'); return null; }
      var deck = existing || { id: uid() };
      var changed = !existing || JSON.stringify(existing.cards) !== JSON.stringify(cards);
      deck.name = name.trim() || 'Jeu sans nom';
      deck.cards = cards;
      // Un contenu modifié invalide le tirage en cours.
      if (changed || !deck.order) resetDraw(deck);
      putDeck(deck);
      existing = deck;
      return deck;
    }

    drawFields();
    render([
      h('div', { class: 'bar' }, [
        h('a', { class: 'btn ghost', href: '#/', 'aria-label': 'Retour aux jeux', text: '←' }),
        h('h1', { text: existing ? 'Modifier le jeu' : 'Nouveau jeu' })
      ]),
      h('div', { class: 'field' }, [h('label', { for: 'nom', text: 'Nom du jeu' }), nameInput]),
      h('div', { class: 'field' }, [
        h('label', { for: 'nb', text: 'Nombre de cartes' }),
        h('div', { class: 'stepper' }, [
          h('button', { 'aria-label': 'Une carte de moins', text: '−', onclick: function () { setCount(texts.length - 1); } }),
          countInput,
          h('button', { 'aria-label': 'Une carte de plus', text: '+', onclick: function () { setCount(texts.length + 1); } })
        ]),
        h('p', { class: 'muted', text: 'Les cartes laissées vides sont ignorées au tirage.' })
      ]),
      fields,
      existing ? h('button', { class: 'danger', text: 'Supprimer ce jeu', onclick: function () {
        if (!confirm('Supprimer définitivement « ' + existing.name + ' » ?')) return;
        saveDecks(loadDecks().filter(function (d) { return d.id !== existing.id; }));
        location.hash = '#/';
      } }) : null,
      h('div', { class: 'sticky' }, h('div', { class: 'row' }, [
        h('button', { text: 'Enregistrer', onclick: function () { if (save()) { toast('Jeu enregistré'); location.hash = '#/'; } } }),
        h('button', { class: 'primary', text: 'Enregistrer et tirer', onclick: function () {
          var d = save(); if (d) location.hash = '#/tirage/' + d.id;
        } })
      ]))
    ]);
  }

  function viewDraw(id) {
    var deck = getDeck(id);
    if (!deck) { location.hash = '#/'; return; }
    // Aucun tirage en cours : on repart d'un vrai mélange, avec l'animation complète.
    var fresh = !deck.order || deck.order.length !== deck.cards.length || !(deck.drawn || []).length;
    if (fresh) { resetDraw(deck); putDeck(deck); }
    document.body.classList.add('table');

    var grid = h('div', { class: 'grid' });
    var status = h('p', { class: 'muted' });

    function paint() {
      var left = deck.cards.length - deck.drawn.length;
      status.textContent = left
        ? left + ' carte' + (left > 1 ? 's' : '') + ' face cachée sur ' + deck.cards.length + '. Touche une carte pour la retourner.'
        : 'Toutes les cartes ont été tirées.';
      grid.replaceChildren.apply(grid, deck.order.map(function (cardIndex, pos) {
        var drawn = deck.drawn.indexOf(cardIndex) >= 0;
        return h('button', {
          class: 'back' + (drawn ? ' drawn' : ' pattern'),
          'aria-label': 'Carte ' + (pos + 1) + (drawn ? ', déjà tirée' : ', face cachée'),
          onclick: function (e) {
            var btn = e.currentTarget;
            var rect = btn.getBoundingClientRect();
            if (!drawn) {
              deck.drawn.push(cardIndex); putDeck(deck);
              btn.style.visibility = 'hidden'; // la carte « quitte » la table pendant qu'elle se retourne
              if (navigator.vibrate) navigator.vibrate(12);
            }
            reveal(deck, cardIndex, !drawn, function () { paint(); }, rect);
          }
        }, drawn ? 'Tirée' : h('span', { class: 'seal', text: String(pos + 1) }));
      }));
    }

    paint();
    render([
      h('div', { class: 'bar' }, [
        h('a', { class: 'btn ghost', href: '#/', 'aria-label': 'Retour aux jeux', text: '←' }),
        h('h1', { text: deck.name })
      ]),
      status,
      grid,
      h('div', { class: 'sticky' }, h('div', { class: 'row' }, [
        h('button', { text: 'Remélanger', onclick: function () {
          if (deck.drawn.length && !confirm('Remettre toutes les cartes face cachée dans un nouvel ordre ?')) return;
          resetDraw(deck); putDeck(deck); paint(); dealIn(grid, true);
        } })
      ]))
    ]);
    dealIn(grid, fresh);
  }

  function calm() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  }

  // Les cartes partent d'un paquet au centre, sont battues (si shuffle), puis distribuées une à une.
  function dealIn(grid, shuffleFirst) {
    var cards = [].slice.call(grid.children);
    if (calm() || !cards.length) return;
    var g = grid.getBoundingClientRect();
    var cx = g.left + g.width / 2;
    var cy = g.top + Math.min(g.height, window.innerHeight - g.top - 90) / 2;
    var riffle = shuffleFirst ? 760 : 0;
    var hold = shuffleFirst ? 120 : 60;
    var step = Math.min(55, 900 / cards.length);
    var deal = 380;
    var last = null;

    grid.classList.add('busy');
    cards.forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      var dx = cx - (r.left + r.width / 2);
      var dy = cy - (r.top + r.height / 2);
      var side = i % 2 ? 1 : -1;
      var spread = Math.min(r.width * 0.62, 70);
      var tilt = function () { return (Math.random() * 8 - 4).toFixed(1); };
      var at = function (x, rot) { return 'translate(' + (dx + x) + 'px,' + dy + 'px) rotate(' + rot + 'deg)'; };
      var start = riffle + hold + i * step;
      var total = start + deal;
      var frames = [{ transform: at(0, tilt()), offset: 0 }];
      if (shuffleFirst) {
        // Deux coupes : le paquet s'ouvre en deux moitiés qui se croisent, deux fois.
        frames.push({ transform: at(side * spread, side * 7), offset: 190 / total });
        frames.push({ transform: at(0, tilt()), offset: 380 / total });
        frames.push({ transform: at(-side * spread, -side * 7), offset: 570 / total });
        frames.push({ transform: at(0, 0), offset: riffle / total });
      }
      frames.push({ transform: at(0, 0), offset: start / total, easing: 'cubic-bezier(.2,.8,.2,1)' });
      frames.push({ transform: 'none', offset: 1 });
      el.style.zIndex = String(cards.length - i);
      last = el.animate(frames, { duration: total, easing: 'ease-in-out' });
      last.onfinish = function () { el.style.zIndex = ''; };
    });
    var done = function () { grid.classList.remove('busy'); };
    last.finished.then(done, done);
  }

  function reveal(deck, cardIndex, animate, onClose, origin) {
    var text = deck.cards[cardIndex];
    var qrBox = h('div', { class: 'qr' });
    try { qrBox.appendChild(qrSvg(cardUrl(deck.name, text))); }
    catch (e) { qrBox.textContent = 'QR indisponible : texte trop long.'; }

    var closeBtn = h('button', { class: 'primary', text: 'Fermer' });
    var flip = h('div', { class: 'flip' }, [
      h('div', { class: 'face front' }, [
        h('div', { class: 'cardhead', text: deck.name }),
        h('p', { class: 'cardtext', text: text }),
        qrBox,
        h('p', { class: 'muted hint', text: 'Scanne le QR pour garder ta carte.' }),
        closeBtn
      ]),
      h('div', { class: 'face rear pattern', 'aria-hidden': 'true' }, h('span', { class: 'seal', text: '?' }))
    ]);
    var overlay = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Carte tirée' }, flip);

    function close() {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      onClose();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    if (!calm()) {
      overlay.animate([{ backgroundColor: 'rgba(20,24,36,0)' }, { backgroundColor: 'rgba(20,24,36,.82)' }], { duration: 300, easing: 'ease-out' });
      if (animate && origin) {
        // La carte part de sa place sur la table, se soulève et se retourne en venant au centre.
        var f = flip.getBoundingClientRect();
        var dx = origin.left + origin.width / 2 - (f.left + f.width / 2);
        var dy = origin.top + origin.height / 2 - (f.top + f.height / 2);
        var sx = origin.width / f.width, sy = origin.height / f.height;
        flip.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ') rotateY(180deg)', offset: 0 },
          { transform: 'translate(' + dx * 0.45 + 'px,' + (dy * 0.45 - 30) + 'px) scale(' + (sx + 1) / 2 * 1.08 + ',' + (sy + 1) / 2 * 1.08 + ') rotateY(100deg)', offset: 0.5 },
          { transform: 'translate(0,0) scale(1,1) rotateY(0deg)', offset: 1 }
        ], { duration: 800, easing: 'cubic-bezier(.5,.05,.3,1)' });
      } else {
        flip.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
      }
    }
    closeBtn.focus();
  }

  function viewStudent(payload) {
    var data;
    try { data = decode(payload); } catch (e) { data = null; }
    if (!Array.isArray(data) || typeof data[1] !== 'string') {
      render(h('div', { class: 'student' }, h('div', { class: 'paper' },
        h('p', { text: 'Ce lien de carte est incomplet. Scanne à nouveau le QR code.' }))));
      return;
    }
    var deckName = String(data[0] || 'Carte tirée');
    var text = data[1];
    var mailto = 'mailto:?subject=' + encodeURIComponent('Ma carte — ' + deckName) +
      '&body=' + encodeURIComponent(text + '\n\n— ' + deckName);

    document.title = 'Ma carte — ' + deckName;
    render(h('div', { class: 'student' }, [
      h('div', { class: 'paper' }, [
        h('div', { class: 'cardhead', text: deckName }),
        h('p', { class: 'cardtext', text: text }),
        h('div', { class: 'cardfoot' }, [h('span', { text: 'Carte tirée' }), h('span', { text: today() })])
      ]),
      h('button', { class: 'primary', text: 'Enregistrer l’image', onclick: function () { saveImage(deckName, text); } }),
      h('a', { class: 'btn', href: mailto, text: 'Me l’envoyer par mail (texte)' }),
      h('button', { text: 'Copier le texte', onclick: function () {
        navigator.clipboard.writeText(text).then(
          function () { toast('Texte copié'); },
          function () { toast('Copie impossible sur cet appareil'); });
      } })
    ]));
  }

  // ---------- carte en image ----------

  function today() {
    return new Date().toLocaleDateString('fr-FR');
  }

  // Découpe le texte en lignes tenant dans maxWidth (retours à la ligne conservés).
  function wrap(ctx, text, maxWidth) {
    var lines = [];
    text.split('\n').forEach(function (para) {
      var line = '';
      para.split(/\s+/).forEach(function (word) {
        // Un mot plus large que la carte est coupé caractère par caractère.
        while (ctx.measureText(word).width > maxWidth) {
          var cut = word.length - 1;
          while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > maxWidth) cut--;
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        var test = line ? line + ' ' + word : word;
        if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = word; }
        else line = test;
      });
      lines.push(line);
    });
    return lines;
  }

  function drawCard(deckName, text) {
    var W = 1000, H = 1400, PAD = 90;
    var SERIF = 'Georgia, "Times New Roman", serif';
    var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, W, H);

    // En-tête : nom du jeu en capitales espacées, puis filet.
    ctx.fillStyle = '#6b7183';
    ctx.font = '30px ' + SANS;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    var y = PAD + 30;
    wrap(ctx, deckName.toUpperCase(), W - PAD * 2).slice(0, 2).forEach(function (l) {
      ctx.fillText(l, PAD, y); y += 42;
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    var ruleY = y - 14;
    ctx.fillStyle = '#1f2a44';
    ctx.fillRect(PAD, ruleY, W - PAD * 2, 3);

    // Pied.
    var footY = H - PAD;
    ctx.fillStyle = '#9a9faf';
    ctx.font = '28px ' + SANS;
    ctx.fillText('Carte tirée', PAD, footY);
    ctx.textAlign = 'right';
    ctx.fillText(today(), W - PAD, footY);
    ctx.textAlign = 'left';

    // Texte : la plus grande taille qui tient entre le filet et le pied.
    var top = ruleY + 60, bottom = footY - 80, size = 78, lines;
    for (;;) {
      ctx.font = size + 'px ' + SERIF;
      lines = wrap(ctx, text, W - PAD * 2);
      if (lines.length * size * 1.38 <= bottom - top || size <= 26) break;
      size -= 2;
    }
    var lh = size * 1.38;
    var startY = top + (bottom - top - lines.length * lh) / 2 + size;
    ctx.fillStyle = '#1c2233';
    lines.forEach(function (l, i) { ctx.fillText(l, PAD, startY + i * lh); });

    return canvas;
  }

  function saveImage(deckName, text) {
    drawCard(deckName, text).toBlob(function (blob) {
      if (!blob) { toast('Image impossible sur cet appareil'); return; }
      var file = new File([blob], 'ma-carte.png', { type: 'image/png' });
      // Sur téléphone : feuille de partage (Photos, Mail avec pièce jointe…). Sinon : téléchargement.
      var touch = matchMedia('(pointer: coarse)').matches;
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Ma carte — ' + deckName }).catch(function (e) {
          if (e && e.name !== 'AbortError') download(blob);
        });
      } else {
        download(blob);
      }
    }, 'image/png');
  }

  function download(blob) {
    var a = h('a', { href: URL.createObjectURL(blob), download: 'ma-carte.png' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Image enregistrée');
  }

  // ---------- routage ----------

  function route() {
    var overlay = document.querySelector('.overlay');
    if (overlay) overlay.remove();
    document.body.classList.remove('table');
    var hash = location.hash;
    var m;
    if ((m = /^#c=(.+)$/.exec(hash))) return viewStudent(m[1]);
    document.title = 'Cartes à tirer';
    if ((m = /^#\/jeu\/(.+)$/.exec(hash))) return viewEdit(m[1]);
    if ((m = /^#\/tirage\/(.+)$/.exec(hash))) return viewDraw(m[1]);
    viewHome();
  }

  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* hors ligne indisponible, sans gravité */ });
  }
})();

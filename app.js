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
    if (!deck.order || deck.order.length !== deck.cards.length) { resetDraw(deck); putDeck(deck); }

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
          class: 'back' + (drawn ? ' drawn' : ''),
          'aria-label': 'Carte ' + (pos + 1) + (drawn ? ', déjà tirée' : ', face cachée'),
          text: drawn ? 'Tirée' : String(pos + 1),
          onclick: function () {
            if (!drawn) { deck.drawn.push(cardIndex); putDeck(deck); }
            reveal(deck, cardIndex, !drawn, paint);
          }
        });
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
          resetDraw(deck); putDeck(deck); paint();
        } })
      ]))
    ]);
  }

  function reveal(deck, cardIndex, animate, onClose) {
    var text = deck.cards[cardIndex];
    var qrBox = h('div', { class: 'qr' });
    try { qrBox.appendChild(qrSvg(cardUrl(deck.name, text))); }
    catch (e) { qrBox.textContent = 'QR indisponible : texte trop long.'; }

    var closeBtn = h('button', { class: 'primary', text: 'Fermer' });
    var flip = h('div', { class: 'flip' + (animate ? '' : ' shown') }, [
      h('div', { class: 'face front' }, [
        h('p', { class: 'cardtext', text: text }),
        qrBox,
        h('p', { class: 'muted hint', text: 'Scanne le QR pour garder ta carte.' }),
        closeBtn
      ]),
      h('div', { class: 'face rear', 'aria-hidden': 'true' })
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
    if (animate) requestAnimationFrame(function () { requestAnimationFrame(function () { flip.classList.add('shown'); }); });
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
        h('div', { class: 'from', text: deckName }),
        h('p', { class: 'cardtext', text: text })
      ]),
      h('a', { class: 'btn primary', href: mailto, text: 'Me l’envoyer par mail' }),
      h('button', { text: 'Copier le texte', onclick: function () {
        navigator.clipboard.writeText(text).then(
          function () { toast('Texte copié'); },
          function () { toast('Copie impossible sur cet appareil'); });
      } })
    ]));
  }

  // ---------- routage ----------

  function route() {
    var overlay = document.querySelector('.overlay');
    if (overlay) overlay.remove();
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

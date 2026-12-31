/* 방 연결 다리: claude.ai 안에서만 되던 room / db / user 기능을 공개 중계 서버(MQTT)로 대신한다.
   defuse-60.html(room), two-thirds.html(db, user)이 사용. 로그인 없이 방 코드만으로 연결된다.
   주고받는 것은 별명과 게임 상태뿐이고 서버에 저장되지 않는다. */
(function () {
  'use strict';
  var LIBS = ['https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js', 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js'];
  var RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  var PREFIX = 'claude-game-box/v1/';
  var BEAT_MS = 4000, GONE_MS = 30000, CONNECT_MS = 12000, REPLY_MS = 6000, RESEND_MS = 1500;

  function rid() {
    var a = new Uint8Array(9);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function merge(base, patch) {
    var out = Object.assign({}, base);
    Object.keys(patch).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      out[k] = isObj(patch[k]) && isObj(out[k]) ? merge(out[k], patch[k]) : patch[k];
    });
    return out;
  }

  // ---------- 중계 서버 ----------
  function loadLib(i) {
    if (window.mqtt) return Promise.resolve();
    if (i >= LIBS.length) return Promise.reject(new Error('mqtt library unavailable'));
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = LIBS[i]; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    }).catch(function () { return loadLib(i + 1); });
  }

  var clients = null, handlers = {}, connectHooks = {};
  function connect() {
    if (!clients) {
      clients = loadLib(0).then(function () {
        return RELAYS.map(function (url) {
          var c = window.mqtt.connect(url, { clientId: 'cgb-' + rid(), clean: true, connectTimeout: 8000, reconnectPeriod: 2500, keepalive: 20 });
          c.on('connect', function () {
            Object.keys(handlers).forEach(function (t) { c.subscribe(t); });
            Object.keys(connectHooks).forEach(function (t) { connectHooks[t](); });
          });
          c.on('message', function (topic, buf) {
            var m = null;
            try { m = JSON.parse(String(buf)); } catch (e) { return; }
            if (isObj(m) && handlers[topic]) handlers[topic](m);
          });
          c.on('error', function () { /* 자동으로 다시 연결한다 */ });
          return c;
        });
      }).catch(function (e) { clients = null; throw e; });
    }
    return clients.then(function (list) {
      return new Promise(function (ok, no) {
        var t0 = Date.now();
        (function check() {
          if (list.some(function (c) { return c.connected; })) return ok(list);
          if (Date.now() - t0 > CONNECT_MS) return no(new Error('relay unreachable'));
          setTimeout(check, 100);
        })();
      });
    });
  }
  // 화면을 껐다 켠 폰은 연결이 끊겨 있을 수 있어 바로 다시 붙는다
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !clients) return;
    clients.then(function (list) { list.forEach(function (c) { if (!c.connected) c.reconnect(); }); }, function () {});
    Object.keys(connectHooks).forEach(function (t) { connectHooks[t](); });
  });

  function openTopic(topic, onMsg, onConnect) {
    return connect().then(function (list) {
      handlers[topic] = onMsg;
      if (onConnect) connectHooks[topic] = onConnect;
      var subs = list.filter(function (c) { return c.connected; }).map(function (c) {
        return new Promise(function (ok) { c.subscribe(topic, function () { ok(); }); });
      });
      return Promise.race(subs).then(function () {
        return {
          send: function (m) {
            var body = JSON.stringify(m);
            list.forEach(function (c) { if (c.connected) c.publish(topic, body); });
          },
          close: function () {
            delete handlers[topic]; delete connectHooks[topic];
            list.forEach(function (c) { if (c.connected) c.unsubscribe(topic); });
          }
        };
      });
    });
  }

  // ---------- room: 접속자끼리 자기 상태를 서로 알린다 ----------
  function joinRoom(name) {
    var me = rid(), seq = 0, mine = null, others = {}, listeners = [], ch = null, closed = false;
    function fire() { listeners.slice().forEach(function (f) { f(); }); }
    function announce() { if (ch && mine && !closed) ch.send({ p: me, n: ++seq, d: mine }); }
    function receive(m) {
      if (typeof m.p !== 'string' || m.p === me || closed) return;
      if (m.bye) { if (others[m.p]) { delete others[m.p]; fire(); } return; }
      if (!isObj(m.d) || typeof m.n !== 'number') return;
      var old = others[m.p];
      if (old && m.n <= old.n) return;
      var body = JSON.stringify(m.d);
      others[m.p] = { n: m.n, d: m.d, body: body, at: Date.now() };
      if (!old) announce();
      if (!old || old.body !== body) fire();
    }
    return openTopic(PREFIX + 'room/' + name, receive, announce).then(function (c) {
      ch = c;
      var timer = setInterval(function () {
        announce();
        var now = Date.now(), dropped = false;
        Object.keys(others).forEach(function (id) { if (now - others[id].at > GONE_MS) { delete others[id]; dropped = true; } });
        if (dropped) fire();
      }, BEAT_MS);
      function bye() { if (!closed) ch.send({ p: me, bye: 1 }); }
      window.addEventListener('pagehide', bye);
      return {
        presence: function (d) { mine = copy(d); announce(); return Promise.resolve(); },
        peers: function () {
          var list = mine ? [{ peer: me, sameTab: true, presence: mine }] : [];
          return list.concat(Object.keys(others).map(function (id) { return { peer: id, sameTab: false, presence: others[id].d }; }));
        },
        onPeers: function (f) {
          listeners.push(f);
          setTimeout(function () { if (!closed) f(); }, 0);
          return function () { listeners = listeners.filter(function (x) { return x !== f; }); };
        },
        leave: function () {
          bye(); closed = true; clearInterval(timer); window.removeEventListener('pagehide', bye); ch.close();
          return Promise.resolve();
        }
      };
    });
  }

  // ---------- db: 방을 만든 사람의 기기가 원본을 갖고, 나머지는 요청을 보낸다 ----------
  var docs = {};
  function openDoc(path) {
    if (docs[path]) return docs[path];
    var key = 'cgb:' + path, topic = PREFIX + 'doc/' + path;
    var state = null, rev = 0, owner = false, ch = null, subs = [], waits = {}, seen = {}, lastHost = 0, warned = false;
    try { var saved = JSON.parse(localStorage.getItem(key)); if (saved && saved.state) { state = saved.state; rev = saved.rev; owner = true; } } catch (e) { /* 저장된 방 없음 */ }

    function fire() { subs.slice().forEach(function (s) { s.ok(snap()); }); }
    function snap() { var v = state; return { exists: !!v, data: function () { return copy(v); } }; }
    function save() { try { localStorage.setItem(key, JSON.stringify({ state: state, rev: rev })); } catch (e) { /* 저장이 막힌 브라우저 */ } }
    function broadcast(ack) { if (ch && owner && state) ch.send({ t: 'state', rev: rev, d: state, ack: ack }); }
    function commit(next) { state = next; rev++; save(); broadcast(); fire(); }
    function receive(m) {
      if (owner) {
        if (m.t === 'get') broadcast();
        if (m.t === 'patch' && isObj(m.d) && state && typeof m.id === 'string') {
          if (!seen[m.id]) { seen[m.id] = true; commit(merge(state, m.d)); }
          broadcast(m.id);
        }
        return;
      }
      if (m.t !== 'state' || !isObj(m.d)) return;
      lastHost = Date.now(); warned = false;
      if (!state || m.rev > rev) { state = m.d; rev = m.rev; fire(); }
      if (m.ack && waits[m.ack]) waits[m.ack]();
      if (waits.get) waits.get();
    }
    var ready = openTopic(topic, receive, function () { if (ch) { if (owner) broadcast(); else ch.send({ t: 'get' }); } }).then(function (c) {
      ch = c;
      setInterval(function () {
        if (!subs.length) return;
        if (owner) { broadcast(); return; }
        if (lastHost && !warned && Date.now() - lastHost > GONE_MS) {
          warned = true;
          subs.forEach(function (s) { if (s.err) s.err({ code: '방장 기기가 응답하지 않아요' }); });
        }
      }, BEAT_MS);
    });
    ready.catch(function () { delete docs[path]; });

    // 답이 올 때까지 같은 요청을 다시 보낸다
    function ask(msg, waitKey) {
      return ready.then(function () {
        return new Promise(function (ok, no) {
          var again = setInterval(function () { ch.send(msg); }, RESEND_MS);
          var stop = setTimeout(function () { done(); no(new Error('no reply')); }, REPLY_MS);
          function done() { clearInterval(again); clearTimeout(stop); delete waits[waitKey]; }
          waits[waitKey] = function () { done(); ok(); };
          ch.send(msg);
        });
      });
    }
    docs[path] = {
      get: function () {
        if (owner) return ready.then(snap);
        return ask({ t: 'get' }, 'get').then(snap, function (e) {
          if (e.message === 'no reply') return { exists: false, data: function () { return null; } };
          throw e;
        });
      },
      set: function (d) { return ready.then(function () { owner = true; commit(copy(d)); }); },
      update: function (patch) {
        if (owner) return ready.then(function () { commit(merge(state, copy(patch))); });
        var id = rid();
        return ask({ t: 'patch', id: id, d: patch }, id);
      },
      onSnapshot: function (ok, err) {
        var s = { ok: ok, err: err };
        subs.push(s);
        if (state) setTimeout(function () { if (subs.indexOf(s) >= 0) ok(snap()); }, 0);
        return function () { subs = subs.filter(function (x) { return x !== s; }); };
      }
    };
    return docs[path];
  }

  function userId() {
    var id = null;
    try { id = localStorage.getItem('cgb:uid'); } catch (e) { /* 저장이 막힌 브라우저 */ }
    if (!id) { id = rid(); try { localStorage.setItem('cgb:uid', id); } catch (e) { /* 이번 접속만 유지 */ } }
    return id;
  }

  if (window.claude && window.claude.use) return;
  window.claude = {
    use: function (what) {
      if (what === 'room') return Promise.resolve({ join: joinRoom });
      if (what === 'user') return Promise.resolve({ id: function () { return Promise.resolve(userId()); } });
      if (what === 'db') {
        return Promise.resolve({ collection: function (c) { return { doc: function (d) { return openDoc(c + '/' + d); } }; } });
      }
      return Promise.reject(new Error('unsupported: ' + what));
    }
  };
})();

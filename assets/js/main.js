/* ============================================================
   作品集网站交互脚本（无依赖，支持 file:// 直接打开）
   ============================================================ */
(function () {
  'use strict';
  var doc = document;
  doc.documentElement.classList.add('js');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var $ = function (sel, ctx) { return (ctx || doc).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); };

  /* ---------- 移动端导航 ---------- */
  var nav = $('#nav');
  var navToggle = $('.nav-toggle');
  function closeNav() {
    if (nav) nav.classList.remove('is-open');
    if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
  }
  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) closeNav(); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(); });
  }

  /* ---------- 回到顶部 + 导航高亮（按滚动位置判断当前分类） ---------- */
  var totop = $('#totop');
  var navLinks = $$('.nav a[data-nav]');
  var spied = $$('section.cat');
  var ixSection = $('#index');
  if (ixSection) { ixSection.setAttribute('data-navspy', 'index'); spied.push(ixSection); }
  var setActive = function (id) {
    navLinks.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-nav') === id); });
  };
  function updateSpy() {
    var line = 70 + 60; // 顶栏高度 + 锚点留白
    var current = '';
    spied.forEach(function (s) {
      // 跳过实际没有显示的区域（被筛选隐藏，或作品页面模式下被隐藏）
      if (!s.getClientRects().length) return;
      if (s.getBoundingClientRect().top <= line) current = s.getAttribute('data-navspy') || s.getAttribute('data-cat');
    });
    setActive(current);
  }
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      if (totop) totop.classList.toggle('is-show', window.scrollY > 700);
      updateSpy();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
  if (totop) totop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); });

  /* ---------- 作品页面：点开后整页只显示这一个作品，收起后回到列表 ---------- */
  var works = $$('.work');
  function scrollWork(w, smooth) {
    w.scrollIntoView({ behavior: smooth && !reduceMotion ? 'smooth' : 'auto', block: 'start' });
  }
  function setHash(hash) {
    try { history.replaceState(null, '', hash); } catch (e) { /* 个别环境不允许改写地址栏时忽略 */ }
  }
  function flash(w) {
    $$('.work.is-target').forEach(function (o) { if (o !== w) o.classList.remove('is-target'); });
    void w.offsetWidth; // 重新触发动画
    w.classList.add('is-target');
    setTimeout(function () { w.classList.remove('is-target'); }, 2000);
    w.focus({ preventScroll: true });
  }
  function pauseVideos(w) {
    $$('.player video', w).forEach(function (v) { try { v.pause(); } catch (e) { /* 忽略 */ } });
  }
  function setExpanded(w, open) {
    w.classList.toggle('is-open', open);
    var btn = $('.wc-media', w);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var detail = $('.work-detail', w);
    if (detail) detail.hidden = !open;
    if (!open) pauseVideos(w); // 收起时停止播放，避免声音还在
  }
  function currentOpen() {
    for (var i = 0; i < works.length; i++) if (works[i].classList.contains('is-open')) return works[i];
    return null;
  }
  function syncView() {
    doc.body.classList.toggle('is-detail', !!currentOpen() || resumeOpen);
    updateView();
  }
  // 同一时间只打开一个作品
  function openWork(w, viaLink) {
    if (!w) return;
    works.forEach(function (o) { if (o !== w && o.classList.contains('is-open')) setExpanded(o, false); });
    var wasOpen = w.classList.contains('is-open');
    setExpanded(w, true);
    syncView();
    $$('.player video', w).forEach(warmVideo); // 打开视频作品时开始加载
    if (!wasOpen) {
      setHash('#' + w.id);
      scrollWork(w, true);
    }
    if (viaLink) flash(w);
  }
  function closeWork(w, silent) {
    if (!w || !w.classList.contains('is-open')) return;
    setExpanded(w, false);
    syncView();
    if (!silent) {
      setHash(location.href.split('#')[0]);
      scrollWork(w, true);
    }
  }
  doc.addEventListener('click', function (e) {
    if (editing) { // 编辑状态下不跳转链接
      var link0 = e.target.closest('a');
      if (link0) e.preventDefault();
    }
    var openBtn = e.target.closest('.wc-media, .wc-more');
    if (openBtn) { openWork(openBtn.closest('.work')); return; }
    var col = e.target.closest('.collapse');
    if (col) { closeWork(col.closest('.work')); return; }
    if (e.target.closest('#resumeEntry')) { e.preventDefault(); openResume(); return; } // 编辑状态下也能打开简历改文字
    if (e.target.closest('[data-resume-close]')) { closeResume(); return; }
    if (e.target.closest('[data-resume-print]')) { window.print(); return; }
    // 作品页面里点了其他锚点链接（导航分类、索引、顶部等）：先收起作品，再定位到目标
    var a = e.target.closest('a[href^="#"]');
    if (a && !e.defaultPrevented) {
      var cur = currentOpen();
      if (cur) {
        var href = a.getAttribute('href') || '';
        var targetId = '';
        try { targetId = decodeURIComponent(href.slice(1)); } catch (err) { targetId = href.slice(1); }
        var target = targetId ? doc.getElementById(targetId) : null;
        if (!(target && target.classList.contains('work'))) closeWork(cur, true);
      }
      if (resumeOpen && !editing) closeResume(true); // 简历页面里点了其他锚点链接：先收起简历，再定位到目标
    }
  });

  // 清空搜索词与标签筛选（用于链接定位到被筛选隐藏的作品时）
  function resetFilters() {
    var q0 = $('#q');
    if (q0) q0.value = '';
    state.query = '';
    state.filter = '';
    chips.forEach(function (c) { c.classList.toggle('is-on', !c.getAttribute('data-filter')); });
  }
  // 通过链接（如 index.html#lvju）定位到某个作品时，自动进入该作品的页面
  function onHash() {
    var id = '';
    try { id = decodeURIComponent((location.hash || '').replace(/^#/, '')); } catch (e) { id = ''; }
    if (id === 'resume') { openResume(); return; } // 链接指向简历：进入简历页面
    if (resumeOpen) closeResume(true);
    var el = id ? doc.getElementById(id) : null;
    if (el && el.classList.contains('work')) {
      if (el.hidden) resetFilters(); // 被筛选隐藏时先清空筛选
      openWork(el, true);
      return;
    }
    // 链接指向的不是作品（分类、索引、页面顶部等）：退出作品页面
    var cur = currentOpen();
    if (cur) closeWork(cur, true);
  }
  window.addEventListener('hashchange', onHash);

  /* ---------- 简历页面：点击"查看简历"后整页只显示简历，收起后回到列表 ---------- */
  var resumeEl = $('#resume');
  var resumeEntry = $('#resumeEntry');
  var resumeOpen = false;
  function scrollTopNow() { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }
  function openResume() {
    if (!resumeEl) return;
    works.forEach(function (o) { if (o.classList.contains('is-open')) setExpanded(o, false); });
    if (!resumeOpen) {
      resumeOpen = true;
      resumeEl.hidden = false;
      doc.body.classList.add('is-resume');
      setHash('#resume');
    }
    syncView();
    if (resumeEntry) resumeEntry.setAttribute('aria-expanded', 'true');
    scrollTopNow();
    var closeBtn = $('[data-resume-close]', resumeEl);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeResume(silent) {
    if (!resumeEl || !resumeOpen) return;
    resumeOpen = false;
    resumeEl.hidden = true;
    doc.body.classList.remove('is-resume');
    if (resumeEntry) resumeEntry.setAttribute('aria-expanded', 'false');
    syncView();
    if (!silent) {
      setHash(location.href.split('#')[0]);
      scrollTopNow();
      if (resumeEntry) resumeEntry.focus({ preventScroll: true });
    }
  }
  doc.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !resumeOpen || lightboxOpen || $('#ed-modal')) return;
    var a = doc.activeElement;
    if (a && (/input|textarea|select/i.test(a.tagName) || a.isContentEditable)) return; // 正在输入时不打断
    closeResume();
  });

  /* ---------- 复制作品链接 ---------- */
  function copyText(text, done) {
    var fallback = function () {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
      doc.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      doc.body.removeChild(ta);
      done(ok);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }
  $$('.copy-link').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = location.href.split('#')[0] + '#' + btn.getAttribute('data-id');
      copyText(url, function (ok) {
        var old = btn.textContent;
        btn.textContent = ok ? '已复制链接 ✓' : '复制失败，请手动复制';
        btn.classList.toggle('is-done', ok);
        setTimeout(function () { btn.textContent = old; btn.classList.remove('is-done'); }, 1800);
      });
    });
  });

  /* ---------- 搜索与筛选 ---------- */
  var q = $('#q');
  var indexFold = $('.index-fold');
  if (indexFold) {
    var openIndex = function () { indexFold.open = true; };
    $$('.nav a').forEach(function (a) { if (a.hash === '#index') a.addEventListener('click', openIndex); });
    window.addEventListener('hashchange', function () { if (location.hash === '#index') openIndex(); });
    if (location.hash === '#index') openIndex();
  }
  var chips = $$('.chip');
  var ixRows = $$('.ix-list li');
  var state = { query: '', filter: '' };
  var escRe = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  function mark(text, re) {
    return re ? text.replace(re, function (m) { return '<mark>' + m + '</mark>'; }) : text;
  }

  // 筛选 + 作品页面模式的整体显示规则
  function updateView() {
    var open = currentOpen();
    var query = state.query.trim().toLowerCase();
    var filter = state.filter;
    var re = query ? new RegExp(escRe(query), 'gi') : null;
    var count = 0;

    works.forEach(function (w) {
      var text = (w.getAttribute('data-search') || '').toLowerCase();
      var tags = (w.getAttribute('data-tags') || '').split(/\s+/);
      var okQuery = !query || text.indexOf(query) !== -1;
      var okFilter = !filter || tags.indexOf(filter) !== -1 || w.getAttribute('data-cat') === filter;
      w.hidden = !(okQuery && okFilter);
      if (!w.hidden) count++;
    });
    // 分类显示规则：筛选后没有可见作品的分类隐藏；作品页面模式下只保留当前作品所在的分类
    $$('.cat').forEach(function (sec) {
      var any = $$('.work', sec).some(function (w) { return !w.hidden; });
      sec.hidden = !any || (!!open && !sec.contains(open));
    });

    ixRows.forEach(function (li) {
      var a = $('a', li);
      var text = (a.getAttribute('data-search') || '').toLowerCase();
      var tags = (a.getAttribute('data-tags') || '').split(/\s+/);
      var okQuery = !query || text.indexOf(query) !== -1;
      var okFilter = !filter || tags.indexOf(filter) !== -1 || a.getAttribute('data-cat') === filter;
      li.hidden = !(okQuery && okFilter);
      var strong = $('strong', a);
      if (strong) strong.innerHTML = mark(strong.textContent, re);
    });
    $$('.ix-cat').forEach(function (blk) {
      var any = $$('li', blk).some(function (li) { return !li.hidden; });
      blk.hidden = !any;
    });

    var res = $('#ix-result');
    if (res) {
      var names = { '': '全部', '商单': '商单', '系列': '系列', '地域文化': '地域文化', 'aigc': 'AIGC 影像' };
      var cond = [];
      if (query) cond.push('关键词"' + state.query.trim() + '"');
      if (filter) cond.push('标签"' + (names[filter] || filter) + '"');
      res.textContent = count ? (cond.length ? '按' + cond.join(' + ') + '筛选，' : '') + '共 ' + count + ' 个作品' : '没有找到匹配的作品，请换个关键词或标签。';
    }
    return count;
  }

  if (q) {
    q.addEventListener('input', function () { state.query = q.value; updateView(); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { q.value = ''; state.query = ''; updateView(); }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/input|textarea|select/i.test(doc.activeElement.tagName) && !lightboxOpen) {
        e.preventDefault();
        if (indexFold) indexFold.open = true;
        $('#index').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        setTimeout(function () { q.focus(); }, reduceMotion ? 0 : 350);
      }
    });
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      chips.forEach(function (c) { c.classList.remove('is-on'); });
      chip.classList.add('is-on');
      state.filter = chip.getAttribute('data-filter') || '';
      updateView();
    });
  });

  /* ---------- 灯箱 ---------- */
  var lb = $('#lightbox');
  var lbImg = $('.lb-stage img', lb);
  var lbCap = $('.lb-cap', lb);
  var lbCount = $('.lb-count', lb);
  var lightboxOpen = false;
  var group = [];
  var lbIndex = -1;

  function renderLb() {
    var fig = group[lbIndex];
    if (!fig) return;
    var full = fig.getAttribute('data-full');
    var cap = fig.getAttribute('data-cap') || '';
    var fileEl = $('.file', fig);
    var file = fileEl ? fileEl.textContent.replace(/^源文件\s*/, '') : '';
    lbImg.className = fig.getAttribute('data-alpha') === '1' ? '' : 'no-alpha';
    var h = +fig.getAttribute('data-h') || 0, w = +fig.getAttribute('data-w') || 0;
    if (h / w > 1.6) lbImg.classList.add('is-tall');
    lbImg.src = full;
    lbImg.alt = cap;
    lbCap.innerHTML = '';
    var span = doc.createElement('span');
    span.textContent = cap;
    lbCap.appendChild(span);
    if (file) {
      var f = doc.createElement('span');
      f.className = 'file';
      f.textContent = file;
      lbCap.appendChild(f);
    }
    lbCount.textContent = group.length > 1 ? (lbIndex + 1) + ' / ' + group.length : (w ? w + ' × ' + h + ' px' : '');
    $('.lb-stage', lb).scrollTop = 0;
    $$('.lb-btn[data-lb="prev"], .lb-btn[data-lb="next"]', lb).forEach(function (b) { b.style.visibility = group.length > 1 ? 'visible' : 'hidden'; });
  }

  function openLb(fig) {
    var groupId = fig.getAttribute('data-group');
    group = groupId ? $$('.fig[data-group="' + groupId + '"]').filter(function (f) { return !f.closest('[hidden]'); }) : [fig];
    lbIndex = Math.max(0, group.indexOf(fig));
    lightboxOpen = true;
    lb.hidden = false;
    doc.body.style.overflow = 'hidden';
    renderLb();
    $('.lb-btn[data-lb="close"]', lb).focus();
  }
  function closeLb() {
    lightboxOpen = false;
    lb.hidden = true;
    lbImg.src = '';
    doc.body.style.overflow = '';
  }
  function stepLb(dir) {
    if (group.length < 2) return;
    lbIndex = (lbIndex + dir + group.length) % group.length;
    renderLb();
  }

  if (lb) {
    doc.addEventListener('click', function (e) {
      if (editing) return; // 编辑文字时不打开大图
      var btn = e.target.closest('.fig-btn');
      if (btn) { openLb(btn.closest('.fig')); return; }
      var openBtn = e.target.closest('.lb-open');
      if (openBtn) { openLb(openBtn.closest('.fig')); return; }
      var act = e.target.closest('.lb-btn');
      if (act) {
        var k = act.getAttribute('data-lb');
        if (k === 'close') closeLb();
        else if (k === 'prev') stepLb(-1);
        else if (k === 'next') stepLb(1);
        return;
      }
      if (!lb.hidden && (e.target === lb || e.target === $('.lb-stage', lb))) closeLb();
    });
    lbImg && lbImg.addEventListener('click', function () {
      if (lbImg.classList.contains('is-tall')) return; // 长图在灯箱内上下滚动查看
      lbImg.classList.toggle('is-zoom');
    });
    doc.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowLeft') stepLb(-1);
      else if (e.key === 'ArrowRight') stepLb(1);
    });
  }

  /* ---------- 视频加载与拖动 ----------
     浏览器播放网络视频时，需要服务器支持"按字节分段取数据"，否则读完十几 MB 就无法继续，也拖不动。
     这里会自动检测：支持就走浏览器原生方式；不支持（或拿不到文件大小）就先把整部视频读进来再播放，
     之后拖动进度条、点分镜都不再依赖服务器。直接双击打开的本地文件不受影响。 */
  var probePromise = null;  // 分段取数据检测结果（整个页面只检测一次）
  var blobOrder = [];       // 已整段读入的视频，最多保留 2 个
  var MAX_BLOB = 2;
  var seekSeq = 0;

  function videoSrc(video) {
    if (!video.hasAttribute('data-src')) {
      var s = $('source', video);
      var raw = s ? s.getAttribute('src') : (video.currentSrc || video.getAttribute('src') || '');
      try { raw = new URL(raw, location.href).href; } catch (e) { /* 保持原样 */ }
      video.setAttribute('data-src', raw);
    }
    return video.getAttribute('data-src');
  }
  function isWeb(video) { return /^https?:/i.test(videoSrc(video)); }
  function showNote(video, text) {
    var box = video.parentNode;
    var note = $('.player-note', box);
    if (note) { note.textContent = text; note.hidden = false; }
    box.classList.add('is-loading');
  }
  function hideNote(video) {
    var box = video.parentNode;
    var note = $('.player-note', box);
    if (note) note.hidden = true;
    box.classList.remove('is-loading');
  }
  function bufferedPercent(video) {
    try {
      if (!isFinite(video.duration) || !video.duration) return null;
      var b = video.buffered;
      if (!b || !b.length) return null;
      return Math.min(100, Math.round(b.end(b.length - 1) / video.duration * 100));
    } catch (e) { return null; }
  }
  function seekableFull(video) {
    try {
      var s = video.seekable;
      return !!(s && s.length && isFinite(video.duration) && video.duration > 0 && s.end(s.length - 1) >= video.duration - 0.5);
    } catch (e) { return false; }
  }
  // 检测服务器是否支持分段取数据：请求第 0 个字节，正常应返回 206 和文件总大小
  function probeRange() {
    if (probePromise) return probePromise;
    var testSrc = null;
    $$('.player video').some(function (v) { if (isWeb(v)) { testSrc = videoSrc(v); return true; } return false; });
    if (!testSrc || typeof fetch !== 'function') { probePromise = Promise.resolve(true); return probePromise; }
    probePromise = fetch(testSrc, { headers: { Range: 'bytes=0-0' } }).then(function (res) {
      var ok = res.status === 206 && /\/\d+/.test(res.headers.get('content-range') || '');
      try { if (res.body && res.body.cancel) res.body.cancel(); } catch (e) { /* 忽略 */ }
      return ok;
    }).catch(function () { return true; }); // 检测不了时按正常方式处理
    return probePromise;
  }
  // 把整部视频读进来，之后播放与拖动都不再依赖服务器
  function loadBlob(video) {
    if (video._blobJob) return video._blobJob;
    video._blobLoading = true;
    showNote(video, '正在读取视频…');
    var job = new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      var cur = 0, wasPlaying = false, settled = false;
      xhr.open('GET', videoSrc(video), true);
      xhr.responseType = 'blob';
      xhr.onprogress = function (e) {
        if (!video._blobLoading) return;
        showNote(video, e.lengthComputable && e.total
          ? '正在读取视频… ' + Math.min(100, Math.round(e.loaded / e.total * 100)) + '%'
          : '正在读取视频… ' + Math.round(e.loaded / 1048576) + ' MB');
      };
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) { reject(new Error('HTTP ' + xhr.status)); return; }
        cur = video.currentTime || 0;
        wasPlaying = !video.paused;
        var url = URL.createObjectURL(xhr.response);
        video.setAttribute('data-blob', url);
        var s = $('source', video);
        if (s) s.setAttribute('src', url); else video.setAttribute('src', url);
        blobOrder.push(video);
        while (blobOrder.length > MAX_BLOB) { // 释放最早读入的视频
          var old = blobOrder.shift();
          var ou = old.getAttribute('data-blob');
          if (ou) {
            URL.revokeObjectURL(ou);
            old.removeAttribute('data-blob');
            var os = $('source', old);
            if (os) os.setAttribute('src', videoSrc(old)); else old.setAttribute('src', videoSrc(old));
            old.load();
          }
        }
        video.addEventListener('loadedmetadata', function onMeta() {
          video.removeEventListener('loadedmetadata', onMeta);
          if (settled) return;
          settled = true;
          video._blobLoading = false;
          try { if (cur > 0 && cur < video.duration) video.currentTime = cur; } catch (e) { /* 忽略 */ }
          resolve();
          if (wasPlaying) { var p = video.play(); if (p && p.catch) p.catch(function () { /* 需要手动点击播放 */ }); }
        });
        video.load();
        setTimeout(function () { if (!settled) { settled = true; reject(new Error('读取后的视频无法识别')); } }, 60000);
      };
      xhr.onerror = function () { reject(new Error('网络错误')); };
      xhr.send();
    });
    video._blobJob = job;
    job.catch(function () { video._blobJob = null; video._blobLoading = false; if (!video._seeking) hideNote(video); });
    return job;
  }
  // 确保视频可以拖到任意位置；失败时退回浏览器原生方式
  function ensureSeekable(video) {
    if (video.getAttribute('data-blob')) return Promise.resolve();
    if (!isWeb(video)) return Promise.resolve();
    return probeRange().then(function (ok) {
      if (ok) return;
      return loadBlob(video).catch(function () { /* 退回原生方式 */ });
    });
  }
  // 打开视频作品时调用：开始加载，并确保之后可以任意拖动
  function warmVideo(video) {
    if (video._warmed) return;
    video._warmed = true;
    if (!isWeb(video)) { video.preload = 'metadata'; video.load(); return; } // 本地文件
    ensureSeekable(video).then(function () {
      if (!video._seeking) hideNote(video);
      if (video.getAttribute('data-blob')) return; // 已整段读入，不需要再请求
      video.preload = 'metadata';
      if (video.readyState < 1) video.load(); // 服务器支持分段读取时再开始加载
      // 拿到视频信息后，如果发现不能拖到任意位置（服务器没给出文件大小等），改为整段读入
      var check = function () {
        if (video.readyState >= 1 && !seekableFull(video) && !video.getAttribute('data-blob')) {
          loadBlob(video).then(function () { if (!video._seeking) hideNote(video); }).catch(function () { if (!video._seeking) hideNote(video); });
        }
      };
      if (video.readyState >= 1) check(); else video.addEventListener('loadedmetadata', check, { once: true });
    });
  }
  function waitEvent(el, name, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var fin = function () { if (done) return; done = true; clearTimeout(tm); el.removeEventListener(name, fin); resolve(); };
      var tm = setTimeout(fin, ms);
      el.addEventListener(name, fin);
    });
  }
  // 分镜跳转：点击某一帧 → 视频跳到对应时间，跳转完成后再播放
  function seekVideo(video, t) {
    var work = video.closest('.work');
    var mySeq = ++seekSeq;
    var timer = null, done = false;
    video._seeking = true;
    var finish = function () {
      if (done || mySeq !== seekSeq) return;
      done = true;
      video._seeking = false;
      if (timer) clearInterval(timer);
      hideNote(video);
      if (work && work.classList.contains('is-open')) { // 作品已收起时不再播放
        var p = video.play();
        if (p && p.catch) p.catch(function () { /* 需要手动点击播放 */ });
      }
    };
    var update = function () {
      if (video._blobLoading) return; // 读取整段视频时由 onprogress 更新文字
      var pct = bufferedPercent(video);
      showNote(video, pct === null ? '跳转中…' : '跳转中… 已读取 ' + pct + '%');
    };
    showNote(video, '跳转中…');
    timer = setInterval(update, 300);
    video.pause(); // 跳转完成前先暂停，避免在原来的位置继续播放
    ensureSeekable(video).then(function () {
      var doSeek = function () {
        if (Math.abs(video.currentTime - t) < 0.05) { finish(); return; }
        waitEvent(video, 'seeked', 60000).then(finish);
        try { video.currentTime = t; } catch (err) { finish(); }
      };
      if (video.readyState >= 1) doSeek();
      else { video.addEventListener('loadedmetadata', doSeek, { once: true }); video.load(); }
    });
  }
  $$('.sb-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (editing) return; // 编辑文字时不跳转视频
      var video = doc.getElementById(btn.getAttribute('data-video'));
      if (!video) return;
      seekVideo(video, parseFloat(btn.getAttribute('data-t')) || 0);
      var rect = video.getBoundingClientRect();
      if (rect.top < 70 || rect.bottom > window.innerHeight) {
        video.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      }
    });
  });

  /* ---------- 文本编辑（右上角入口 + 密码） ---------- */
  var EDIT_PW = 'jie20030809';
  var EDIT_KEY = 'pf-text-edits-v1';
  var EDIT_SEL = '[data-tkey], h1, h2, h3, h4, p, dt, dd, li, .tag, .cap, .wc-meta, .work-no, .wk-type, .cat-name, .ix-name, .ix-type, .ix-count, .cc-name, .cc-en, .cc-count, .sb-label, .sb-hint, .detail-label, .brand-title, .brand-en, .cat-en, .nav a';
  var editEls = [];
  var editBase = [];
  var editing = false;
  var editDirty = false;
  var toastTimer = null;

  function textHash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  // 可编辑的元素：纯文本（没有子元素），排除按钮、输入框、代码、大图等
  function collectEditables() {
    var out = [];
    $$(EDIT_SEL).forEach(function (el) {
      if (!el.textContent.trim()) return;
      if (el.children.length) return;
      if (el.closest('#lightbox, #ed-bar, #ed-modal, #ed-toast, button, summary, input, textarea, select, code, video')) return;
      if (el.id === 'ix-result' || el.classList.contains('cc-num') || el.classList.contains('cc-more')) return;
      out.push(el);
    });
    return out;
  }
  function readSaved() {
    try { return JSON.parse(localStorage.getItem(EDIT_KEY) || 'null'); } catch (e) { return null; }
  }
  function applySavedEdits() {
    var data = readSaved();
    if (!data) return;
    var byKey = {};
    editEls.forEach(function (el, i) { var k = el.getAttribute('data-tkey'); if (k && !(k in byKey)) byKey[k] = i; });
    if (data.keys) {
      Object.keys(data.keys).forEach(function (k) {
        if (!(k in byKey)) return;
        var e = data.keys[k];
        if (textHash(editBase[byKey[k]]) !== e.h) return; // 页面内容已更新，跳过旧修改
        $$('[data-tkey="' + k + '"]').forEach(function (el) { el.textContent = e.t; });
      });
    }
    if (data.items) {
      Object.keys(data.items).forEach(function (i) {
        var el = editEls[+i];
        if (!el || el.hasAttribute('data-tkey')) return;
        var e = data.items[i];
        if (textHash(editBase[+i]) !== e.h) return;
        el.textContent = e.t;
      });
    }
  }
  function toast(msg, ms) {
    var t = $('#ed-toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3000);
  }
  function ensureEdUI() {
    if ($('#ed-bar')) return;
    var bar = doc.createElement('div');
    bar.id = 'ed-bar';
    bar.className = 'ed-bar';
    bar.innerHTML = '<span class="ed-badge">编辑模式</span><span class="ed-hint">点击文字直接修改；卡片和作品页里的同一段文字会一起更新</span>' +
      '<div class="ed-actions"><button type="button" class="ed-btn primary" data-ed="save">保存</button><button type="button" class="ed-btn" data-ed="export">另存页面</button><button type="button" class="ed-btn" data-ed="reset">恢复默认</button><button type="button" class="ed-btn" data-ed="exit">退出编辑</button></div>';
    doc.body.appendChild(bar);
    var tt = doc.createElement('div');
    tt.id = 'ed-toast';
    tt.className = 'ed-toast';
    tt.hidden = true;
    doc.body.appendChild(tt);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ed]');
      if (!b) return;
      var k = b.getAttribute('data-ed');
      if (k === 'save') saveEdits();
      else if (k === 'export') exportPage();
      else if (k === 'reset') resetEdits();
      else if (k === 'exit') exitEdit();
    });
  }
  function bindEditable(el) {
    if (el._edBound) return;
    el._edBound = true;
    el.addEventListener('input', function () {
      editDirty = true;
      var k = el.getAttribute('data-tkey');
      if (k) $$('[data-tkey="' + k + '"]').forEach(function (o) { if (o !== el) o.textContent = el.textContent; });
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.blur(); } // 单行文本，避免插入换行
    });
    el.addEventListener('paste', function (e) {
      if (el.getAttribute('contenteditable') === 'plaintext-only') return;
      e.preventDefault();
      var text = (e.clipboardData || window.clipboardData).getData('text');
      doc.execCommand('insertText', false, text);
    });
  }
  function enterEdit() {
    if (editing) return;
    editing = true;
    editDirty = false;
    ensureEdUI();
    doc.body.classList.add('is-editing');
    editEls.forEach(function (el) {
      el.setAttribute('contenteditable', 'plaintext-only');
      if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'false');
      bindEditable(el);
    });
    toast('编辑模式：点击任意文字即可修改，共 ' + editEls.length + ' 处可编辑', 3600);
  }
  function exitEdit() {
    if (!editing) return;
    if (editDirty && !window.confirm('有修改还没保存，退出会还原到上次保存的内容。确定退出吗？')) return;
    editing = false;
    location.reload();
  }
  function saveEdits() {
    var keys = {}, items = {}, n = 0;
    editEls.forEach(function (el, i) {
      var t = el.textContent;
      if (t === editBase[i]) return;
      var k = el.getAttribute('data-tkey');
      if (k) {
        if (!keys[k]) { keys[k] = { t: t, h: textHash(editBase[i]) }; n++; }
      } else {
        items[i] = { t: t, h: textHash(editBase[i]) };
        n++;
      }
    });
    try {
      localStorage.setItem(EDIT_KEY, JSON.stringify({ keys: keys, items: items, at: Date.now() }));
    } catch (e) {
      toast('保存失败：浏览器不允许本地存储', 4000);
      return;
    }
    editDirty = false;
    toast(n ? '已保存 ' + n + ' 处修改（本浏览器生效）。要让改动写进页面文件永久生效，请点"另存页面"。' : '没有新的修改。', 4600);
  }
  function resetEdits() {
    if (!window.confirm('恢复为原始文本？所有手动修改都会被清除。')) return;
    try { localStorage.removeItem(EDIT_KEY); } catch (e) { /* 忽略 */ }
    location.reload();
  }
  // 生成干净的页面（去掉编辑态、搜索筛选、打开的作品等）
  function buildCleanHtml() {
    var root = doc.documentElement.cloneNode(true);
    root.classList.remove('js');
    root.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
    ['ed-bar', 'ed-modal', 'ed-toast'].forEach(function (id) { var n = root.querySelector('#' + id); if (n) n.remove(); });
    var body = root.querySelector('body');
    var rs = root.querySelector('#resume');
    if (rs) rs.setAttribute('hidden', ''); // 导出的页面恢复为列表状态
    var rsEntry = root.querySelector('#resumeEntry');
    if (rsEntry) rsEntry.setAttribute('aria-expanded', 'false');
    if (body) { body.classList.remove('is-editing', 'is-detail', 'is-resume'); body.removeAttribute('style'); }
    root.querySelectorAll('.work.is-open').forEach(function (w) { w.classList.remove('is-open'); });
    root.querySelectorAll('.work.is-target').forEach(function (w) { w.classList.remove('is-target'); });
    root.querySelectorAll('.work-detail').forEach(function (d) { d.setAttribute('hidden', ''); });
    root.querySelectorAll('.work[hidden], .cat[hidden], .ix-cat[hidden], li[hidden]').forEach(function (el) { el.removeAttribute('hidden'); });
    root.querySelectorAll('mark').forEach(function (m) { m.replaceWith(doc.createTextNode(m.textContent)); });
    root.querySelectorAll('video').forEach(function (v) {
      var orig = v.getAttribute('data-src');
      var s = v.querySelector('source');
      if (s && orig) s.setAttribute('src', orig);
      v.removeAttribute('src');
      v.removeAttribute('data-src');
      v.removeAttribute('data-blob');
      v.setAttribute('preload', 'none');
    });
    root.querySelectorAll('[data-src], [data-blob]').forEach(function (el) { el.removeAttribute('data-src'); el.removeAttribute('data-blob'); });
    var res = root.querySelector('#ix-result');
    if (res) res.textContent = '';
    root.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('is-on', !c.getAttribute('data-filter')); });
    root.querySelectorAll('.player-note').forEach(function (n) { n.textContent = '跳转中…'; n.setAttribute('hidden', ''); });
    return '<!doctype html>\n' + root.outerHTML;
  }
  function exportPage() {
    var html = buildCleanHtml();
    if (window.showSaveFilePicker) {
      window.showSaveFilePicker({ suggestedName: 'index.html', types: [{ description: '网页文件', accept: { 'text/html': ['.html'] } }] })
        .then(function (handle) {
          return handle.createWritable().then(function (w) {
            return w.write(new Blob([html], { type: 'text/html' })).then(function () { return w.close(); });
          });
        })
        .then(function () { toast('已写入所选文件。让它替换网站里的 index.html 即可永久生效。', 5000); })
        .catch(function () { /* 用户取消 */ });
      return;
    }
    var a = doc.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'index.html';
    doc.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('已下载修改后的 index.html，用它替换网站文件夹里的同名文件即可。', 5200);
  }
  function askPassword() {
    if ($('#ed-modal')) return;
    var modal = doc.createElement('div');
    modal.id = 'ed-modal';
    modal.className = 'ed-modal';
    modal.innerHTML = '<div class="ed-card" role="dialog" aria-modal="true" aria-labelledby="ed-title">' +
      '<h3 class="ed-title" id="ed-title">进入文本编辑</h3>' +
      '<p class="ed-sub">输入密码后可以修改页面上的所有文字</p>' +
      '<input class="ed-pw" id="ed-pw" type="password" autocomplete="off" placeholder="请输入密码">' +
      '<p class="ed-err" id="ed-err" hidden>密码不正确，请重新输入</p>' +
      '<div class="ed-card-actions"><button type="button" class="btn" data-edm="cancel">取消</button><button type="button" class="btn primary" data-edm="ok">进入</button></div>' +
      '</div>';
    doc.body.appendChild(modal);
    var input = $('#ed-pw', modal);
    var err = $('#ed-err', modal);
    setTimeout(function () { input.focus(); }, 40);
    var close = function () { modal.remove(); };
    var submit = function () {
      if (input.value === EDIT_PW) { close(); enterEdit(); }
      else { err.hidden = false; input.select(); }
    };
    modal.addEventListener('click', function (e) {
      var b = e.target.closest('[data-edm]');
      if (b) { if (b.getAttribute('data-edm') === 'ok') submit(); else close(); return; }
      if (e.target === modal) close();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') close();
    });
  }
  // 初始化：收集可编辑元素、应用已保存的修改、绑定入口
  editEls = collectEditables();
  editBase = editEls.map(function (el) { return el.textContent; });
  applySavedEdits();
  window.__pfEditor = { buildCleanHtml: buildCleanHtml, collect: collectEditables, saved: readSaved };
  var editEntry = $('#editEntry');
  if (editEntry) {
    editEntry.addEventListener('click', function () {
      if (editing) exitEdit(); else askPassword();
    });
  }

  /* ---------- 进场动效 ---------- */
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var revealEls = $$('.cat-head, .cat-card, .ix-cat');
    revealEls.forEach(function (el) { el.classList.add('reveal'); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.02 });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  // 脚本末尾执行：页面带 #作品id 打开时立即展开对应作品，减少闪动
  onHash();
})();

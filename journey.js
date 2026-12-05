const Journey = (() => {
  let stops = [], index = 0, timer = null, trip = null, urls = [], regions = null, token = 0;
  /* 回放地图上的行走状态：screen 是站点屏幕坐标，walked 记录已走过的路段。 */
  let screen = [], walked = new Set(), avatarPos = null, activeWalk = null, walkToken = 0, walking = false;
  /* 电影胶片：整段行程所有照片连成一条带，向右流动；悬停/拖动暂停。 */
  let filmUrls = [], filmFrames = [], filmOffset = 0, filmPaused = false, filmDragging = false, filmLastX = 0, filmRAF = null, stopButtons = [];
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  }
  function pause() {
    clearTimeout(timer); clearInterval(timer);
    timer = null;
    $('journey-play').textContent = '播放旅程';
    walkToken++;
    /* 中途暂停：小人直接落到目标站，不留半截动画。 */
    if (walking && activeWalk) {
      const target = activeWalk.target;
      walking = false; activeWalk = null;
      index = target; avatarPos = screen[target]?.slice() || null;
      show();
    }
  }
  function organize(places) { return Memories.segments(places); }
  /* 同城近距离站点用弧线绕行，否则跨省地图上只差一两个像素，看不出行走。 */
  function makeSeg(a, b, curve) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const seg = {a, b, curve: curve && len < 60, len};
    if (seg.curve) {
      const off = Math.max(30, 50 - len);
      const d = len || 1;
      seg.c = [(a[0] + b[0]) / 2 - dy / d * off, (a[1] + b[1]) / 2 + dx / d * off];
      seg.d = `M${a[0]},${a[1]} Q${seg.c[0]},${seg.c[1]} ${b[0]},${b[1]}`;
    } else {
      seg.d = `M${a[0]},${a[1]} L${b[0]},${b[1]}`;
    }
    if (!seg.curve) seg.total = len;
    else {
      seg.total = 0; let prev = a;
      for (let i = 1; i <= 20; i++) { const p = pointAt(seg, i / 20); seg.total += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
    }
    return seg;
  }
  function pointAt(seg, u) {
    if (!seg.curve) return [seg.a[0] + (seg.b[0] - seg.a[0]) * u, seg.a[1] + (seg.b[1] - seg.a[1]) * u];
    const v = 1 - u;
    return [v * v * seg.a[0] + 2 * v * u * seg.c[0] + u * u * seg.b[0],
            v * v * seg.a[1] + 2 * v * u * seg.c[1] + u * u * seg.b[1]];
  }
  /* 胶片：把整段行程所有站点的照片平铺成一条带，复制两份实现无缝循环。
   * 新照片从左侧进入、向右流动；悬停或拖动时暂停，松手继续。 */
  async function buildFilm() {
    const track = $('film-track');
    revoke(filmUrls); filmUrls = []; filmFrames = [];
    track.replaceChildren();
    const photos = [];
    stops.forEach((stop, si) => stop.place.photos.forEach((photo, pi) => photos.push({photo, si, pi})));
    $('film-tip').textContent = photos.length ? `共 ${photos.length} 帧 · 悬停暂停 · 向右拖动` : '这段行程还没有照片';
    if (!photos.length) { filmStop(); return; }
    const myToken = token;
    /* 预读每张照片的原始宽高比：横图画格宽、竖图画格窄，尽量填满不留大片空白。 */
    await Promise.all(photos.map(item => new Promise(res => {
      const u = URL.createObjectURL(item.photo.blob), im = new Image();
      im.onload = () => { item.ar = im.naturalWidth / im.naturalHeight; URL.revokeObjectURL(u); res(); };
      im.onerror = () => { item.ar = 1.6; URL.revokeObjectURL(u); res(); };
      im.src = u;
    })));
    if (myToken !== token || !$('journey-dialog').open) return;
    /* 画格高度 ≈ 胶片高 - 齿孔 - 内边距 - 说明行；宽度按比例算，限制极端值。 */
    const stripH = $('film-strip').clientHeight || 386;
    const imgH = Math.max(120, stripH - 44 - 14 - 20);
    const frameWidth = ar => Math.round(Math.min(560, Math.max(150, imgH * (ar || 1.6))));
    /* 复制三份，保证任何滚动位置都有内容；每份宽度记在 cycleWidth。 */
    const makeFrame = ({photo, si, pi, ar}) => {
      const frame = document.createElement('div');
      frame.className = 'film-frame';
      frame.dataset.stop = si;
      frame.style.width = frameWidth(ar) + 'px';
      const img = document.createElement('img');
      const url = URL.createObjectURL(photo.blob); filmUrls.push(url);
      img.src = url; img.alt = photo.name;
      const cap = document.createElement('div');
      cap.className = 'film-cap';
      const no = document.createElement('span'); no.textContent = '*' + String(pi + 1).padStart(2, '0');
      const nm = document.createElement('span'); nm.textContent = photo.name.replace(/\.[^.]+$/, '');
      cap.append(no, nm); frame.append(img, cap);
      frame.onclick = () => { if (filmDragging) return; pause(); window.openPhotosLightbox(stops[si].place.photos, pi); };
      return frame;
    };
    for (let copy = 0; copy < 3; copy++) photos.forEach(item => {
      const f = makeFrame(item); filmFrames.push(f); track.append(f);
    });
    filmOffset = 0; applyFilm();
    focusFilm(index); /* 首站照片定位到可见区 */
    filmStart();
  }
  function cycleWidth() {
    const frames = $('film-track').querySelectorAll('.film-frame');
    const per = stops.reduce((n, s) => n + s.place.photos.length, 0);
    if (!per || frames.length < per * 2) return 0;
    return frames[per].offsetLeft - frames[0].offsetLeft;
  }
  function applyFilm() {
    const track = $('film-track');
    const cw = cycleWidth();
    /* 三份拷贝保证无缝；偏移归一化到 [-cw, 0)，track 始终向左覆盖可见区，
     * 右侧由后续拷贝补上。流动时 offset 增大（-cw→0）即照片向右走。 */
    if (cw > 0) filmOffset = ((filmOffset % cw) + cw) % cw - cw;
    track.style.transform = `translateX(${filmOffset}px)`;
  }
  function filmStart() {
    filmStop();
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(64, now - last); last = now;
      if (!filmPaused && !filmDragging && $('journey-dialog').open) {
        filmOffset += dt * 0.035; /* 向右流动速度 */
        applyFilm();
      }
      filmRAF = requestAnimationFrame(tick);
    };
    filmRAF = requestAnimationFrame(tick);
  }
  function filmStop() { if (filmRAF) cancelAnimationFrame(filmRAF); filmRAF = null; }
  /* 当前站照片高亮 + 滚动到可见区。
   * 胶片向右流动（translateX 增大），要让某张照片停在可见区左侧，
   * 需把该照片的 offsetLeft 移到 strip 左缘：translateX = -(照片左缘)。 */
  function focusFilm(si, scroll = true) {
    const frames = [...$('film-track').querySelectorAll('.film-frame')];
    frames.forEach(f => f.classList.toggle('is-current', Number(f.dataset.stop) === si));
    if (!scroll) return;
    /* 取第一份拷贝里该站第一张（offsetLeft 最小且 > 0），避免定位到尾部空白。 */
    const per = stops.reduce((n, s) => n + s.place.photos.length, 0);
    const candidates = frames.filter(f => Number(f.dataset.stop) === si && f.offsetLeft > 0);
    const target = candidates.length ? candidates.reduce((a, b) => a.offsetLeft < b.offsetLeft ? a : b) : null;
    if (target && per) {
      const strip = $('film-strip');
      filmOffset = -(target.offsetLeft - 24); /* 停在可见区左缘留 24px 边距 */
      applyFilm();
    }
  }
  function bindFilm() {
    const strip = $('film-strip');
    strip.addEventListener('pointerenter', () => { filmPaused = true; });
    strip.addEventListener('pointerleave', () => { filmPaused = false; filmDragging = false; });
    strip.addEventListener('pointerdown', e => {
      filmDragging = true; filmLastX = e.clientX; strip.setPointerCapture(e.pointerId);
    });
    strip.addEventListener('pointermove', e => {
      if (!filmDragging) return;
      filmOffset += e.clientX - filmLastX; filmLastX = e.clientX; applyFilm();
    });
    const up = () => { filmDragging = false; };
    strip.addEventListener('pointerup', up);
    strip.addEventListener('pointercancel', up);
  }
  function draw() {
    const svg = $('journey-map');
    svg.replaceChildren();
    const features = (regions?.features || []).filter(f => f.properties.name);
    const polygons = features.flatMap(f => Geo.polygons(f));
    const route = stops.map(stop => Geo.project([stop.place.lng, stop.place.lat]));
    const points = [...polygons.flat(2).map(Geo.project), ...route];
    if (!points.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of points) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    /* 视野：站点跨度够大就按站点取景；单站/同城太集中时保留省界范围，
     * 否则 scale 会放大到几千倍，省界被推出视野只剩纯色底。 */
    if (route.length) {
      const rx = route.map(p => p[0]), ry = route.map(p => p[1]);
      const rMinX = Math.min(...rx), rMaxX = Math.max(...rx), rMinY = Math.min(...ry), rMaxY = Math.max(...ry);
      const spanX = rMaxX - rMinX, spanY = rMaxY - rMinY;
      /* 跨度过小（单站或同城）说明取景会过度放大，此时用全国省界做底图。 */
      if (spanX > 12 || spanY > 8) {
        minX = rMinX; maxX = rMaxX; minY = rMinY; maxY = rMaxY;
      }
    }
    const w = Math.max(maxX - minX, .08), h = Math.max(maxY - minY, .05);
    const scale = Math.min(700 / w, 400 / h);
    const xy = p => [400 + (p[0] - (minX + maxX) / 2) * scale, 250 + (p[1] - (minY + maxY) / 2) * scale];
    screen = route.map(xy);
    polygons.forEach(poly => {
      const d = poly.map(r => r.map((p, i) => (i ? 'L' : 'M') + xy(Geo.project(p)).join(',')).join('') + 'Z').join('');
      svg.append(el('path', {d, fill: '#dbe5bf', stroke: '#9ca881', 'stroke-width': 1, 'fill-rule': 'evenodd'}));
    });
    /* 走过的路段画成实线路线；未走的保持虚线，跨城用点线区分。 */
    for (let i = 1; i < screen.length; i++) {
      const seg = makeSeg(screen[i - 1], screen[i], stops[i].label === stops[i - 1].label);
      const done = walked.has(i - 1);
      svg.append(el('path', {
        d: seg.d, fill: 'none',
        stroke: done ? '#c36a3b' : '#8d9b74',
        'stroke-width': done ? 3.5 : 1.5,
        'stroke-dasharray': done ? 'none' : (seg.curve ? '5 5' : '2 7'),
        'stroke-linecap': 'round', opacity: done ? .95 : .7
      }));
    }
    /* 正在行走的那一段：从起点逐步画到小人脚下。 */
    if (activeWalk) {
      const seg = activeWalk.seg;
      svg.append(el('path', {
        id: 'journey-walk-trail', d: seg.d, fill: 'none',
        stroke: '#c36a3b', 'stroke-width': 4, 'stroke-linecap': 'round',
        'stroke-dasharray': seg.total, 'stroke-dashoffset': seg.total * (1 - activeWalk.progress)
      }));
    }
    screen.forEach(([x, y], i) => {
      svg.append(el('circle', {cx: x, cy: y, r: i === index ? 13 : 9, fill: i === index ? '#c36a3b' : '#577b40', stroke: '#fff4ce', 'stroke-width': 3}));
      /* 当前站由小人站着，序号由右侧面板显示，避免数字压在脸上。 */
      if (i !== index) {
        const t = el('text', {x, y: y - 19, 'text-anchor': 'middle', fill: '#493822', 'font-size': 15});
        t.textContent = i + 1;
        svg.append(t);
      }
    });
    if (!avatarPos && screen.length) avatarPos = screen[index]?.slice() || null;
    if (avatarPos && window.PixelAvatar) {
      svg.append(el('image', {
        id: 'journey-walker', x: -window.PixelAvatar.width / 2, y: -window.PixelAvatar.anchorY,
        width: window.PixelAvatar.width, height: window.PixelAvatar.height,
        href: window.PixelAvatar.frame(activeWalk?.step || 0, activeWalk?.dir || 'down'),
        transform: `translate(${avatarPos[0]},${avatarPos[1]})`
      }));
    }
  }
  /* 动画中只更新小人与临时轨迹，不重建整张地图。 */
  function paintWalk() {
    const walker = $('journey-walker'), trail = $('journey-walk-trail');
    if (!walker || !trail) { draw(); return; }
    walker.setAttribute('transform', `translate(${avatarPos[0].toFixed(1)},${avatarPos[1].toFixed(1)})`);
    walker.setAttribute('href', window.PixelAvatar.frame(activeWalk.step, activeWalk.dir));
    trail.setAttribute('stroke-dashoffset', String(activeWalk.seg.total * (1 - activeWalk.progress)));
  }
  /* 从当前站走到目标站；支持上一站/下一站/自动播放/点击站点。 */
  function walkTo(target, done) {
    if (target < 0 || target >= stops.length) return;
    const mark = () => { for (let i = Math.min(index, target); i < Math.max(index, target); i++) walked.add(i); };
    if (target === index || reduced || !window.PixelAvatar || !screen.length || !avatarPos) {
      if (target !== index) mark();
      index = target; avatarPos = screen[target]?.slice() || null;
      show(); if (done) done();
      return;
    }
    const my = ++walkToken;
    walking = true;
    const a = avatarPos.slice(), b = screen[target].slice();
    const seg = makeSeg(a, b, stops[target].label === stops[index].label);
    activeWalk = {seg, target, dir: b[0] > a[0] ? 'right' : b[0] < a[0] ? 'left' : 'down', step: 0, progress: 0};
    const start = performance.now();
    /* 慢慢走：按路段距离给 2.5~4 秒，短途也不少于 2.5 秒。 */
    const duration = Math.min(4000, Math.max(2500, seg.total * 9));
    const tick = now => {
      if (my !== walkToken) return;
      const t = Math.min(1, (now - start) / duration);
      const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const p = pointAt(seg, e), bob = Math.sin(t * Math.PI * 10) * 1.5;
      avatarPos = [p[0], p[1] - bob];
      const ahead = pointAt(seg, Math.min(1, e + .02));
      if (Math.abs(ahead[0] - p[0]) > .05) activeWalk.dir = ahead[0] > p[0] ? 'right' : 'left';
      activeWalk.progress = e;
      activeWalk.step = Math.floor(t * duration / 160) % 2;
      paintWalk();
      if (t < 1) { requestAnimationFrame(tick); return; }
      walking = false; activeWalk = null;
      mark(); index = target; avatarPos = b.slice();
      show(); if (done) done();
    };
    requestAnimationFrame(tick);
  }
  function show() {
    revoke(urls);
    draw();
    const root = $('journey-current');
    root.replaceChildren();
    $('journey-prev').disabled = index === 0 || !stops.length;
    $('journey-next').disabled = index >= stops.length - 1;
    $('journey-play').disabled = stops.length < 2;
    if (!stops.length) { root.textContent = '这段行程还没有足迹。点击编辑行程，从已有足迹里挑选。'; return; }
    const stop = stops[index], p = stop.place;
    /* 城市切换时给出过渡提示。 */
    if (index > 0 && stops[index - 1].label !== stop.label) {
      const transfer = document.createElement('p');
      transfer.className = 'journey-transfer';
      transfer.textContent = '下一站：' + stop.label;
      root.append(transfer);
    }
    const h = document.createElement('h3');
    h.textContent = `第 ${index + 1} / ${stops.length} 站 · ${p.name}`;
    const meta = document.createElement('p');
    meta.className = 'muted';
    meta.textContent = stop.label + ' · ' + (p.date || '日期未记录');
    const story = document.createElement('p');
    story.textContent = p.story || '这一站还没有手记。';
    story.className = 'memory-story';
    root.append(h, meta, story);
    /* 照片改由右侧胶片统一承载，这里不再重复小图；点当前站标题可看大图。 */
    if (p.photos.length) {
      const hint = document.createElement('button');
      hint.className = 'text-button';
      hint.textContent = '▣ 查看这一站的 ' + p.photos.length + ' 张照片';
      hint.onclick = () => window.openPhotosLightbox(p.photos, 0);
      root.append(hint);
    }
    /* 站点按钮用独立的 stopButtons 索引，避免把城市标题算进去导致高亮错位。 */
    stopButtons.forEach((b, i) => b.setAttribute('aria-current', i === index ? 'step' : 'false'));
    focusFilm(index);
  }
  async function open(value) {
    pause();
    trip = value;
    index = 0;
    walked.clear(); avatarPos = null; activeWalk = null; walking = false;
    const segments = organize(records.filter(p => p.tripId === trip.id));
    stops = segments.flatMap(segment => segment.items);
    const current = ++token;
    $('journey-title').textContent = trip.name;
    $('journey-story').textContent = trip.story || '沿着足迹，重新走过这段旅行。';
    const list = $('journey-stops');
    list.replaceChildren(); stopButtons = [];
    let n = 0;
    for (const segment of segments) {
      const header = document.createElement('div');
      header.className = 'journey-city';
      header.textContent = segment.label;
      list.append(header);
      segment.items.forEach(stop => {
        const i = n++;
        const b = document.createElement('button');
        b.textContent = (i + 1) + '. ' + stop.place.name;
        b.onclick = () => { pause(); walkTo(i); };
        list.append(b); stopButtons.push(b);
      });
    }
    $('journey-dialog').showModal();
    show();
    buildFilm();
    if (!regions) try {
      const r = await fetch('assets/china.json');
      if (!r.ok) throw Error();
      regions = Geo.normalize(await r.json());
      if (current === token && $('journey-dialog').open) draw();
    } catch { if (current === token) notice('背景边界未加载，仍可查看站点示意与回忆'); }
  }
  $('journey-prev').onclick = () => { pause(); walkTo(Math.max(0, index - 1)); };
  $('journey-next').onclick = () => { pause(); walkTo(Math.min(stops.length - 1, index + 1)); };
  $('journey-play').onclick = () => {
    if (timer) { pause(); return; }
    if (stops.length < 2) return;
    if (index === stops.length - 1) { index = 0; walked.clear(); avatarPos = null; show(); }
    $('journey-play').textContent = '暂停';
    /* 跟着小人走：每段走完停约 1 秒再走向下一站，不再用固定短间隔。 */
    const step = () => {
      if (!timer) return;
      if (index >= stops.length - 1) { pause(); return; }
      walkTo(index + 1, () => {
        if (!timer) return;
        if (index >= stops.length - 1) { pause(); return; }
        timer = setTimeout(step, 1000);
      });
    };
    timer = setTimeout(step, 300);
  };
  $('journey-edit').onclick = () => { $('journey-dialog').close(); Trips.edit(trip); };
  $('journey-dialog').addEventListener('close', () => { token++; pause(); filmStop(); revoke(urls); revoke(filmUrls); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindFilm);
  else bindFilm();
  document.addEventListener('profile-loaded', () => { if ($('journey-dialog').open) draw(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  return {open};
})();

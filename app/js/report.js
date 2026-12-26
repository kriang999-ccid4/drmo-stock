(function () {
  'use strict';
  // แดชบอร์ดรายงาน (รายวัน/สัปดาห์/เดือน) · ยอดขายมาเฉพาะคนที่เซิร์ฟเวอร์อนุญาต คนอื่นเห็นเฉพาะสต๊อก
  var DM = window.DM, esc = DM.esc;
  var $ = function (id) { return document.getElementById(id); };
  var KINDS = ['daily', 'weekly', 'monthly'];
  var TH_D = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  var TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var kind = 'daily', trail = [], data = null, req = 0;

  function n0(x) { return Math.round(Number(x) || 0).toLocaleString('en-US'); }
  function dow(iso) { var p = iso.split('-').map(Number); return TH_D[new Date(p[0], p[1] - 1, p[2]).getDay()]; }
  function mName(ym) { return TH_M[Number(ym.slice(5, 7)) - 1] + ' ' + (Number(ym.slice(0, 4)) + 543); }
  function tip(v, l) { return ' tabindex="0" role="img" data-tip="' + esc(v) + '" data-tipl="' + esc(l) + '" aria-label="' + esc(l + ' ' + v) + '"'; }

  // ---------- กราฟ ----------
  function scale(max) {
    if (!(max > 0)) return { top: 1, ticks: [0] };
    var raw = max / 4, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), s = [1, 2, 2.5, 5, 10].filter(function (k) { return k * p >= raw - 1e-9; })[0] * p;
    s = Math.max(1, s);
    var ticks = []; for (var v = 0; v < max + s - 1e-9; v += s) ticks.push(v);
    return { top: ticks[ticks.length - 1], ticks: ticks };
  }
  function frame(w, h, max, draw, label) {
    var L = 60, T = 18, B = 22, sc = scale(max), ph = h - T - B, pw = w - L - 4;
    var y = function (v) { return T + ph - v / sc.top * ph; };
    return '<svg class="rp-svg" viewBox="0 0 ' + w + ' ' + h + '" role="group" aria-label="' + esc(label) + '">' +
      sc.ticks.map(function (v) { return '<line class="grid" x1="' + L + '" x2="' + (w - 4) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + n0(v) + '</text>'; }).join('') +
      draw(L, pw, y, T, T + ph) + '</svg>';
  }
  function colPath(x, y, w, base) {
    var h = base - y, r = Math.min(4, w / 2, h);
    return h <= 0 ? '' : '<path class="bar" d="M' + x + ' ' + base + 'V' + (y + r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + base + 'z"/>';
  }
  // rows: {x: ป้ายแกน, v, tip, target?}
  function columns(w, rows, label) {
    var max = 0, best = -1;
    rows.forEach(function (r, i) { max = Math.max(max, r.v || 0, r.target || 0); if (r.v > 0 && (best < 0 || r.v > rows[best].v)) best = i; });
    return frame(w, 200, max, function (L, pw, y, top, base) {
      var band = pw / rows.length, bw = Math.min(24, Math.max(2, band - Math.max(2, band * .35)));
      return rows.map(function (r, i) {
        var x = L + band * i, cx = x + band / 2;
        return '<g' + tip(r.v == null ? 'ยังไม่มียอด' : n0(r.v) + ' บาท', r.tip) + '><rect class="hit" x="' + x + '" y="' + top + '" width="' + band + '" height="' + (base - top) + '"/>' +
          (r.v ? colPath(cx - bw / 2, y(r.v), bw, base) : '') +
          (r.target ? '<line class="ref" stroke-dasharray="none" x1="' + (x + 1) + '" x2="' + (x + band - 1) + '" y1="' + y(r.target) + '" y2="' + y(r.target) + '" style="stroke-dasharray:none"/>' : '') + '</g>' +
          (r.x ? '<text x="' + cx + '" y="' + (base + 16) + '" text-anchor="middle">' + esc(r.x) + '</text>' : '') +
          (i === best && !r.target ? '<text class="v" x="' + Math.min(Math.max(cx, L + 24), L + pw - 24) + '" y="' + (y(r.v) - 5) + '" text-anchor="middle">' + n0(r.v) + '</text>' : '');
      }).join('');
    }, label);
  }
  function cumulative(w, days, target) {
    var sum = 0, pts = days.map(function (d) { sum += d.net; return { d: d, v: sum }; });
    return frame(w, 210, Math.max(sum, target), function (L, pw, y, top, base) {
      var band = pw / pts.length, X = function (i) { return L + band * (i + .5); };
      var path = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i) + ' ' + y(p.v); }).join(''), e = pts.length - 1;
      var hideEnd = target > 0 && Math.abs(y(sum) - y(target)) < 16;
      return '<path class="area" d="' + path + 'L' + X(e) + ' ' + base + 'L' + X(0) + ' ' + base + 'z"/>' +
        (target > 0 ? '<line class="ref" x1="' + L + '" x2="' + (L + pw) + '" y1="' + y(target) + '" y2="' + y(target) + '"/><text x="' + (L + 4) + '" y="' + (y(target) - 5) + '">เป้า ' + n0(target) + '</text>' : '') +
        '<path class="line" d="' + path + '"/><circle class="dot" cx="' + X(e) + '" cy="' + y(sum) + '" r="5"/>' +
        (hideEnd ? '' : '<text class="v" x="' + (X(e) - 2) + '" y="' + (y(sum) - 10) + '" text-anchor="end">' + n0(sum) + '</text>') +
        pts.map(function (p, i) {
          return '<g' + tip('สะสม ' + n0(p.v) + ' บาท', DM.fmtShort(p.d.date) + ' · วันนี้ขาย ' + n0(p.d.net) + (target > 0 ? ' · เป้า ' + n0(target) : '')) + '><rect class="hit" x="' + (L + band * i) + '" y="' + top + '" width="' + band + '" height="' + (base - top) + '"/><line class="cross" x1="' + X(i) + '" x2="' + X(i) + '" y1="' + top + '" y2="' + base + '"/></g>' +
            (dayTick(p.d.date, i, pts.length) ? '<text x="' + X(i) + '" y="' + (base + 16) + '" text-anchor="middle">' + Number(p.d.date.slice(8)) + '</text>' : '');
        }).join('');
    }, 'ยอดสะสมเทียบเป้า');
  }
  function dayTick(iso, i, n) { var d = Number(iso.slice(8)); return n <= 10 || d === 1 || d % 5 === 0; }

  // สีตามกลุ่ม (ลำดับใน Settings) ไม่ใช่ตามอันดับ · กลุ่มที่ 9 ขึ้นไปและชิ้นที่เล็กกว่า 3% รวมเป็น "กลุ่มอื่นรวม"
  function pieParts(groups) {
    var parts = [], rest = { name: 'กลุ่มอื่นรวม', net: 0, share: 0, c: 0, n: 0 }, last = null;
    groups.forEach(function (g, i) {
      if (!(g.net > 0)) return;
      if (i < 8 && g.share >= 3) parts.push({ name: g.name, net: g.net, share: g.share, c: i + 1 });
      else { rest.net += g.net; rest.share += g.share; rest.n++; last = { name: g.name, c: i < 8 ? i + 1 : 0 }; }
    });
    if (rest.n) { if (rest.n === 1) { rest.name = last.name; rest.c = last.c; } parts.push(rest); }
    return parts;
  }
  function pie(groups, total) {
    var a = -Math.PI / 2, parts = pieParts(groups), R = 98, r = 60, C = 105;
    var svg = parts.map(function (p) {
      var t = tip(n0(p.net) + ' บาท', p.name + ' · ' + Math.round(p.share * 10) / 10 + '%'), fill = ' class="slice" style="fill:var(--c' + p.c + ')"';
      var d = Math.min(p.net / total, .99999) * 2 * Math.PI, b = a + d, big = d > Math.PI ? 1 : 0;
      var P = function (q, ang) { return (C + q * Math.cos(ang)).toFixed(2) + ' ' + (C + q * Math.sin(ang)).toFixed(2); };
      var s = '<path' + t + fill + ' d="M' + P(R, a) + 'A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + P(R, b) + 'L' + P(r, b) + 'A' + r + ' ' + r + ' 0 ' + big + ' 0 ' + P(r, a) + 'z"/>';
      a = b; return s;
    }).join('');
    return '<div class="rp-pie"><svg class="rp-svg" viewBox="0 0 210 210" role="group" aria-label="สัดส่วนยอดตามกลุ่มหัตถการ">' + svg +
      '<text x="105" y="101" text-anchor="middle">รวม</text><text class="v" x="105" y="120" text-anchor="middle" style="font-size:17px">' + n0(total) + '</text></svg>' +
      '<ul class="rp-leg">' + parts.map(function (p) { return '<li><i style="background:var(--c' + p.c + ')"></i><span>' + esc(p.name) + '</span><b>' + n0(p.net) + '</b><em>' + Math.round(p.share * 10) / 10 + '%</em></li>'; }).join('') + '</ul></div>';
  }
  function hbars(rows, unit) {
    var r = rows.filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }), max = r.length ? r[0].v : 1;
    return '<div class="rp-hb">' + r.map(function (x) { return '<div class="r"' + tip(n0(x.v) + ' ' + unit, x.name + (x.sub ? ' · ' + x.sub : '')) + '><div class="t"><span>' + esc(x.name) + '</span><b>' + n0(x.v) + '</b></div><div class="w"><i style="width:' + x.v / max * 100 + '%"></i></div></div>'; }).join('') + '</div>';
  }

  // ---------- ส่วนประกอบหน้า ----------
  function card(title, cap, body, wide) { return '<div class="rp-card' + (wide ? ' wide' : '') + '"><h3>' + title + '</h3><p class="cap">' + cap + '</p>' + body + '</div>'; }
  function tile(n, l, cls) { return '<div class="tile' + (cls ? ' ' + cls : '') + '"><span class="n">' + n + '</span><span class="l">' + l + '</span></div>'; }
  function table(title, heads, rows) {
    return '<section><div class="sec-h"><h3>' + title + '</h3></div><div class="list"><table class="sl-t"><thead><tr>' + heads.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function money(rows) { return rows.map(function (r) { return { name: r.name, v: r.net, sub: r.bills + ' บิล · ' + r.share + '%' }; }); }

  function salesHtml(s, w) {
    var pr = s.period, m = s.month, word = { daily: 'วันเดียวกันสัปดาห์ก่อน', weekly: 'สัปดาห์ก่อน', monthly: 'เดือนก่อน' }[kind], delta = '';
    if (s.prevNet > 0) {
      var pct = Math.round((s.netTotal - s.prevNet) / s.prevNet * 1000) / 10;
      delta = '<span class="d">' + (pct > 0 ? '▲ เพิ่มขึ้น ' : pct < 0 ? '▼ ลดลง ' : 'เท่ากับ ') + (pct ? Math.abs(pct) + '% จาก' : '') + word + ' (' + n0(s.prevNet) + ' บาท)</span>';
    }
    var h = '<div class="rp-hero gold"><span class="eyebrow">ยอดขายสุทธิ</span><b>' + n0(s.netTotal) + ' <small>บาท</small></b>' + delta +
      (pr.clipped ? '<span class="d">เริ่มนับยอดขาย ' + DM.fmtShort(pr.from) + '</span>' : '') +
      (m.target > 0 ? '<div class="rp-meter" role="img" aria-label="ทำได้ ' + m.pct + '% ของเป้าเดือน"><i style="width:' + Math.min(100, m.pct) + '%"></i></div><span class="d">' +
        (kind === 'monthly' ? '' : 'ยอดสะสม ' + mName(m.month) + ' ' + n0(m.net) + ' บาท · ') + '<b>' + m.pct + '%</b> ของเป้าเดือน ' + n0(m.target) + ' บาท</span>' : '') + '</div>' +
      '<div class="tiles rp-tiles">' + tile(n0(s.billCount), 'จำนวนบิล') + tile(n0(s.avgPerBill), 'เฉลี่ยต่อบิล (บาท)') + tile(n0(s.newCustomerBills), 'บิลลูกค้าใหม่') + tile(n0(s.billCount - s.newCustomerBills), 'บิลลูกค้าเก่า') + '</div>';
    var c = '', rows = s.days.map(function (d, i) { return { x: kind === 'monthly' ? (dayTick(d.date, i, s.days.length) ? String(Number(d.date.slice(8))) : '') : dow(d.date) + ' ' + Number(d.date.slice(8)), v: d.net, tip: dow(d.date) + ' ' + DM.fmtShort(d.date) + ' · ' + d.bills + ' บิล' }; });
    if (kind === 'monthly') c += card('ยอดสะสมเทียบเป้า', 'บาท · ' + mName(m.month), cumulative(w, s.days, m.target));
    c += card('ยอดขายรายวัน', kind === 'daily' ? 'บาท · 7 วันล่าสุด' : 'บาท · ป้ายตัวเลขคือวันที่ขายสูงสุด', columns(w, rows, 'ยอดขายรายวัน'));
    if (s.billCount) {
      c += card('กลุ่มหัตถการ', 'สัดส่วนของยอดขายสุทธิ (บาท)', pie(s.groups, s.netTotal));
      c += card('ช่องทางที่มา', 'ยอดขายสุทธิ (บาท)', hbars(money(s.channels), 'บาท'));
      c += card('วิธีชำระ', 'ยอดขายสุทธิ (บาท)', hbars(money(s.payments), 'บาท'));
    } else c += '<div class="state">ไม่มีบิลในช่วงนี้</div>';
    if (s.months) c += card('ทั้งปีเทียบเป้า', 'บาทต่อเดือน · แท่ง = ยอดขาย · ขีด = เป้า', columns(w, s.months.map(function (x) { return { x: TH_M[Number(x.month.slice(5)) - 1].replace(/\./g, ''), v: x.net, target: x.target, tip: mName(x.month) + ' · เป้า ' + n0(x.target) }; }), 'ยอดขายรายเดือนเทียบเป้า'));
    var g = function (t, r) { return table(t, [t, 'บิล', 'บาท', '%'], r.filter(function (x) { return x.net || x.bills; }).map(function (x) { return [x.name, x.bills, n0(x.net), x.share]; })); };
    return h + '<div class="rp-grid">' + c + '</div><details class="rp-tab"><summary>ดูตัวเลขเป็นตาราง</summary>' +
      table('รายวัน', ['วันที่', 'บิล', 'บาท'], s.days.map(function (d) { return [dow(d.date) + ' ' + DM.fmtShort(d.date), d.bills, n0(d.net)]; })) +
      (s.billCount ? g('กลุ่มหัตถการ', s.groups) + g('ช่องทาง', s.channels) + g('วิธีชำระ', s.payments) : '') +
      (s.months ? table('รายเดือน', ['เดือน', 'บาท', 'เป้า'], s.months.map(function (x) { return [mName(x.month), x.net == null ? '–' : n0(x.net), n0(x.target)]; })) : '') +
      '</details><p class="note">ยอดขายไม่รวมบิลที่ยกเลิก' + (s.voidCount ? ' (ช่วงนี้ยกเลิก ' + s.voidCount + ' บิล)' : '') + '</p>';
  }
  function stockHtml(d) {
    var a1 = d.alertDays[0], a2 = d.alertDays[1], f = function (lo, hi) { return d.expiry.filter(function (e) { return e.days > lo && e.days <= hi; }); };
    var soon = f(0, a1), out = d.categories.filter(function (c) { return c.out > 0; });
    return '<section><div class="sec-h"><h3>สต๊อกวันนี้</h3><span class="eyebrow">ตัดยอดล่าสุด ' + (d.lastCut ? DM.fmtShort(d.lastCut.date) : '–') + '</span></div>' +
      '<div class="tiles">' + tile(f(-1e9, 0).length, 'เลยวันหมดอายุ แต่ยังมีของ', 'crit') + tile(soon.length, 'หมดอายุภายใน ' + a1 + ' วัน', 'warn') + tile(f(a1, a2).length, 'หมดอายุใน ' + (a1 + 1) + '–' + a2 + ' วัน', 'info') + tile(d.outCount, 'ของหมด', 'out') + '</div><div class="rp-grid">' +
      (out.length ? card('ของหมดแยกตามหมวด', 'จำนวนรายการ', hbars(out.map(function (c) { return { name: c.name, v: c.out, sub: 'จาก ' + c.count + ' รายการ' }; }), 'รายการ')) : '') +
      (soon.length ? card('ใกล้หมดอายุที่สุด', 'เหลือกี่วัน', '<ul class="rp-leg">' + soon.slice(0, 5).map(function (e) { return '<li style="grid-template-columns:1fr auto"><span>' + esc(e.name) + '</span><b>' + e.days + ' วัน</b></li>'; }).join('') + '</ul>') : '') + '</div></section>';
  }

  function draw() {
    if (!data) return;
    hideTip();
    var s = data.sales, el = $('rp-body'), html = '';
    var w = Math.max(280, (window.innerWidth >= 1000 ? (el.clientWidth - 12) / 2 : el.clientWidth) - 30);
    if (s) html = salesHtml(s, w);
    else if (data.canSales) html = '<div class="state">ยังไม่มีรายงานช่วงนี้ · เริ่มนับยอดขายจริง ' + DM.fmtShort(data.salesStart) + '</div>';
    else html = '<div class="state">บัญชีนี้ดูได้เฉพาะสต๊อก · ถ้าต้องการดูยอดขาย ให้ผู้ดูแลเปิดรายงานรายสัปดาห์หรือรายเดือนให้</div>';
    el.innerHTML = html + stockHtml(data.stock);
    $('rp-nav').hidden = !s;
    if (s) {
      $('rp-title').textContent = kind === 'monthly' ? mName(s.month.month) : kind === 'daily' ? dow(s.period.to) + ' ' + DM.fmtShort(s.period.to) : DM.fmtShort(s.period.from) + ' – ' + DM.fmtShort(s.period.to);
      $('rp-older').disabled = !s.hasOlder; $('rp-newer').disabled = !trail.length;
    }
  }
  function load() {
    var my = ++req, el = $('rp-body'), body = { action: 'dashboard', kind: kind };
    if (trail.length) body.before = trail[trail.length - 1];
    document.querySelectorAll('#rp-kind button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.kind === kind)); });
    if (data) el.classList.add('busy'); else el.innerHTML = '<div class="skel"></div>';
    $('rp-older').disabled = $('rp-newer').disabled = true;
    DM.apiPost(body).then(function (d) { if (my === req) { data = d; draw(); } })
      .catch(function (err) { if (my === req) { data = null; $('rp-nav').hidden = true; el.innerHTML = '<div class="state err">โหลดไม่สำเร็จ: ' + esc(err.message) + '</div>'; } })
      .then(function () { if (my === req) el.classList.remove('busy'); });
  }

  // ---------- ป้ายตัวเลขเมื่อแตะ/ชี้ ----------
  var tipEl = $('rp-tip');
  function hideTip() { tipEl.hidden = true; }
  function showTip(e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { hideTip(); return; }
    tipEl.firstChild.textContent = t.dataset.tip; tipEl.lastChild.textContent = t.dataset.tipl; tipEl.hidden = false;
    var r = t.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top;
    tipEl.style.left = Math.max(8, Math.min(window.innerWidth - tipEl.offsetWidth - 8, x - tipEl.offsetWidth / 2)) + 'px';
    tipEl.style.top = Math.max(8, y - tipEl.offsetHeight - 14) + 'px';
  }
  ['pointermove', 'pointerdown', 'focusin'].forEach(function (t) { $('rp-body').addEventListener(t, showTip); });
  $('rp-body').addEventListener('pointerleave', hideTip); $('rp-body').addEventListener('focusout', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });

  $('rp-kind').addEventListener('click', function (e) { var b = e.target.closest('[data-kind]'); if (b && b.dataset.kind !== kind) { kind = b.dataset.kind; trail = []; load(); } });
  $('rp-older').onclick = function () { if (data && data.sales) { trail.push(data.sales.period.from); load(); } };
  $('rp-newer').onclick = function () { trail.pop(); load(); };
  $('rp-reload').onclick = load;
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!$('view-report').hidden) draw(); }, 150); });
  document.addEventListener('dm:view', function (e) { if (e.detail === 'report') { if (DM.line && DM.line.user) load(); } else { req++; hideTip(); } });

  // เปิดจากปุ่มในข้อความ LINE: ?report=weekly → เข้าหน้านี้หลังผ่านการตรวจสิทธิ์
  document.addEventListener('dm:auth', function (e) { if (e.detail && e.detail.ok) openLink(); });
  if (DM.line && DM.line.ready && DM.line.user && DM.line.user.status === 'active') openLink();   // ล็อกอินเสร็จก่อนไฟล์นี้โหลด
  function openLink() {
    var u = new URL(location.href), k = u.searchParams.get('report');
    if (!k) return;
    if (KINDS.indexOf(k) >= 0) kind = k;
    u.searchParams.delete('report'); u.hash = '';
    history.replaceState(history.state, '', u.pathname + u.search);
    DM.go('report');
  }
})();

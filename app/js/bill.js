(function () {
  'use strict';
  // หน้าบันทึกบิล: 1 บิล = 1 ใบเสร็จ มีหัตถการได้หลายแถว · ยอดจริงคำนวณที่เซิร์ฟเวอร์ ตัวเลขในหน้านี้แสดงให้ดูก่อนบันทึก
  // ห้ามเพิ่มช่องชื่อ เบอร์โทร เลขบัตรประชาชน หรือข้อมูลการรักษา
  var DM = window.DM, CFG = DM.CFG, esc = DM.esc;
  var $ = function (id) { return document.getElementById(id); };
  var KEY_DRAFT = 'drmo-stock-bill-draft';
  var opt = null, lines = [], cust = '', busy = false;

  function isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { return isoDay(new Date()); }
  function r2(n) { return Math.round((n + 1e-9) * 100) / 100; }
  function baht(n) { return Number(n).toLocaleString('th-TH', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  DM.baht = baht;
  function ready() { return !!(CFG.API_URL && DM.line && DM.line.user && DM.line.user.status === 'active'); }
  function blank() { return { procGroup: '', itemDesc: '', qty: '', unit: '', price: '', lineDiscount: '' }; }
  function options(list, cur, ph) {
    return '<option value="">' + ph + '</option>' + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
  }

  // ---------- ร่าง (กันข้อมูลหายถ้าปิดแอปกลางคัน) ----------
  function head() {
    return { date: $('bl-date').value, receiptNo: $('bl-receipt').value.trim(), opdRef: $('bl-opd').value.trim(), customerType: cust,
      leadChannel: $('bl-lead').value, paymentMethod: $('bl-pay').value, billDiscount: $('bl-disc').value, promo: $('bl-promo').value.trim(), note: $('bl-note').value.trim() };
  }
  function saveDraft() { DM.store.set(KEY_DRAFT, JSON.stringify({ day: today(), bill: head(), lines: lines })); }
  function fill(h, ls) {
    $('bl-date').value = h.date || today(); $('bl-date').max = today();
    $('bl-receipt').value = h.receiptNo || ''; $('bl-opd').value = h.opdRef || '';
    cust = h.customerType || '';
    $('bl-lead').innerHTML = options(opt.leadChannels, h.leadChannel, 'เลือกช่องทาง');
    $('bl-pay').innerHTML = options(opt.paymentMethods, h.paymentMethod, 'เลือกวิธีชำระ');
    $('bl-disc').value = h.billDiscount || ''; $('bl-promo').value = h.promo || ''; $('bl-note').value = h.note || '';
    lines = ls && ls.length ? ls : [blank()];
    renderCust(); renderLines();
  }
  function loadDraft() {
    var d = null; try { d = JSON.parse(DM.store.get(KEY_DRAFT) || 'null'); } catch (e) {}
    if (!d || !d.bill) { fill({}); return; }
    if (d.day !== today()) d.bill.date = today();   // ร่างค้างข้ามวัน: ไม่เอาวันที่เก่ามาใช้โดยไม่รู้ตัว
    fill(d.bill, d.lines);
  }
  function reset() { DM.store.set(KEY_DRAFT, ''); fill({}); hideErr(); }

  // ---------- คำนวณ ----------
  function num(v) { return v === '' || v === undefined ? 0 : Number(v) || 0; }
  function lineFull(l) { return r2(num(l.price)); }   // ราคาก่อนลดของทั้งรายการ ไม่คูณจำนวน
  function lineNet(l) { return r2(lineFull(l) - num(l.lineDiscount)); }
  function totals() {
    var g = lines.reduce(function (s, l) { return r2(s + lineNet(l)); }, 0), d = num($('bl-disc').value);
    return { gross: g, disc: d, net: r2(g - d) };
  }
  function problems() {
    var h = head(), p = [], t = totals();
    if (!h.date) p.push('เลือกวันที่'); else if (h.date > today()) p.push('วันที่เป็นวันในอนาคต');
    if (!h.receiptNo) p.push('ใส่เลขที่ใบเสร็จ');
    if (!cust) p.push('เลือกลูกค้าใหม่หรือเก่า');
    if (!h.leadChannel) p.push('เลือกช่องทางที่มา');
    if (!h.paymentMethod) p.push('เลือกวิธีชำระ');
    lines.forEach(function (l, i) {
      var at = 'รายการที่ ' + (i + 1) + ': ';
      if (!l.procGroup) p.push(at + 'เลือกกลุ่มหัตถการ');
      if (l.qty !== '' && !(num(l.qty) > 0)) p.push(at + 'จำนวนต้องมากกว่า 0 หรือเว้นว่าง');
      if (l.price === '' || isNaN(Number(l.price))) p.push(at + 'ใส่ราคา');
      if (num(l.lineDiscount) > lineFull(l)) p.push(at + 'ส่วนลดมากกว่าราคาของรายการ');
    });
    if (t.disc > t.gross) p.push('ส่วนลดทั้งบิลมากกว่ายอดรวม');
    return p;
  }

  // ---------- แสดงผล ----------
  function renderCust() { document.querySelectorAll('#bl-cust button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.v === cust)); }); }
  function lineHtml(l, i) {
    var id = function (k) { return 'bl-l' + i + '-' + k; };
    function inp(k, label, attrs) { return '<div class="fld"><label for="' + id(k) + '">' + label + '</label><input id="' + id(k) + '" data-k="' + k + '" autocomplete="off" value="' + esc(l[k]) + '" ' + attrs + '></div>'; }
    return '<div class="bl-line" data-i="' + i + '"><div class="bl-lh"><b>รายการที่ ' + (i + 1) + '</b>' +
      (lines.length > 1 ? '<button type="button" class="bl-del">ลบ</button>' : '') + '</div>' +
      '<div class="fld"><label for="' + id('procGroup') + '">กลุ่มหัตถการ</label><select id="' + id('procGroup') + '" data-k="procGroup">' + options(opt.procGroups, l.procGroup, 'เลือกกลุ่ม') + '</select></div>' +
      inp('itemDesc', 'รายการ / ยี่ห้อ <span class="opt">ไม่บังคับ</span>', 'maxlength="100"') +
      '<div class="fld2">' + inp('qty', 'จำนวน <span class="opt">ไม่บังคับ</span>', 'inputmode="decimal" data-num') + inp('unit', 'หน่วย <span class="opt">ไม่บังคับ</span>', 'maxlength="20" placeholder="เช่น cc, u, ครั้ง"') + '</div>' +
      '<div class="fld2">' + inp('price', 'ราคารวมก่อนลด (บาท)', 'inputmode="decimal" data-num placeholder="0"') + inp('lineDiscount', 'ส่วนลดรายการ (บาท)', 'inputmode="decimal" data-num placeholder="0"') + '</div>' +
      '<div class="bl-net">สุทธิ <b>' + baht(lineNet(l)) + '</b> บาท</div></div>';
  }
  function renderLines() { $('bl-lines').innerHTML = lines.map(lineHtml).join(''); renderTotals(); }
  function renderTotals() {
    var t = totals();
    $('bl-gross').textContent = baht(t.gross);
    $('bl-net').textContent = baht(t.net); $('bl-bar-net').textContent = baht(t.net);
    [$('bl-net'), $('bl-bar-net')].forEach(function (e) { e.classList.toggle('neg', t.net < 0); });
  }
  function showErr(html) { var e = $('bl-err'); e.innerHTML = html; e.hidden = false; e.scrollIntoView({ block: 'center' }); }
  function hideErr() { $('bl-err').hidden = true; }

  function lineSub(l) {
    var a = [];
    if (num(l.qty) > 0) a.push(DM.fmtNum(l.qty) + ' ' + esc(l.unit));
    if (num(l.lineDiscount) > 0) a.push(baht(num(l.price)) + ' − ส่วนลด ' + baht(num(l.lineDiscount)));
    return a.join(' · ');
  }
  // การ์ดบิล ใช้ร่วมกับหน้าสรุปยอด
  DM.billCard = function (b, foot) {
    var v = b.status !== 'OK';
    return '<article class="hcard bl-card' + (v ? ' void' : '') + '" data-bill="' + esc(b.billId) + '"><div class="hh"><div><b>' + esc(b.receiptNo) + (v ? ' <span class="badge crit">VOID</span>' : '') + '</b>' +
      '<span>' + DM.fmtShort(b.date) + ' · ลูกค้า' + esc(b.customerType) + (b.opdRef ? ' · OPD ' + esc(b.opdRef) : '') + ' · โดย ' + esc(b.by) + '</span><br><span>' + esc(b.leadChannel) + ' · ' + esc(b.paymentMethod) + '</span></div>' +
      '<b class="bl-amt">' + baht(b.netTotal) + '</b></div>' +
      b.lines.map(function (l) {
        return '<div class="ln"><span class="n">' + esc(l.procGroup) + (l.itemDesc ? ' · ' + esc(l.itemDesc) : '') + ' <small>' + lineSub(l) + '</small></span><span class="q">' + baht(l.lineNet) + '</span></div>';
      }).join('') +
      (b.billDiscount ? '<div class="ln"><span class="n">ส่วนลดทั้งบิล</span><span class="q neg">−' + baht(b.billDiscount) + '</span></div>' : '') +
      (b.promo ? '<div class="ln"><span class="n">โปรโมชัน: ' + esc(b.promo) + '</span></div>' : '') +
      (b.note ? '<div class="ln"><span class="n">หมายเหตุ: ' + esc(b.note) + '</span></div>' : '') +
      (v && b.voidReason ? '<div class="ln"><span class="n">เหตุผล: ' + esc(b.voidReason) + '</span></div>' : '') + (foot || '') + '</article>';
  };
  function loadMine() {
    $('bl-mine').innerHTML = '<div class="skel"></div>';
    DM.apiPost({ action: 'listBills' }).then(function (list) {
      $('bl-mine').innerHTML = list.length ? list.map(function (b) { return DM.billCard(b); }).join('') : '<div class="state">วันนี้ยังไม่ได้บันทึกบิล</div>';
    }).catch(function (err) { $('bl-mine').innerHTML = '<div class="state err">โหลดบิลไม่สำเร็จ: ' + esc(err.message) + '</div>'; });
  }

  // ---------- events ----------
  $('bl-cust').addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) { cust = b.dataset.v; renderCust(); saveDraft(); } });
  function onlyNum(el) { var v = el.value.replace(/[^\d.]/g, ''); if (v !== el.value) el.value = v; return v; }
  $('bl-lines').addEventListener('input', function (e) {
    var k = e.target.dataset.k, box = e.target.closest('.bl-line'); if (!k || !box) return;
    var l = lines[Number(box.dataset.i)];
    l[k] = e.target.hasAttribute('data-num') ? onlyNum(e.target) : e.target.value;
    box.querySelector('.bl-net b').textContent = baht(lineNet(l));
    box.querySelector('.bl-net').classList.toggle('neg', lineNet(l) < 0);
    renderTotals(); saveDraft();
  });
  $('bl-lines').addEventListener('click', function (e) {
    if (!e.target.closest('.bl-del')) return;
    lines.splice(Number(e.target.closest('.bl-line').dataset.i), 1); renderLines(); saveDraft();
  });
  $('bl-add').onclick = function () {
    if (lines.length >= 30) { DM.say('ไม่เกิน 30 รายการต่อบิล'); return; }
    lines.push(blank()); renderLines(); saveDraft();
    $('bl-l' + (lines.length - 1) + '-procGroup').focus();
  };
  $('bl-disc').addEventListener('input', function (e) { onlyNum(e.target); renderTotals(); saveDraft(); });
  ['bl-date', 'bl-receipt', 'bl-opd', 'bl-lead', 'bl-pay', 'bl-promo', 'bl-note'].forEach(function (id) { $(id).addEventListener('input', saveDraft); $(id).addEventListener('change', saveDraft); });
  var armed = false;
  $('bl-clear').onclick = function () {
    var b = $('bl-clear');
    if (!armed) { armed = true; b.textContent = 'กดอีกครั้ง'; setTimeout(function () { armed = false; b.textContent = 'ล้าง'; }, 3000); return; }
    armed = false; b.textContent = 'ล้าง'; reset(); DM.say('ล้างฟอร์มแล้ว');
  };

  // ---------- ตรวจสอบและบันทึก ----------
  $('bl-review').onclick = function () {
    if (!opt) return;
    var p = problems();
    if (p.length) { showErr('<b>แก้ก่อนบันทึก</b><br>' + p.map(esc).join('<br>')); return; }
    hideErr();
    var h = head(), t = totals();
    $('bl-rv-lead').textContent = 'ใบเสร็จ ' + h.receiptNo + ' · ' + DM.fmtShort(h.date) + ' · ลูกค้า' + cust + ' · ' + h.leadChannel + ' · ' + h.paymentMethod + (h.promo ? ' · โปร ' + h.promo : '');
    $('bl-rv-list').innerHTML = lines.map(function (l) {
      return '<div class="rv"><div class="name">' + esc(l.procGroup) + (l.itemDesc ? ' · ' + esc(l.itemDesc) : '') + '</div><div class="q">' + baht(lineNet(l)) + '</div><div class="ba">' + lineSub(l) + '</div></div>';
    }).join('') + (t.disc ? '<div class="rv"><div class="name">ส่วนลดทั้งบิล</div><div class="q">−' + baht(t.disc) + '</div></div>' : '') +
      '<div class="rv bl-rv-net"><div class="name">ยอดสุทธิ</div><div class="q">' + baht(t.net) + ' บาท</div></div>';
    var w = $('bl-rv-warn'); w.hidden = h.date === today(); w.textContent = 'บิลย้อนหลัง จะนับเป็นยอดของวันที่ ' + DM.fmtShort(h.date);
    $('bl-rv-err').hidden = true; $('bl-rv-save').disabled = false; $('bl-rv-save').textContent = 'บันทึกบิล';
    $('bl-review-s').hidden = false;
  };
  function closeReview() { if (!busy) $('bl-review-s').hidden = true; }
  $('bl-rv-back').onclick = closeReview;
  $('bl-review-s').addEventListener('click', function (e) { if (e.target === $('bl-review-s')) closeReview(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('bl-review-s').hidden) closeReview(); });

  $('bl-rv-save').onclick = function () {
    if (busy) return; busy = true;
    var btn = $('bl-rv-save'); btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
    DM.apiPost({ action: 'saveBill', bill: head(), lines: lines }).then(function (r) {
      busy = false; closeReview(); reset();
      $('bl-done-sub').textContent = 'ใบเสร็จ ' + r.receiptNo + ' · ' + DM.fmtShort(r.date) + ' · ' + r.lines + ' รายการ';
      $('bl-done-net').textContent = baht(r.netTotal) + ' บาท';
      setDone(true);
    }).catch(function (err) {
      busy = false; btn.disabled = false; btn.textContent = 'ลองบันทึกอีกครั้ง';
      var e = $('bl-rv-err'); e.hidden = false; e.textContent = 'บันทึกไม่สำเร็จ: ' + err.message + ' · ข้อมูลที่กรอกยังอยู่';
    });
  };
  function setDone(on) { $('bl-main').hidden = on; $('bl-done').hidden = !on; $('bl-bar').hidden = on; window.scrollTo(0, 0); }
  $('bl-again').onclick = function () { setDone(false); loadMine(); };

  // ---------- enter view ----------
  document.addEventListener('dm:user', function (e) { $('bl-by').textContent = e.detail; });
  document.addEventListener('dm:view', function (e) {
    if (e.detail !== 'bill') { $('bl-bar').hidden = true; closeReview(); return; }
    $('bl-by').textContent = DM.getUser();
    if (!ready()) { $('bl-bar').hidden = true; return; }   // รอยืนยันตัวตนก่อน แล้ว dm:view จะถูกเรียกอีกครั้ง
    setDone(false); loadMine();
    if (opt) { $('bl-date').max = today(); return; }
    $('bl-form').hidden = true; $('bl-bar').hidden = true; $('bl-load').hidden = false; $('bl-load').className = 'skel'; $('bl-load').textContent = '';
    DM.apiPost({ action: 'salesOptions' }).then(function (o) {
      opt = o; loadDraft(); $('bl-load').hidden = true; $('bl-form').hidden = false; $('bl-bar').hidden = $('view-bill').hidden;
    }).catch(function (err) { $('bl-load').className = 'state err'; $('bl-load').textContent = 'โหลดฟอร์มไม่สำเร็จ: ' + err.message; });
  });
})();

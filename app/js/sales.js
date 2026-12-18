(function () {
  'use strict';
  // หน้าสรุปยอด (ผู้ดูแลเท่านั้น): ใช้เซสชันผู้ดูแลเดียวกับหน้าบัญชี · เซิร์ฟเวอร์ตรวจสิทธิ์ทุกคำสั่ง
  var DM = window.DM, esc = DM.esc, baht = DM.baht;
  var $ = function (id) { return document.getElementById(id); };
  var TH_MF = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var req = 0, busy = false;

  function fillMonths() {
    var sel = $('sl-month'), cur = sel.value, d = new Date(), html = '';
    d.setDate(1);
    for (var i = 0; i < 24; i++) {
      html += '<option value="' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '">' + TH_MF[d.getMonth()] + ' ' + (d.getFullYear() + 543) + '</option>';
      d.setMonth(d.getMonth() - 1);
    }
    sel.innerHTML = html; if (cur) sel.value = cur;
    if (!sel.value) sel.selectedIndex = 0;
  }

  // ---------- รหัสผู้ดูแล ----------
  function renderLock() {
    var open = !!DM.adminToken();
    $('sl-login').hidden = open; $('sl-panel').hidden = !open;
    if (!open) { $('sl-body').innerHTML = ''; $('sl-bills').innerHTML = ''; }   // เซสชันหมด: ไม่ทิ้งยอดค้างบนจอ
    return open;
  }
  $('sl-login').addEventListener('submit', function (e) {
    e.preventDefault(); if (busy) return;
    var pw = $('sl-pw').value, err = $('sl-login-err'), btn = $('sl-login-btn');
    if (!pw) { err.hidden = false; err.textContent = 'ใส่รหัสผู้ดูแล'; return; }
    busy = true; btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ…'; err.hidden = true;
    DM.apiPost({ action: 'adminLogin', password: pw }).then(function (r) {
      $('sl-pw').value = ''; DM.setAdminSession(r.adminToken, r.expiresIn); load();
    }).catch(function (x) { err.hidden = false; err.textContent = x.message; })
      .then(function () { busy = false; btn.disabled = false; btn.textContent = 'ดูสรุปยอด'; });
  });

  // ---------- โหลดและแสดง ----------
  function load() {
    if (!renderLock()) return;
    var m = $('sl-month').value, p = m.split('-').map(Number), my = ++req;
    var last = new Date(p[0], p[1], 0).getDate();
    $('sl-body').innerHTML = '<div class="skel"></div>'; $('sl-bills').innerHTML = '<div class="skel"></div>';
    DM.adminCall({ action: 'salesSummary', month: m }).then(function (s) { if (my === req) renderSummary(s); }).catch(function (err) { if (my === req) fail('sl-body', err); });
    DM.adminCall({ action: 'listBills', scope: 'all', from: m + '-01', to: m + '-' + last }).then(function (l) { if (my === req) renderBills(l); }).catch(function (err) { if (my === req) fail('sl-bills', err); });
  }
  function fail(id, err) {
    if (err.code === 'admin') { renderLock(); return; }
    $(id).innerHTML = '<div class="state err">โหลดไม่สำเร็จ: ' + esc(err.message) + '</div>';
  }
  function table(title, col, rows) {
    return '<section><div class="sec-h"><h3>' + title + '</h3></div><div class="list"><table class="sl-t"><thead><tr><th>' + col + '</th><th>บิล</th><th>ยอดสุทธิ</th><th>%</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr' + (r.net || r.bills ? '' : ' class="zero"') + '><td>' + esc(r.name) + '</td><td>' + r.bills + '</td><td>' + baht(r.net) + '</td><td>' + r.share + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function tile(n, l) { return '<div class="tile"><span class="n">' + n + '</span><span class="l">' + l + '</span></div>'; }
  function renderSummary(s) {
    $('sl-body').innerHTML = '<div class="sl-total gold"><span class="eyebrow">ยอดสุทธิทั้งเดือน</span><b>' + baht(s.netTotal) + ' <small>บาท</small></b>' +
      '<div class="sl-barw" role="img" aria-label="ทำได้ ' + s.targetPct + ' เปอร์เซ็นต์ของเป้า"><i style="width:' + Math.min(100, s.targetPct) + '%"></i></div>' +
      '<span>' + s.targetPct + '% ของเป้าเดือนนี้ ' + baht(Math.round(s.targetMonth)) + ' บาท' + (s.targetSource === 'months' ? ' (เป้ารายเดือนตามไตรมาส)' : ' (เป้าทั้งปี ' + baht(s.targetYear) + ' ÷ 12)') + '</span></div>' +
      '<div class="tiles sl-tiles">' + tile(s.billCount, 'จำนวนบิล') + tile(baht(Math.round(s.avgPerBill)), 'เฉลี่ยต่อบิล (บาท)') + tile(s.newCustomerBills, 'บิลลูกค้าใหม่') + tile(s.voidCount, 'บิลที่ VOID (ไม่นับยอด)') + '</div>' +
      table('กลุ่มหัตถการ', 'กลุ่ม', s.groups) + table('ช่องทางที่มา', 'ช่องทาง', s.channels) + table('วิธีชำระ', 'วิธีชำระ', s.payments) +
      '<p class="note">นับเฉพาะบิลที่ไม่ถูก VOID ตามวันที่ในบิล · ส่วนลดทั้งบิลเฉลี่ยตามสัดส่วนให้แต่ละกลุ่ม<br>บิลที่มีหลายกลุ่มจะถูกนับในทุกกลุ่ม จำนวนบิลรายกลุ่มจึงรวมกันเกินจำนวนบิลได้</p>';
  }
  function renderBills(list) {
    $('sl-bills').innerHTML = list.length ? list.map(function (b) {
      return DM.billCard(b, b.status === 'OK' ? '<div class="hf"><button class="ghost hundo sl-void" type="button">VOID บิลนี้</button></div>' : '');
    }).join('') : '<div class="state">ไม่มีบิลในเดือนนี้</div>';
  }

  // ---------- VOID ----------
  $('sl-bills').addEventListener('click', function (e) {
    if (e.target.closest('.sl-void')) {
      var f = e.target.closest('.hf');
      f.innerHTML = '<form class="sl-vf"><label for="sl-reason">เหตุผลที่ VOID (ห้ามใส่ชื่อหรือข้อมูลลูกค้า)</label><input id="sl-reason" maxlength="200" autocomplete="off"><div class="errbox" hidden></div>' +
        '<div class="sl-vb"><button class="ghost sl-vx" type="button">ไม่ทำ</button><button class="ghost hundo armed" type="submit">ยืนยัน VOID</button></div></form>';
      f.querySelector('input').focus();
    } else if (e.target.closest('.sl-vx')) e.target.closest('.hf').innerHTML = '<button class="ghost hundo sl-void" type="button">VOID บิลนี้</button>';
  });
  $('sl-bills').addEventListener('submit', function (e) {
    e.preventDefault(); if (busy) return;
    var f = e.target, reason = f.querySelector('input').value.trim(), err = f.querySelector('.errbox'), btn = f.querySelector('[type=submit]');
    if (!reason) { err.hidden = false; err.textContent = 'ใส่เหตุผลก่อน'; return; }
    busy = true; btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
    DM.adminCall({ action: 'voidBill', billId: f.closest('.bl-card').dataset.bill, reason: reason })
      .then(function () { DM.say('VOID แล้ว ยอดถูกตัดออกจากสรุป'); load(); })
      .catch(function (x) { if (x.code === 'admin') { renderLock(); return; } err.hidden = false; err.textContent = x.message; btn.disabled = false; btn.textContent = 'ยืนยัน VOID'; })
      .then(function () { busy = false; });
  });

  $('sl-month').addEventListener('change', load);
  $('sl-reload').onclick = load;
  document.addEventListener('dm:view', function (e) {
    if (e.detail !== 'sales') { req++; return; }
    fillMonths(); load();
  });
})();

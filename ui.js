(function () {
  'use strict';

  var Core = window.AppCore;
  var STORAGE_KEY = 'seat_turnover_v1_state';

  var state = Core.cloneInput(Core.DEFAULT_INPUT);
  var lastUndoSnapshot = null;
  var lastUndoLabel = '';
  var lastResult = null;

  var els = {
    presetBar: document.getElementById('presetBar'),
    errorBanner: document.getElementById('errorBanner'),
    errorList: document.getElementById('errorList'),
    verdictBar: document.getElementById('verdictBar'),
    verdictTitle: document.getElementById('verdictTitle'),
    barChip: document.getElementById('barChip'),
    effSeatsHint: document.getElementById('effSeatsHint'),
    seatSvg: document.getElementById('seatSvg'),
    kpiBlock: document.getElementById('kpiBlock'),
    kpiBlockNote: document.getElementById('kpiBlockNote'),
    kpiRevpash: document.getElementById('kpiRevpash'),
    kpiRevpashNote: document.getElementById('kpiRevpashNote'),
    kpiNet: document.getElementById('kpiNet'),
    kpiNetNote: document.getElementById('kpiNetNote'),
    kpiBreak: document.getElementById('kpiBreak'),
    kpiBreakNote: document.getElementById('kpiBreakNote'),
    inpSeats: document.getElementById('inpSeats'),
    inpEff: document.getElementById('inpEff'),
    inpWin: document.getElementById('inpWin'),
    inpArr: document.getElementById('inpArr'),
    inpCampShare: document.getElementById('inpCampShare'),
    inpFixed: document.getElementById('inpFixed'),
    inpCampStay: document.getElementById('inpCampStay'),
    inpCampMargin: document.getElementById('inpCampMargin'),
    inpRegStay: document.getElementById('inpRegStay'),
    inpRegMargin: document.getElementById('inpRegMargin'),
    undoBar: document.getElementById('undoBar'),
    undoText: document.getElementById('undoText'),
    btnUndo: document.getElementById('btnUndo'),
    sugList: document.getElementById('sugList'),
    stressBody: document.getElementById('stressBody'),
    btnReset: document.getElementById('btnReset'),
    btnImportJson: document.getElementById('btnImportJson'),
    fileImport: document.getElementById('fileImport'),
    btnCsv: document.getElementById('btnCsv'),
    btnMd: document.getElementById('btnMd'),
    btnJson: document.getElementById('btnJson'),
    btnPng: document.getElementById('btnPng'),
    statusMsg: document.getElementById('statusMsg')
  };

  var FIELD_MAP = [
    ['inpSeats', 'seats'],
    ['inpEff', 'effPct'],
    ['inpWin', 'windowHours'],
    ['inpArr', 'arrivalPerHour'],
    ['inpCampShare', 'campSharePct'],
    ['inpFixed', 'fixedCostPerHour'],
    ['inpCampStay', 'campStayHours'],
    ['inpCampMargin', 'campMarginYuan'],
    ['inpRegStay', 'regStayHours'],
    ['inpRegMargin', 'regMarginYuan']
  ];

  function setStatus(m) { els.statusMsg.textContent = m; }
  function fmt(n, d) { return (typeof n === 'number' && Number.isFinite(n)) ? n.toFixed(d) : '—'; }
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function saveLocal() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function loadLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var errs = Core.validateInput(parsed);
      if (errs.length === 0) {
        state = Core.cloneInput(parsed);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function syncInputs() {
    FIELD_MAP.forEach(function (pair) { els[pair[0]].value = String(state[pair[1]]); });
  }

  function readRawInputs() {
    var obj = {};
    FIELD_MAP.forEach(function (pair) {
      var s = String(els[pair[0]].value).trim();
      obj[pair[1]] = s === '' ? NaN : Number(s);
    });
    return obj;
  }

  function setExportsEnabled(on) {
    els.btnCsv.disabled = !on;
    els.btnMd.disabled = !on;
    els.btnJson.disabled = !on;
    els.btnPng.disabled = !on;
  }

  function renderSeatSvg(res) {
    var parts = ['<rect x="0" y="0" width="880" height="185" fill="#edf2ee" rx="6"/>'];
    if (!res || !res.valid) {
      parts.push('<text x="440" y="98" text-anchor="middle" fill="#b91c1c" font-size="14" font-weight="700">参数无效，无法渲染席位占用与流失图</text>');
      els.seatSvg.innerHTML = parts.join('');
      return;
    }

    var inp = res.input;
    var c = res.current;
    var x0 = 24, barW = 832;

    // Bar 1: Effective seats allocation (c.effSeats total)
    var campW = c.effSeats > 0 ? (c.occCampSeats / c.effSeats) * barW : 0;
    var regW = c.effSeats > 0 ? (c.occRegSeats / c.effSeats) * barW : 0;
    var idleW = Math.max(0, barW - campW - regW);

    parts.push('<text x="24" y="24" fill="#18231d" font-size="13" font-weight="700">① 有效并发席位占用分布（共 ' + c.effSeats + ' 有效席，物理上座率 ' + fmt(c.physicalUtilPct, 1) + '%）</text>');
    parts.push('<text x="856" y="24" text-anchor="end" fill="#52645a" font-size="12" font-family="monospace">长坐锁定 ' + fmt(c.occCampSeats, 1) + ' 席 (' + fmt(c.campSeatLockSharePct, 1) + '%) · 翻台 ' + fmt(c.occRegSeats, 1) + ' 席</text>');

    parts.push('<rect x="' + x0 + '" y="34" width="' + barW + '" height="36" rx="6" fill="#cbd5cf"/>');
    if (campW > 0.5) {
      parts.push('<rect x="' + x0 + '" y="34" width="' + campW.toFixed(1) + '" height="36" fill="#c2591a" rx="4"/>');
      if (campW > 110) {
        parts.push('<text x="' + (x0 + campW / 2).toFixed(1) + '" y="57" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="monospace">长坐 ' + fmt(c.occCampSeats, 1) + ' 席</text>');
      }
    }
    if (regW > 0.5) {
      parts.push('<rect x="' + (x0 + campW).toFixed(1) + '" y="34" width="' + regW.toFixed(1) + '" height="36" fill="#1f7a5a"/>');
      if (regW > 95) {
        parts.push('<text x="' + (x0 + campW + regW / 2).toFixed(1) + '" y="57" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="monospace">翻台 ' + fmt(c.occRegSeats, 1) + ' 席</text>');
      }
    }
    if (idleW > 85) {
      parts.push('<text x="' + (x0 + campW + regW + idleW / 2).toFixed(1) + '" y="57" text-anchor="middle" fill="#374151" font-size="11.5" font-weight="600" font-family="monospace">空闲 ' + fmt(Math.max(0, c.effSeats - c.occTotalSeats), 1) + ' 席</text>');
    }

    // Bar 2: Hourly demand breakdown (servedCamp, servedReg, lost)
    var arr = inp.arrivalPerHour;
    var sCampW = arr > 0 ? (c.servedCampPerHour / arr) * barW : 0;
    var sRegW = arr > 0 ? (c.servedRegPerHour / arr) * barW : 0;
    var lostW = arr > 0 ? Math.max(0, barW - sCampW - sRegW) : 0;

    parts.push('<text x="24" y="106" fill="#18231d" font-size="13" font-weight="700">② 高峰每小时到店客流去向（到店需求 ' + fmt(arr, 1) + ' 人/时）</text>');
    parts.push('<text x="856" y="106" text-anchor="end" fill="#52645a" font-size="12" font-family="monospace">成交 ' + fmt(c.servedPerHour, 2) + ' 人/时 · 门口满座流失 ' + fmt(c.lostPerHour, 2) + ' 人/时</text>');

    parts.push('<rect x="' + x0 + '" y="116" width="' + barW + '" height="36" rx="6" fill="#dce5df"/>');
    if (arr > 0) {
      if (sCampW > 0.5) {
        parts.push('<rect x="' + x0 + '" y="116" width="' + sCampW.toFixed(1) + '" height="36" fill="#c2591a" rx="4"/>');
        if (sCampW > 110) {
          parts.push('<text x="' + (x0 + sCampW / 2).toFixed(1) + '" y="139" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="monospace">长坐 ' + fmt(c.servedCampPerHour, 1) + ' 人</text>');
        }
      }
      if (sRegW > 0.5) {
        parts.push('<rect x="' + (x0 + sCampW).toFixed(1) + '" y="116" width="' + sRegW.toFixed(1) + '" height="36" fill="#1f7a5a"/>');
        if (sRegW > 110) {
          parts.push('<text x="' + (x0 + sCampW + sRegW / 2).toFixed(1) + '" y="139" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="monospace">翻台 ' + fmt(c.servedRegPerHour, 1) + ' 人</text>');
        }
      }
      if (lostW > 0.5) {
        parts.push('<rect x="' + (x0 + sCampW + sRegW).toFixed(1) + '" y="116" width="' + lostW.toFixed(1) + '" height="36" fill="#dc2626" rx="4"/>');
        if (lostW > 95) {
          parts.push('<text x="' + (x0 + sCampW + sRegW + lostW / 2).toFixed(1) + '" y="139" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700" font-family="monospace">流失 ' + fmt(c.lostPerHour, 1) + ' 人</text>');
        }
      }
    } else {
      parts.push('<text x="440" y="139" text-anchor="middle" fill="#52645a" font-size="12">当前到店需求为 0 人/小时</text>');
    }

    parts.push('<text x="440" y="174" text-anchor="middle" fill="#52645a" font-size="11.5" font-family="monospace">需求席位负载 A = ' + fmt(c.totalDemandSeats, 1) + ' 席（长坐 ' + fmt(c.campDemandSeats, 1) + ' + 翻台 ' + fmt(c.regDemandSeats, 1) + '） · 满座挤走毛利约 ¥' + fmt(c.lostGrossPerHour, 1) + '/时 · 综合翻台 ' + fmt(c.turnoverPerSeatHour, 2) + ' 次/座·时</text>');
    els.seatSvg.innerHTML = parts.join('');
  }

  function renderError(errors) {
    lastResult = null;
    els.errorBanner.classList.add('show');
    els.errorList.innerHTML = errors.map(function (e) { return '<li>' + escHtml(e) + '</li>'; }).join('');
    els.verdictBar.className = 'verdict-bar danger';
    els.verdictTitle.textContent = '参数无效，已暂停核算';
    els.barChip.textContent = '—';
    els.effSeatsHint.textContent = '有效并发席位：—';
    renderSeatSvg(null);
    els.kpiBlock.textContent = '—'; els.kpiBlockNote.textContent = '';
    els.kpiRevpash.textContent = '—'; els.kpiRevpashNote.textContent = '';
    els.kpiNet.textContent = '—'; els.kpiNetNote.textContent = '';
    els.kpiBreak.textContent = '—'; els.kpiBreakNote.textContent = '';
    els.sugList.innerHTML = '<div class="sug-item"><p>请修正输入参数后查看翻台改善方案。</p></div>';
    els.stressBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">参数无效，压力表已清空</td></tr>';
    setExportsEnabled(false);
  }

  function renderResult(res) {
    lastResult = res;
    var inp = res.input;
    var c = res.current;
    els.errorBanner.classList.remove('show');
    els.errorList.innerHTML = '';
    setExportsEnabled(true);

    var tone = c.status === 'healthy' ? 'safe' : (c.status === 'congested' ? 'warn' : 'danger');
    var vTitle;
    if (c.status === 'loss') {
      vTitle = '高峰时段已亏损：每小时净亏 ¥' + fmt(Math.abs(c.netProfitPerHour), 1) + '（满座流失 ' + fmt(c.blockPct, 1) + '%）';
    } else if (c.status === 'congested') {
      vTitle = '席位周转承压：' + fmt(inp.campSharePct, 0) + '% 长坐客锁走 ' + fmt(c.campSeatLockSharePct, 1) + '% 席位，满座流失 ' + fmt(c.blockPct, 1) + '%';
    } else {
      vTitle = '翻台周转顺畅：满座流失仅 ' + fmt(c.blockPct, 1) + '%，每小时净赚 +¥' + fmt(c.netProfitPerHour, 1);
    }

    els.verdictBar.className = 'verdict-bar ' + tone;
    els.verdictTitle.textContent = vTitle;
    els.barChip.textContent = '每小时毛利 ¥' + fmt(c.grossProfitPerHour, 1) + ' · 净利 ' + (c.netProfitPerHour >= 0 ? '+¥' : '−¥') + fmt(Math.abs(c.netProfitPerHour), 1);
    els.effSeatsHint.textContent = '有效并发席位：' + c.effSeats + ' / ' + inp.seats + ' 座';

    renderSeatSvg(res);

    els.kpiBlock.textContent = fmt(c.blockPct, 1) + '%';
    els.kpiBlockNote.textContent = '每小时约流失 ' + fmt(c.lostPerHour, 2) + ' 位客（损毛利 ¥' + fmt(c.lostGrossPerHour, 1) + '）';

    els.kpiRevpash.textContent = '¥' + fmt(c.revpash, 2);
    els.kpiRevpashNote.textContent = '每可用座·小时毛利（翻台 ' + fmt(c.turnoverPerSeatHour, 2) + ' 次/座·时）';

    var netSign = c.totalNetProfit >= 0 ? '+¥' : '−¥';
    els.kpiNet.textContent = netSign + fmt(Math.abs(c.totalNetProfit), 1);
    els.kpiNetNote.textContent = inp.windowHours + ' 小时总毛利 ¥' + fmt(c.totalGrossProfit, 0) + ' − 固费 ¥' + fmt(inp.fixedCostPerHour * inp.windowHours, 0);

    if (res.maxCampBreakevenPct === null) {
      els.kpiBreak.textContent = '0% 仍亏';
      els.kpiBreakNote.textContent = '即便零长坐客也难覆盖当前固定成本';
    } else if (res.maxCampBreakevenPct >= 99.95) {
      els.kpiBreak.textContent = '100% 仍盈';
      els.kpiBreakNote.textContent = '当前参数下全长坐客仍能保本';
    } else {
      els.kpiBreak.textContent = fmt(res.maxCampBreakevenPct, 1) + '%';
      els.kpiBreakNote.textContent = '超过此长坐占比高峰即转亏损';
    }

    if (!res.suggestions || res.suggestions.length === 0) {
      els.sugList.innerHTML = '<div class="sug-item"><h4>当前周转与毛利结构较为均衡</h4><p>可在下方点击更高的长坐占比测试抗压能力，或调整到店需求与固定成本对比。</p></div>';
    } else {
      els.sugList.innerHTML = res.suggestions.map(function (s, idx) {
        return '<div class="sug-item"><h4>' + escHtml(s.title) + '</h4><p>' + escHtml(s.summary) + '</p>' +
          '<button type="button" class="btn primary" data-sug-idx="' + idx + '">试改验证</button></div>';
      }).join('');
    }

    els.stressBody.innerHTML = res.stressTable.map(function (r) {
      var isCur = Math.abs(r.campSharePct - inp.campSharePct) < 0.5;
      var nSign = r.netProfitPerHour >= 0 ? '+¥' : '−¥';
      var rTone = r.status === 'healthy' ? 'safe' : (r.status === 'congested' ? 'warn' : 'danger');
      return '<tr class="click-row' + (isCur ? ' cur-row' : '') + '" data-cp="' + r.campSharePct + '">' +
        '<td>' + r.campSharePct + '%</td>' +
        '<td>' + fmt(r.campLockPct, 1) + '%</td>' +
        '<td>' + fmt(r.blockPct, 1) + '%</td>' +
        '<td>¥' + fmt(r.revpash, 2) + '</td>' +
        '<td><span class="pill ' + rTone + '">' + nSign + fmt(Math.abs(r.netProfitPerHour), 1) + '</span></td>' +
        '</tr>';
    }).join('');
  }

  function recompute(persist) {
    var raw = readRawInputs();
    var res = Core.analyze(raw);
    if (!res.valid) { renderError(res.errors); return; }
    state = Core.cloneInput(res.input);
    if (persist !== false) saveLocal();
    renderResult(res);
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function csvSafe(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.valid) return;
    var lines = [['长坐客占比(%)', '锁定位占比(%)', '满座流失率(%)', 'RevPASH(元/座·时)', '每小时净利(元)', '状态'].map(csvSafe).join(',')];
    lastResult.stressTable.forEach(function (r) {
      lines.push([r.campSharePct, r.campLockPct.toFixed(1), r.blockPct.toFixed(2), r.revpash.toFixed(2), r.netProfitPerHour.toFixed(2), r.status].map(csvSafe).join(','));
    });
    triggerDownload(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'seat-turnover-stress.csv');
    setStatus('已导出 CSV（长坐占比压力对照表）。');
  }

  function exportMd() {
    if (!lastResult || !lastResult.valid) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var brk = lastResult.maxCampBreakevenPct === null ? '0% 仍亏' : fmt(lastResult.maxCampBreakevenPct, 1) + '%';
    var md = [
      '# 位子翻不动 — 门店占座锁定与席位周转核算报告',
      '',
      '> 提示：默认数值为虚构工程示例，按 M/G/c/c 排队损失模型估算，不代表任何真实品牌财报，亦不涉及具体法律或个案评价。',
      '',
      '## 当前高峰门店状态',
      '- 席位：总座 ' + inp.seats + ' 座 × 并发系数 ' + inp.effPct + '% = 有效并发 ' + c.effSeats + ' 席 · 窗口 ' + inp.windowHours + ' 小时',
      '- 客流与停留：到店 ' + inp.arrivalPerHour + ' 人/时 · 长坐客占 ' + inp.campSharePct + '%（停 ' + inp.campStayHours + ' h，毛利 ¥' + inp.campMarginYuan + '）· 翻台客（停 ' + inp.regStayHours + ' h，毛利 ¥' + inp.regMarginYuan + '）',
      '- **核心结论**：长坐客锁走 ' + fmt(c.campSeatLockSharePct, 1) + '% 席位需求，Erlang-B 满座流失率 ' + fmt(c.blockPct, 1) + '%（流失 ' + fmt(c.lostPerHour, 2) + ' 人/时）',
      '- **效益与保本**：RevPASH ¥' + fmt(c.revpash, 2) + '/座·时 · 每小时净利 ' + (c.netProfitPerHour >= 0 ? '+¥' : '−¥') + fmt(Math.abs(c.netProfitPerHour), 1) + ' · ' + inp.windowHours + ' 小时净利 ' + (c.totalNetProfit >= 0 ? '+¥' : '−¥') + fmt(Math.abs(c.totalNetProfit), 1) + ' · 保本最大长坐占比 ' + brk,
      '',
      '## 长坐占比 0%–60% 压力对照',
      '| 长坐占比 | 锁定位占比 | 满座流失率 | RevPASH | 每小时净利 |',
      '|---|---|---|---|---|'
    ];
    lastResult.stressTable.forEach(function (r) {
      md.push('| ' + r.campSharePct + '% | ' + fmt(r.campLockPct, 1) + '% | ' + fmt(r.blockPct, 1) + '% | ¥' + fmt(r.revpash, 2) + ' | ¥' + fmt(r.netProfitPerHour, 1) + ' |');
    });
    triggerDownload(new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' }), 'seat-turnover-report.md');
    setStatus('已导出 Markdown 核算报告。');
  }

  function exportJson() {
    if (!lastResult || !lastResult.valid) return;
    var c = lastResult.current;
    var payload = {
      app: 'seat-turnover',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      input: lastResult.input,
      summary: {
        effSeats: c.effSeats,
        campSeatLockSharePct: Number(c.campSeatLockSharePct.toFixed(2)),
        blockPct: Number(c.blockPct.toFixed(2)),
        revpash: Number(c.revpash.toFixed(2)),
        netProfitPerHour: Number(c.netProfitPerHour.toFixed(2)),
        totalNetProfit: Number(c.totalNetProfit.toFixed(2)),
        maxCampBreakevenPct: lastResult.maxCampBreakevenPct === null ? null : Number(lastResult.maxCampBreakevenPct.toFixed(2)),
        status: c.status
      }
    };
    triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), 'seat-turnover-backup.json');
    setStatus('已导出 JSON 备份。');
  }

  function wrapText(ctx, text, maxW) {
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var t = cur + text[i];
      if (ctx.measureText(t).width > maxW && cur.length > 0) { lines.push(cur); cur = text[i]; } else { cur = t; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function exportPng() {
    if (!lastResult || !lastResult.valid) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f3f6f4';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#1f5c43';
    ctx.fillRect(0, 0, W, 224);
    ctx.fillStyle = '#a7d4be';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('M/G/c/c 排队阻塞 · 门店席位周转与单座时毛利卡', 64, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('位子翻不动', 64, 144);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '22px monospace';
    ctx.fillText(inp.seats + '座 (有效' + c.effSeats + '席) | 到店 ' + inp.arrivalPerHour + '人/时 | 长坐占比 ' + inp.campSharePct + '% (' + inp.campStayHours + 'h)', 64, 192);

    var vBg = c.status === 'loss' ? '#fee2e2' : (c.status === 'congested' ? '#fef3c7' : '#dcfce7');
    var vInk = c.status === 'loss' ? '#b91c1c' : (c.status === 'congested' ? '#9a5b08' : '#166534');
    ctx.fillStyle = vBg;
    ctx.fillRect(64, 252, W - 128, 90);
    ctx.fillStyle = vInk;
    ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif';
    wrapText(ctx, els.verdictTitle.textContent, W - 176).slice(0, 2).forEach(function (ln, idx) {
      ctx.fillText(ln, 88, 292 + idx * 34);
    });

    // Visual occupancy bar card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 366, W - 128, 176);
    ctx.strokeStyle = '#d4dfd7';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 366, W - 128, 176);

    ctx.fillStyle = '#18231d';
    ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('有效席位占用（' + c.effSeats + ' 席）与高峰客流去向（' + inp.arrivalPerHour + ' 人/时）', 90, 408);

    var bx = 90, bw = W - 180;
    var cw = c.effSeats > 0 ? (c.occCampSeats / c.effSeats) * bw : 0;
    var rw = c.effSeats > 0 ? (c.occRegSeats / c.effSeats) * bw : 0;
    ctx.fillStyle = '#cbd5cf';
    ctx.fillRect(bx, 428, bw, 32);
    ctx.fillStyle = '#c2591a';
    ctx.fillRect(bx, 428, cw, 32);
    ctx.fillStyle = '#1f7a5a';
    ctx.fillRect(bx + cw, 428, rw, 32);

    var arr = inp.arrivalPerHour;
    var scw = arr > 0 ? (c.servedCampPerHour / arr) * bw : 0;
    var srw = arr > 0 ? (c.servedRegPerHour / arr) * bw : 0;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(bx, 478, bw, 32);
    ctx.fillStyle = '#c2591a';
    ctx.fillRect(bx, 478, scw, 32);
    ctx.fillStyle = '#1f7a5a';
    ctx.fillRect(bx + scw, 478, srw, 32);

    ctx.fillStyle = '#52645a';
    ctx.font = '18px monospace';
    ctx.fillText('长坐锁定 ' + fmt(c.occCampSeats, 1) + ' 席 (' + fmt(c.campSeatLockSharePct, 1) + '%)  |  翻台 ' + fmt(c.occRegSeats, 1) + ' 席  |  满座流失 ' + fmt(c.lostPerHour, 2) + ' 人/时', 90, 532);

    // 4 KPI boxes
    var brkTxt = lastResult.maxCampBreakevenPct === null ? '0% 仍亏' : (lastResult.maxCampBreakevenPct >= 99.95 ? '100% 仍盈' : fmt(lastResult.maxCampBreakevenPct, 1) + '%');
    var kpis = [
      { l: '满座流失率 (Erlang-B)', v: fmt(c.blockPct, 1) + '%', s: '每小时流失 ' + fmt(c.lostPerHour, 2) + ' 位客' },
      { l: '单座时毛利 (RevPASH)', v: '¥' + fmt(c.revpash, 2), s: '综合翻台 ' + fmt(c.turnoverPerSeatHour, 2) + ' 次/座·时' },
      { l: inp.windowHours + ' 小时高峰窗口净利', v: (c.totalNetProfit >= 0 ? '+¥' : '-¥') + fmt(Math.abs(c.totalNetProfit), 1), s: '每小时净利 ' + (c.netProfitPerHour >= 0 ? '+¥' : '-¥') + fmt(Math.abs(c.netProfitPerHour), 1) },
      { l: '保本最大长坐客占比', v: brkTxt, s: '固定成本 ¥' + inp.fixedCostPerHour + '/时 临界线' }
    ];
    for (var i = 0; i < 4; i++) {
      var kx = 64 + (i % 2) * 488;
      var ky = 566 + Math.floor(i / 2) * 144;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(kx, ky, 464, 126);
      ctx.strokeStyle = '#d4dfd7';
      ctx.strokeRect(kx, ky, 464, 126);
      ctx.fillStyle = '#52645a';
      ctx.font = '20px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].l, kx + 22, ky + 36);
      ctx.fillStyle = '#18231d';
      ctx.font = 'bold 36px monospace';
      ctx.fillText(kpis[i].v, kx + 22, ky + 84);
      ctx.fillStyle = '#52645a';
      ctx.font = '18px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].s, kx + 22, ky + 112);
    }

    // Stress table summary
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 870, W - 128, 344);
    ctx.strokeStyle = '#d4dfd7';
    ctx.strokeRect(64, 870, W - 128, 344);
    ctx.fillStyle = '#18231d';
    ctx.font = 'bold 23px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('长坐占比 0%–60% 高峰周转压力对照', 90, 912);

    lastResult.stressTable.forEach(function (r, idx) {
      var ry = 958 + idx * 44;
      ctx.fillStyle = '#18231d';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('长坐 ' + r.campSharePct + '%', 90, ry);
      ctx.fillStyle = '#52645a';
      ctx.font = '19px monospace';
      ctx.fillText('锁席 ' + fmt(r.campLockPct, 1) + '%  |  流失 ' + fmt(r.blockPct, 1) + '%  |  RevPASH ¥' + fmt(r.revpash, 2), 230, ry);
      var col = r.status === 'healthy' ? '#166534' : (r.status === 'congested' ? '#9a5b08' : '#b91c1c');
      ctx.fillStyle = col;
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'right';
      ctx.fillText((r.netProfitPerHour >= 0 ? '+¥' : '-¥') + fmt(Math.abs(r.netProfitPerHour), 1) + '/时', W - 90, ry);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = '#52645a';
    ctx.font = '19px -apple-system, "PingFang SC", sans-serif';
    var foot = '声明：默认数值为虚构工程示例，按 M/G/c/c 排队阻塞模型估算，不含外带订单与候位排队队列，不代表真实品牌财报。';
    wrapText(ctx, foot, W - 128).slice(0, 2).forEach(function (ln, li) {
      ctx.fillText(ln, 64, 1256 + li * 28);
    });

    canvas.toBlob(function (blob) {
      if (!blob) return;
      triggerDownload(blob, 'seat-turnover-card.png');
      setStatus('已导出 1080×1350 席位周转卡 PNG。');
    }, 'image/png');
  }

  Core.PRESETS.forEach(function (p) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = p.label;
    btn.addEventListener('click', function () {
      lastUndoSnapshot = null;
      els.undoBar.classList.remove('show');
      state = Core.cloneInput(p.input);
      syncInputs();
      recompute(true);
      setStatus('已切换门店场景：' + p.label);
    });
    els.presetBar.appendChild(btn);
  });

  FIELD_MAP.forEach(function (pair) {
    els[pair[0]].addEventListener('input', function () { recompute(true); });
    els[pair[0]].addEventListener('change', function () { recompute(true); });
  });

  els.sugList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-sug-idx]');
    if (!btn || !lastResult || !lastResult.valid) return;
    var sug = lastResult.suggestions[Number(btn.getAttribute('data-sug-idx'))];
    if (!sug || !sug.patch) return;
    lastUndoSnapshot = Core.cloneInput(state);
    lastUndoLabel = sug.title;
    Object.keys(sug.patch).forEach(function (k) { state[k] = sug.patch[k]; });
    syncInputs();
    recompute(true);
    els.undoText.textContent = '已试改：' + lastUndoLabel;
    els.undoBar.classList.add('show');
    setStatus('已试改参数并重算。');
  });

  els.btnUndo.addEventListener('click', function () {
    if (!lastUndoSnapshot) return;
    state = Core.cloneInput(lastUndoSnapshot);
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    syncInputs();
    recompute(true);
    setStatus('已撤销上次试改，恢复原参数。');
  });

  els.stressBody.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-cp]');
    if (!tr) return;
    els.inpCampShare.value = tr.getAttribute('data-cp');
    recompute(true);
    setStatus('已切至长坐客占比 ' + tr.getAttribute('data-cp') + '%。');
  });

  els.btnReset.addEventListener('click', function () {
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    state = Core.cloneInput(Core.DEFAULT_INPUT);
    syncInputs();
    recompute(true);
    setStatus('已恢复默认虚构工程示例。');
  });

  els.btnImportJson.addEventListener('click', function () {
    els.fileImport.value = '';
    els.fileImport.click();
  });

  els.fileImport.addEventListener('change', function () {
    var f = els.fileImport.files && els.fileImport.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var cand = parsed && parsed.input ? parsed.input : parsed;
        var errs = Core.validateInput(cand);
        if (errs.length > 0) {
          setStatus('导入失败：JSON 参数无效（' + errs[0] + '），已保留当前输入。');
          return;
        }
        state = Core.cloneInput(cand);
        lastUndoSnapshot = null;
        els.undoBar.classList.remove('show');
        syncInputs();
        recompute(true);
        setStatus('已导入 JSON 备份并重算。');
      } catch (e) {
        setStatus('导入失败：文件不是合法的 JSON 格式，已保留当前输入。');
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  els.btnCsv.addEventListener('click', exportCsv);
  els.btnMd.addEventListener('click', exportMd);
  els.btnJson.addEventListener('click', exportJson);
  els.btnPng.addEventListener('click', exportPng);

  var restored = loadLocal();
  syncInputs();
  recompute(false);
  setStatus(restored ? '已从本机浏览器恢复上次保存的门店配置。' : '当前加载默认虚构工程示例（24 座咖啡馆 · 25% 长坐客锁走六成席位）。');
})();

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_INPUT = {
    seats: 24,
    effPct: 85,
    windowHours: 4,
    arrivalPerHour: 16,
    campSharePct: 25,
    campStayHours: 3.0,
    campMarginYuan: 8,
    regStayHours: 0.6,
    regMarginYuan: 24,
    fixedCostPerHour: 180
  };

  var PRESETS = [
    {
      id: 'default_cafe',
      label: '默认虚构示例（24座咖啡馆·25%长坐锁走六成席位）',
      input: {
        seats: 24,
        effPct: 85,
        windowHours: 4,
        arrivalPerHour: 16,
        campSharePct: 25,
        campStayHours: 3.0,
        campMarginYuan: 8,
        regStayHours: 0.6,
        regMarginYuan: 24,
        fixedCostPerHour: 180
      }
    },
    {
      id: 'heavy_camp_loss',
      label: '重度占座亏本示例（45%长坐4小时·高流失亏损）',
      input: {
        seats: 24,
        effPct: 85,
        windowHours: 4,
        arrivalPerHour: 18,
        campSharePct: 45,
        campStayHours: 4.0,
        campMarginYuan: 6,
        regStayHours: 0.6,
        regMarginYuan: 24,
        fixedCostPerHour: 210
      }
    },
    {
      id: 'fast_bistro',
      label: '午市快餐小馆示例（32座·高效翻台低占座）',
      input: {
        seats: 32,
        effPct: 90,
        windowHours: 3,
        arrivalPerHour: 36,
        campSharePct: 10,
        campStayHours: 1.5,
        campMarginYuan: 14,
        regStayHours: 0.45,
        regMarginYuan: 22,
        fixedCostPerHour: 280
      }
    },
    {
      id: 'study_lounge',
      label: '高固定成本自习茶室示例（20座·人工租金高）',
      input: {
        seats: 20,
        effPct: 95,
        windowHours: 5,
        arrivalPerHour: 12,
        campSharePct: 35,
        campStayHours: 3.5,
        campMarginYuan: 15,
        regStayHours: 0.8,
        regMarginYuan: 32,
        fixedCostPerHour: 240
      }
    }
  ];

  function cloneInput(inp) {
    return {
      seats: Number(inp.seats),
      effPct: Number(inp.effPct),
      windowHours: Number(inp.windowHours),
      arrivalPerHour: Number(inp.arrivalPerHour),
      campSharePct: Number(inp.campSharePct),
      campStayHours: Number(inp.campStayHours),
      campMarginYuan: Number(inp.campMarginYuan),
      regStayHours: Number(inp.regStayHours),
      regMarginYuan: Number(inp.regMarginYuan),
      fixedCostPerHour: Number(inp.fixedCostPerHour)
    };
  }

  function validateInput(inp) {
    var errors = [];
    if (!inp || typeof inp !== 'object') {
      return ['输入数据格式无效'];
    }
    if (!Number.isInteger(inp.seats) || inp.seats < 4 || inp.seats > 500) {
      errors.push('总座位数须为 4 到 500 之间的整数');
    }
    if (!Number.isFinite(inp.effPct) || inp.effPct < 40 || inp.effPct > 100) {
      errors.push('并发拼桌有效系数须在 40% 到 100% 之间');
    }
    if (!Number.isFinite(inp.windowHours) || inp.windowHours < 0.5 || inp.windowHours > 24) {
      errors.push('高峰统计窗口须在 0.5 到 24 小时之间');
    }
    if (!Number.isFinite(inp.arrivalPerHour) || inp.arrivalPerHour < 0 || inp.arrivalPerHour > 1000) {
      errors.push('到店客流需求须在 0 到 1000 人/小时之间');
    }
    if (!Number.isFinite(inp.campSharePct) || inp.campSharePct < 0 || inp.campSharePct > 100) {
      errors.push('长坐占座客占比须在 0% 到 100% 之间');
    }
    if (!Number.isFinite(inp.campStayHours) || inp.campStayHours < 0.1 || inp.campStayHours > 16) {
      errors.push('长坐客平均占座时长须在 0.1 到 16 小时之间');
    }
    if (!Number.isFinite(inp.campMarginYuan) || inp.campMarginYuan < 0 || inp.campMarginYuan > 2000) {
      errors.push('长坐客单客毛利须在 0 到 2000 元之间');
    }
    if (!Number.isFinite(inp.regStayHours) || inp.regStayHours < 0.1 || inp.regStayHours > 12) {
      errors.push('翻台客平均停留时长须在 0.1 到 12 小时之间');
    }
    if (!Number.isFinite(inp.regMarginYuan) || inp.regMarginYuan < 0 || inp.regMarginYuan > 2000) {
      errors.push('翻台客单客毛利须在 0 到 2000 元之间');
    }
    if (!Number.isFinite(inp.fixedCostPerHour) || inp.fixedCostPerHour < 0 || inp.fixedCostPerHour > 20000) {
      errors.push('每小时房租人工分摊须在 0 到 20000 元之间');
    }
    return errors;
  }

  // Exact Erlang-B loss formula B(c, A) via numerically stable recurrence
  function erlangB(c, A) {
    if (A <= 0) return 0;
    if (c <= 0) return 1;
    var b = 1.0;
    for (var k = 1; k <= c; k++) {
      b = (A * b) / (k + A * b);
    }
    return b;
  }

  function evaluateWindow(baseInp, override) {
    var inp = cloneInput(baseInp);
    if (override) {
      Object.keys(override).forEach(function (k) {
        inp[k] = Number(override[k]);
      });
    }

    var effSeats = Math.max(1, Math.floor(inp.seats * (inp.effPct / 100) + 1e-9));
    var pCamp = inp.campSharePct / 100;
    var pReg = 1 - pCamp;

    var campDemandSeats = inp.arrivalPerHour * pCamp * inp.campStayHours;
    var regDemandSeats = inp.arrivalPerHour * pReg * inp.regStayHours;
    var totalDemandSeats = campDemandSeats + regDemandSeats;
    var campSeatLockSharePct = totalDemandSeats > 0 ? (campDemandSeats / totalDemandSeats) * 100 : 0;

    var blockProb = erlangB(effSeats, totalDemandSeats);
    var blockPct = blockProb * 100;

    var servedPerHour = inp.arrivalPerHour * (1 - blockProb);
    var lostPerHour = inp.arrivalPerHour * blockProb;
    var servedCampPerHour = servedPerHour * pCamp;
    var servedRegPerHour = servedPerHour * pReg;

    var occCampSeats = campDemandSeats * (1 - blockProb);
    var occRegSeats = regDemandSeats * (1 - blockProb);
    var occTotalSeats = occCampSeats + occRegSeats;
    var physicalUtilPct = (occTotalSeats / inp.seats) * 100;
    var effUtilPct = (occTotalSeats / effSeats) * 100;

    var avgMarginPerGuest = pCamp * inp.campMarginYuan + pReg * inp.regMarginYuan;
    var grossProfitPerHour = servedPerHour * avgMarginPerGuest;
    var campGrossPerHour = servedCampPerHour * inp.campMarginYuan;
    var regGrossPerHour = servedRegPerHour * inp.regMarginYuan;

    var netProfitPerHour = grossProfitPerHour - inp.fixedCostPerHour;
    var totalGrossProfit = grossProfitPerHour * inp.windowHours;
    var totalNetProfit = netProfitPerHour * inp.windowHours;

    var revpash = grossProfitPerHour / inp.seats;
    var turnoverPerSeatHour = servedPerHour / inp.seats;

    // Opportunity loss due to full-seat blocking
    var lostGrossPerHour = lostPerHour * avgMarginPerGuest;

    var status = 'healthy';
    if (netProfitPerHour < 0) {
      status = 'loss';
    } else if (blockPct >= 10 || campSeatLockSharePct >= 50) {
      status = 'congested';
    }

    return {
      input: inp,
      effSeats: effSeats,
      pCamp: pCamp,
      pReg: pReg,
      campDemandSeats: campDemandSeats,
      regDemandSeats: regDemandSeats,
      totalDemandSeats: totalDemandSeats,
      campSeatLockSharePct: campSeatLockSharePct,
      blockProb: blockProb,
      blockPct: blockPct,
      servedPerHour: servedPerHour,
      lostPerHour: lostPerHour,
      servedCampPerHour: servedCampPerHour,
      servedRegPerHour: servedRegPerHour,
      occCampSeats: occCampSeats,
      occRegSeats: occRegSeats,
      occTotalSeats: occTotalSeats,
      physicalUtilPct: physicalUtilPct,
      effUtilPct: effUtilPct,
      avgMarginPerGuest: avgMarginPerGuest,
      grossProfitPerHour: grossProfitPerHour,
      campGrossPerHour: campGrossPerHour,
      regGrossPerHour: regGrossPerHour,
      netProfitPerHour: netProfitPerHour,
      totalGrossProfit: totalGrossProfit,
      totalNetProfit: totalNetProfit,
      revpash: revpash,
      turnoverPerSeatHour: turnoverPerSeatHour,
      lostGrossPerHour: lostGrossPerHour,
      status: status
    };
  }

  function findMaxCampShareForBreakeven(inp) {
    var at0 = evaluateWindow(inp, { campSharePct: 0 });
    var at100 = evaluateWindow(inp, { campSharePct: 100 });
    if (at0.netProfitPerHour < 0) return null;
    if (at100.netProfitPerHour >= 0) return 100;
    var lo = 0;
    var hi = 100;
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2;
      if (evaluateWindow(inp, { campSharePct: mid }).netProfitPerHour >= 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  function buildSuggestions(inp, cur) {
    var list = [];

    // 1. Cap peak dwell time (e.g., 90-min peak courtesy notice)
    if (inp.campStayHours > 1.55) {
      var targetStay = Math.max(1.0, Math.round((inp.campStayHours * 0.5) * 10) / 10);
      var sStay = evaluateWindow(inp, { campStayHours: targetStay });
      var deltaNet1 = sStay.netProfitPerHour - cur.netProfitPerHour;
      if (deltaNet1 > 0.5) {
        list.push({
          id: 'cap_stay',
          title: '高峰设 ' + Math.round(targetStay * 60) + ' 分钟翻台提示：长坐时长从 ' + inp.campStayHours.toFixed(1) + 'h 压至 ' + targetStay.toFixed(1) + 'h',
          summary: '满座流失率从 ' + cur.blockPct.toFixed(1) + '% 降至 ' + sStay.blockPct.toFixed(1) + '%，每小时净利升至 ' + (sStay.netProfitPerHour >= 0 ? '+' : '') + sStay.netProfitPerHour.toFixed(1) + ' 元（多赚 ' + deltaNet1.toFixed(1) + ' 元/时）。',
          patch: { campStayHours: targetStay }
        });
      }
    }

    // 2. Optimize 2-top split / table matching efficiency
    if (inp.effPct < 94) {
      var targetEff = Math.min(96, inp.effPct + 10);
      var sEff = evaluateWindow(inp, { effPct: targetEff });
      var deltaNet2 = sEff.netProfitPerHour - cur.netProfitPerHour;
      if (deltaNet2 > 0.5 && sEff.effSeats > cur.effSeats) {
        list.push({
          id: 'split_tables',
          title: '拆大桌增设双人位：并发系数从 ' + inp.effPct + '% 提至 ' + targetEff + '%（有效席位 ' + cur.effSeats + '→' + sEff.effSeats + '）',
          summary: '减少大桌单人占桌摩擦，流失率降至 ' + sEff.blockPct.toFixed(1) + '%，每小时净利升至 ' + (sEff.netProfitPerHour >= 0 ? '+' : '') + sEff.netProfitPerHour.toFixed(1) + ' 元。',
          patch: { effPct: targetEff }
        });
      }
    }

    // 3. Peak minimum spend / refill bundle for long-stay guests
    if (inp.campSharePct > 0 && inp.campMarginYuan < inp.regMarginYuan - 2) {
      var targetMargin = Math.min(inp.regMarginYuan, Math.round(inp.campMarginYuan + 10));
      var sMar = evaluateWindow(inp, { campMarginYuan: targetMargin });
      var deltaNet3 = sMar.netProfitPerHour - cur.netProfitPerHour;
      if (deltaNet3 > 0.5) {
        list.push({
          id: 'peak_bundle',
          title: '推高峰续杯/低消套餐：长坐单客毛利从 ' + inp.campMarginYuan + ' 元提至 ' + targetMargin + ' 元',
          summary: '直接补足长坐席位时间租金，RevPASH 升至 ' + sMar.revpash.toFixed(2) + ' 元/座·时，每小时净利升至 ' + (sMar.netProfitPerHour >= 0 ? '+' : '') + sMar.netProfitPerHour.toFixed(1) + ' 元。',
          patch: { campMarginYuan: targetMargin }
        });
      }
    }

    return list;
  }

  function analyze(rawInp) {
    var errors = validateInput(rawInp);
    if (errors.length > 0) {
      return { valid: false, errors: errors };
    }
    var inp = cloneInput(rawInp);
    var cur = evaluateWindow(inp);
    var maxCampBreakevenPct = findMaxCampShareForBreakeven(inp);
    var suggestions = buildSuggestions(inp, cur);

    var shareSteps = [0, 10, 25, 40, 50, 60];
    var stressTable = shareSteps.map(function (pct) {
      var ev = evaluateWindow(inp, { campSharePct: pct });
      return {
        campSharePct: pct,
        campLockPct: ev.campSeatLockSharePct,
        blockPct: ev.blockPct,
        revpash: ev.revpash,
        netProfitPerHour: ev.netProfitPerHour,
        status: ev.status
      };
    });

    return {
      valid: true,
      errors: [],
      input: inp,
      current: cur,
      maxCampBreakevenPct: maxCampBreakevenPct,
      suggestions: suggestions,
      stressTable: stressTable
    };
  }

  return {
    DEFAULT_INPUT: DEFAULT_INPUT,
    PRESETS: PRESETS,
    cloneInput: cloneInput,
    validateInput: validateInput,
    erlangB: erlangB,
    evaluateWindow: evaluateWindow,
    findMaxCampShareForBreakeven: findMaxCampShareForBreakeven,
    analyze: analyze
  };
}));

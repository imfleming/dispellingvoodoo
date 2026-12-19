(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.DV_DRAFT_BOARD_CARD = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const CARD_LEAGUE_MAP = {
    OHL: 'OHL',
    WHL: 'WHL',
    LHJMQ: 'QMJHL',
    USHL: 'USHL',
    USNTDP: 'NTDP',
    NCAA: 'NCAA',
    BCHL: 'BCHL',
    AJHL: 'AJHL',
    MJHL: 'MJHL',
    SJHL: 'SJHL',
    OJHL: 'OJHL',
    CCHL: 'CCHL',
    THEMHL: 'MHL-A',
    NAHL: 'NAHL',
    KHL: 'KHL',
    SHL: 'SHL',
    LIIGA: 'Liiga',
    NL: 'Swiss',
    ELH: 'ELH',
    DEL: 'DEL',
    VHL: 'VHL',
    HA: 'Allsv',
    MESTIS: 'Mestis',
    MAXA: 'Maxa',
    ETTAN: 'Ettan',
    SLOVAKIA: 'SVK',
    MHL: 'MHL',
    J20: 'SWE20',
    J18: 'SWE18',
    U20_SM: 'FIN20',
    U18_SM: 'FIN18',
    U20_ELIT: 'SUI20',
    U17_ELIT: 'SUI17',
    KB_ELJ: 'CZE20',
    CZE_U17: 'CZE17',
    SVK_U20: 'SVK20',
    USHS_PREP: 'Prep',
    MN_AA: 'MN HS',
    MN_A: 'MN HS',
    CSSHL: 'CSSHL',
    YOUTH_AAA: 'AAA',
    AHL: 'AHL',
    ECHL: 'ECHL',
    NHL: 'NHL'
  };

  const POS_LABEL_MAP = {
    F: 'Forwards',
    D: 'Defensemen',
    C: 'Centers',
    LW: 'Left Wings',
    RW: 'Right Wings'
  };

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function escXml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function unpackRows(payload, fallbackCols) {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    const cols = Array.isArray(payload.cols) ? payload.cols : (Array.isArray(fallbackCols) ? fallbackCols : []);
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    const out = new Array(rows.length);
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const r = rows[rIdx];
      const obj = {};
      for (let cIdx = 0; cIdx < cols.length; cIdx++) {
        obj[cols[cIdx]] = r[cIdx];
      }
      out[rIdx] = obj;
    }
    return out;
  }

  function filterAndSortBoardRows(allRows, options) {
    const opts = options || {};
    const cohortYr = opts.year !== undefined && opts.year !== null && opts.year !== ''
      ? parseInt(opts.year, 10)
      : null;
    const role = String(opts.role || 'all').toLowerCase();
    const sortMode = String(opts.sortMode || opts.sort || 'market_pick').toLowerCase();
    const league = String(opts.league || 'ALL').toUpperCase();
    const posFilter = String(opts.pos || opts.posFilter || 'ALL').toUpperCase();
    const minEq = num(opts.minEquity !== undefined ? opts.minEquity : opts.minEq, 0);

    let df = (Array.isArray(allRows) ? allRows : []).filter(function (d) {
      if (!d) return false;
      if (role !== 'all' && d.role_type !== role) return false;
      if (cohortYr !== null && !Number.isNaN(cohortYr) && Number(d.draft_cohort_year) !== cohortYr) return false;
      return true;
    });

    if (league !== 'ALL') {
      df = df.filter(function (d) {
        return String(d.league || '').toUpperCase() === league;
      });
    }

    if (role === 'skater' && posFilter !== 'ALL') {
      if (posFilter === 'F' || posFilter === 'D') {
        df = df.filter(function (d) {
          return String(d.position_group || '').toUpperCase() === posFilter;
        });
      } else {
        df = df.filter(function (d) {
          return String(d.position_granular || '').toUpperCase() === posFilter;
        });
      }
    }

    if (minEq > 0) {
      df = df.filter(function (d) {
        return num(d.draft_equity_score, 0) >= minEq;
      });
    }

    const pickTieBreak = function (a, b, goalieFirst) {
      const trajA = goalieFirst
        ? num(a.trajectory_gsax_rate !== null && a.trajectory_gsax_rate !== undefined ? a.trajectory_gsax_rate : a.trajectory_ppg, 0)
        : num(a.trajectory_ppg !== null && a.trajectory_ppg !== undefined ? a.trajectory_ppg : a.trajectory_gsax_rate, 0);
      const trajB = goalieFirst
        ? num(b.trajectory_gsax_rate !== null && b.trajectory_gsax_rate !== undefined ? b.trajectory_gsax_rate : b.trajectory_ppg, 0)
        : num(b.trajectory_ppg !== null && b.trajectory_ppg !== undefined ? b.trajectory_ppg : b.trajectory_gsax_rate, 0);
      return (num(a.expected_pick, 999) - num(b.expected_pick, 999))
        || (num(b.draft_equity_score, 0) - num(a.draft_equity_score, 0))
        || (num(b.p_drafted, 0) - num(a.p_drafted, 0))
        || (num(b.proj_7yr_ewar, 0) - num(a.proj_7yr_ewar, 0))
        || (trajB - trajA);
    };

    if (role !== 'goalie') {
      if (sortMode === 'ewar_bpa') {
        df.sort(function (a, b) {
          return (num(b.proj_7yr_ewar, 0) - num(a.proj_7yr_ewar, 0))
            || (num(a.expected_pick, 999) - num(b.expected_pick, 999));
        });
      } else if (sortMode === 'surplus_ewar') {
        df.sort(function (a, b) {
          return (num(b.surplus_7yr_ewar, 0) - num(a.surplus_7yr_ewar, 0))
            || (num(b.proj_7yr_ewar, 0) - num(a.proj_7yr_ewar, 0));
        });
      } else if (sortMode === 'risers_30d') {
        df.sort(function (a, b) {
          return (num(b.pick_delta, 0) - num(a.pick_delta, 0))
            || (num(a.expected_pick, 999) - num(b.expected_pick, 999));
        });
      } else {
        df.sort(function (a, b) {
          return pickTieBreak(a, b, false);
        });
      }
    } else {
      df.sort(function (a, b) {
        return pickTieBreak(a, b, true);
      });
    }

    return df;
  }

  function formatCompactLeague(code) {
    const k = String(code || '').trim().toUpperCase();
    if (!k) return '-';
    if (CARD_LEAGUE_MAP[k]) return CARD_LEAGUE_MAP[k];
    return k.length > 6 ? k.slice(0, 6) : k;
  }

  function formatCompactRoleTier(tierRaw, roleType, posGroup) {
    const r = String(tierRaw || '');
    const isGk = String(roleType || '').toLowerCase() === 'goalie';
    const isD = String(posGroup || '').toUpperCase() === 'D';

    if (isGk) {
      if (/^Tier 1\b/i.test(r)) return { label: '#1 Starter', fg: '#00747A', weight: 700 };
      if (/^Tier 2\b/i.test(r)) return { label: 'NHL Tandem', fg: '#0369A1', weight: 700 };
      if (/^Tier 3\b/i.test(r)) return { label: 'Backup / 1B', fg: '#1E293B', weight: 600 };
      if (/^Tier 4\b/i.test(r)) return { label: 'AHL Call-Up', fg: '#475569', weight: 500 };
      return { label: 'Org. Depth', fg: '#64748B', weight: 400 };
    }

    if (/^Tier 1\b/i.test(r)) return { label: 'Franchise', fg: '#00747A', weight: 700 };
    if (/^Tier 2\b/i.test(r)) return { label: isD ? 'Top-Pair D' : '1st-Line F', fg: '#0369A1', weight: 700 };
    if (/^Tier 3\b/i.test(r)) return { label: isD ? 'Top-4 D' : 'Top-6 F', fg: '#1E293B', weight: 600 };
    if (/^Tier 4\b/i.test(r)) return { label: 'Middle-Lineup', fg: '#475569', weight: 500 };
    if (/^Tier 5\b/i.test(r)) return { label: 'Depth / Call-Up', fg: '#64748B', weight: 400 };
    return { label: 'Org. Depth', fg: '#94A3B8', weight: 400 };
  }

  function equityColor(eq) {
    const t = Math.max(0, Math.min(1, num(eq, 0) / 100));
    if (t < 0.4) {
      const u = t / 0.4;
      const r = Math.round(203 + u * (2 - 203));
      const g = Math.round(213 + u * (132 - 213));
      const b = Math.round(225 + u * (199 - 225));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }
    const u = (t - 0.4) / 0.6;
    const r = Math.round(2 + u * (0 - 2));
    const g = Math.round(132 + u * (116 - 132));
    const b = Math.round(199 + u * (122 - 199));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function formatSyncDate(dateStr) {
    const raw = String(dateStr || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return raw ? raw.slice(0, 12) : '';
    const yr = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const day = parseInt(m[3], 10);
    if (mo >= 1 && mo <= 12 && day >= 1 && day <= 31) {
      return MONTHS_SHORT[mo - 1] + ' ' + day + ', ' + yr;
    }
    return m[1] + '-' + m[2] + '-' + m[3];
  }

  function buildDvLogoSvg(x, y, h) {
    // Borderless white DV hockey-net monogram matching favicon.png, rendered directly on #00747A header
    const s = h / 80;
    return [
      '<g transform="translate(' + x + ',' + y + ') scale(' + s.toFixed(4) + ')">',
      '<path d="M 3 76 L 3 19 Q 3 4 18 4 L 82 4 Q 97 4 97 19 L 97 76" fill="none" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />',
      '<path fill="#FFFFFF" fill-rule="evenodd" d="M 11 11 L 28.5 11 C 43 11 46 22 46 43 C 46 65 43 75 28.5 75 L 11 75 Z M 20.5 21 L 20.5 65 L 28 65 C 34.5 65 36.5 58 36.5 43 C 36.5 28 34.5 21 28 21 Z" />',
      '<path fill="#FFFFFF" d="M 50 11 L 60.5 11 L 70.5 57 L 80.5 11 L 91 11 L 76 75 L 65 75 Z" />',
      '</g>'
    ].join('');
  }

  function truncateName(name, maxLen) {
    const s = String(name || 'Prospect').trim();
    if (s.length <= maxLen) return s;
    return s.slice(0, maxLen - 1).trimEnd() + '\u2026';
  }

  function buildBoardMetaSummary(rows, meta) {
    const opts = meta || {};
    const year = parseInt(opts.year || (rows[0] && rows[0].draft_cohort_year) || 2027, 10);
    const role = String(opts.role || 'all').toLowerCase();
    const sortMode = String(opts.sortMode || opts.sort || 'market_pick').toLowerCase();
    const league = String(opts.league || 'ALL').toUpperCase();
    const posFilter = String(opts.pos || opts.posFilter || 'ALL').toUpperCase();
    const minEq = num(opts.minEquity !== undefined ? opts.minEquity : opts.minEq, 0);
    const topRows = rows.slice(0, 32);
    const displayCount = topRows.length;
    const totalPoolCount = num(opts.totalPoolCount, rows.length);
    const hasActualPicks = topRows.some(function (d) { return num(d.actual_draft_pick, 0) > 0; });
    const isSurplusMode = sortMode === 'surplus_ewar' && role !== 'goalie';
    const isGoalieOnly = role === 'goalie';

    const titleTags = [];
    if (league !== 'ALL') {
      titleTags.push(formatCompactLeague(league));
    }
    if (role === 'skater' && posFilter !== 'ALL') {
      titleTags.push(POS_LABEL_MAP[posFilter] || posFilter);
    } else if (role === 'skater') {
      titleTags.push('Skaters');
    }

    const filterSuffix = titleTags.length > 0 ? ' (' + titleTags.join(', ') + ')' : '';

    let title = year + ' NHL Draft Big Board' + filterSuffix;
    let subtitle = hasActualPicks
      ? 'Top ' + displayCount + ' Projected vs. Actual Picks'
      : 'Top ' + displayCount + ' Projected Picks';

    if (isGoalieOnly) {
      title = year + ' NHL Draft Goaltender Board' + filterSuffix;
      subtitle = 'Top ' + displayCount + ' Projected Goaltenders';
    } else if (sortMode === 'ewar_bpa') {
      title = year + ' NHL Draft Board \u2014 By 7-Yr eWAR' + filterSuffix;
      subtitle = 'Top ' + displayCount + ' by Projected 7-Year NHL eWAR';
    } else if (sortMode === 'surplus_ewar') {
      title = year + ' NHL Draft Value Picks' + filterSuffix;
      subtitle = 'Top ' + displayCount + ' by Surplus Value Over Projected Pick';
    } else if (sortMode === 'risers_30d') {
      title = year + ' NHL Draft 30-Day Risers' + filterSuffix;
      subtitle = 'Top ' + displayCount + ' Largest 30-Day Rank Gains';
    }

    const fmtDate = formatSyncDate(opts.updatedAt);

    return {
      year: year,
      role: role,
      sortMode: sortMode,
      league: league,
      posFilter: posFilter,
      minEq: minEq,
      topRows: topRows,
      displayCount: displayCount,
      totalPoolCount: totalPoolCount,
      hasActualPicks: hasActualPicks,
      isSurplusMode: isSurplusMode,
      isGoalieOnly: isGoalieOnly,
      title: title,
      subtitle: subtitle,
      fmtDate: fmtDate
    };
  }

  function buildDraftBoardCardSvg(rows, meta) {
    const safeRows = Array.isArray(rows) ? rows : [];
    const info = buildBoardMetaSummary(safeRows, meta);
    const topRows = info.topRows;
    const fontStack = "'Assistant', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

    const parts = [];
    parts.push(
      '<svg id="draft_board_card_svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900" style="display:block; background:#FFFFFF; font-family:' + escXml(fontStack) + ';">'
    );

    // Pure white canvas
    parts.push('<rect x="0" y="0" width="1600" height="900" fill="#FFFFFF" />');

    // --- FULL-BLEED #00747A TEAL HEADER (matches DV logo seamlessly) ---
    parts.push('<rect x="0" y="0" width="1600" height="104" fill="#00747A" />');

    // Borderless white DV hockey-net monogram directly on the teal header
    parts.push(buildDvLogoSvg(36, 22, 60));

    // Title & Subtitle (clean Title Case, zero dashboard clutter)
    const titleSize = info.title.length > 48 ? 27 : (info.title.length > 40 ? 29.5 : 32);
    parts.push(
      '<text x="126" y="41" fill="#FFFFFF" font-size="' + titleSize + '" font-weight="700" dominant-baseline="central">' + escXml(info.title) + '</text>'
    );
    parts.push(
      '<text x="126" y="73" fill="#D6ECEE" font-size="16" font-weight="400" dominant-baseline="central">' + escXml(info.subtitle) + '</text>'
    );

    // Right header date only
    if (info.fmtDate) {
      parts.push(
        '<text x="1564" y="58" fill="#D6ECEE" font-size="15" font-weight="600" text-anchor="end" dominant-baseline="central">Updated ' + escXml(info.fmtDate) + '</text>'
      );
    }

    // --- TWO BORDERLESS R gt-STYLE TABLES ---
    const hdrY = 124;
    const hdrH = 34;
    const hdrCy = hdrY + hdrH / 2; // 141
    const ruleTopY = hdrY + hdrH; // 158
    const rowH = 42.5;
    const maxTableBottomY = ruleTopY + 16 * rowH; // 838
    const tableW = 742;

    const showAct = info.hasActualPicks && info.sortMode === 'market_pick';
    const showPick = !info.isGoalieOnly && (info.sortMode === 'ewar_bpa' || info.sortMode === 'surplus_ewar');
    const col1Hdr = showAct ? '# / Act' : (showPick ? '# / Pick' : '#');
    const col1Anchor = (showAct || showPick) ? 'start' : 'end';
    const col1HdrX = (showAct || showPick) ? 8 : 24;
    const valueHdr = info.isSurplusMode ? 'Surplus' : '7-Yr eWAR';

    // Shared bar scale across all displayed rows so both halves share one axis
    const barVals = topRows.map(function (d) {
      return info.isSurplusMode ? num(d.surplus_7yr_ewar, 0) : num(d.proj_7yr_ewar, 0);
    });
    const minBarVal = barVals.length > 0 ? Math.min.apply(null, barVals) : 0;
    const maxBarVal = barVals.length > 0 ? Math.max.apply(null, barVals) : 0;
    const useDiverging = info.isSurplusMode || minBarVal < 0;

    const barX0 = 506;
    const barMaxW = 88;
    let zeroLocalX = barX0;
    let posScaleDen = Math.max(8, maxBarVal * 1.05);
    let minBound = 0;
    let maxBound = posScaleDen;

    if (useDiverging) {
      minBound = Math.min(0, minBarVal * 1.08);
      maxBound = Math.max(0.5, maxBarVal * 1.08);
      const span = Math.max(maxBound - minBound, 0.5);
      zeroLocalX = barX0 + ((-minBound) / span) * barMaxW;
    }

    const leftRows = topRows.slice(0, 16);
    const rightRows = topRows.slice(16, 32);

    // Subtle vertical divider between left and right halves (only when both halves have rows)
    if (rightRows.length > 0) {
      const divBottomY = ruleTopY + Math.max(leftRows.length, rightRows.length) * rowH;
      parts.push('<line x1="800" y1="126" x2="800" y2="' + divBottomY.toFixed(1) + '" stroke="#E2E8F0" stroke-width="1" />');
    }

    const tableSpecs = [
      { x: 36, rows: leftRows, startRank: 1 },
      { x: 822, rows: rightRows, startRank: 17 }
    ];

    tableSpecs.forEach(function (spec) {
      const tx = spec.x;

      // Column headers directly on white canvas
      parts.push('<text x="' + (tx + col1HdrX) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" text-anchor="' + col1Anchor + '" dominant-baseline="central">' + escXml(col1Hdr) + '</text>');
      parts.push('<text x="' + (tx + 68) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" dominant-baseline="central">Player</text>');
      parts.push('<text x="' + (tx + 297) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" text-anchor="middle" dominant-baseline="central">Pos</text>');
      parts.push('<text x="' + (tx + 320) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" dominant-baseline="central">League</text>');
      parts.push('<text x="' + (tx + 438) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" text-anchor="end" dominant-baseline="central">NHL%</text>');
      parts.push('<text x="' + (tx + 458) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" dominant-baseline="central">' + escXml(valueHdr) + '</text>');
      parts.push('<text x="' + (tx + 610) + '" y="' + hdrCy + '" fill="#475569" font-size="12" font-weight="700" letter-spacing="0.3" dominant-baseline="central">Projected Role</text>');

      // Crisp gt header underline rule
      parts.push('<line x1="' + tx + '" y1="' + ruleTopY + '" x2="' + (tx + tableW) + '" y2="' + ruleTopY + '" stroke="#1E293B" stroke-width="2" />');

      if (spec.rows.length === 0) {
        const emptyMsg = spec.startRank === 1
          ? 'No prospects match the active filters.'
          : 'No additional prospects match the active filters.';
        parts.push(
          '<text x="' + (tx + tableW / 2) + '" y="' + (ruleTopY + 120) + '" fill="#64748B" font-size="14" font-weight="400" text-anchor="middle" dominant-baseline="central">' + escXml(emptyMsg) + '</text>'
        );
        return;
      }

      const tableBottomY = ruleTopY + spec.rows.length * rowH;

      spec.rows.forEach(function (d, idx) {
        const rank = spec.startRank + idx;
        const ryTop = ruleTopY + idx * rowH;
        const ry = ryTop + rowH / 2;
        const rowFill = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';

        parts.push('<rect x="' + tx + '" y="' + ryTop.toFixed(1) + '" width="' + tableW + '" height="' + rowH.toFixed(1) + '" fill="' + rowFill + '" />');

        if (idx < spec.rows.length - 1) {
          parts.push('<line x1="' + tx + '" y1="' + (ryTop + rowH).toFixed(1) + '" x2="' + (tx + tableW) + '" y2="' + (ryTop + rowH).toFixed(1) + '" stroke="#E5E7EB" stroke-width="0.9" />');
        }

        // 1. Rank & inline movement / pick / actual
        parts.push(
          '<text x="' + (tx + 24) + '" y="' + ry.toFixed(1) + '" fill="#0F172A" font-size="14.5" font-weight="700" text-anchor="end" dominant-baseline="central">' + rank + '</text>'
        );

        let subTxt = '';
        let subCol = '#64748B';
        if (showAct) {
          const actPick = parseInt(d.actual_draft_pick || 0, 10);
          if (actPick > 0) {
            subTxt = '#' + actPick;
            subCol = '#0284C7';
          }
        } else if (showPick) {
          const pk = Math.max(1, Math.round(num(d.expected_pick, 224)));
          subTxt = '#' + pk;
          subCol = '#64748B';
        } else {
          const delta = parseInt(d.pick_delta || 0, 10);
          if (delta >= 1) {
            subTxt = '\u25B2' + delta;
            subCol = '#0D7A5F';
          } else if (delta <= -1) {
            subTxt = '\u25BC' + Math.abs(delta);
            subCol = '#C43E3E';
          }
        }
        if (subTxt) {
          parts.push(
            '<text x="' + (tx + 30) + '" y="' + (ry + 0.3).toFixed(1) + '" fill="' + subCol + '" font-size="11" font-weight="600" dominant-baseline="central">' + escXml(subTxt) + '</text>'
          );
        }

        // 2. Player Name + optional muted plain-text D+N
        const rawName = String(d.display_name || d.player_name || 'Prospect').trim();
        const reLvl = parseInt(d.re_entry_level || 0, 10);
        const hasRe = reLvl > 0;
        const nmDisp = truncateName(rawName, hasRe ? 22 : 26);
        const nmFont = nmDisp.length > 20 ? 13.5 : 14.5;
        parts.push(
          '<text x="' + (tx + 68) + '" y="' + ry.toFixed(1) + '" fill="#0F172A" font-size="' + nmFont + '" font-weight="700" dominant-baseline="central">' + escXml(nmDisp) + '</text>'
        );
        if (hasRe) {
          parts.push(
            '<text x="' + (tx + 272) + '" y="' + (ry + 0.3).toFixed(1) + '" fill="#9A6700" font-size="11" font-weight="600" text-anchor="end" dominant-baseline="central">D+' + reLvl + '</text>'
          );
        }

        // 3. Position (plain text, no pill)
        const isGk = String(d.role_type || '').toLowerCase() === 'goalie';
        const posStr = isGk ? 'G' : (String(d.position_granular || d.position_group || 'F').toUpperCase() || 'F');
        parts.push(
          '<text x="' + (tx + 297) + '" y="' + ry.toFixed(1) + '" fill="' + (isGk ? '#00747A' : '#475569') + '" font-size="13" font-weight="' + (isGk ? 700 : 600) + '" text-anchor="middle" dominant-baseline="central">' + escXml(posStr) + '</text>'
        );

        // 4. League (plain text)
        const lgDisp = formatCompactLeague(d.league);
        parts.push(
          '<text x="' + (tx + 320) + '" y="' + ry.toFixed(1) + '" fill="#475569" font-size="13" font-weight="500" dominant-baseline="central">' + escXml(lgDisp) + '</text>'
        );

        // 5. NHL% (single clean probability)
        const p20 = Math.round(num(d.p_nhl_20gp, 0));
        parts.push(
          '<text x="' + (tx + 438) + '" y="' + ry.toFixed(1) + '" fill="#1E293B" font-size="14" font-weight="600" text-anchor="end" dominant-baseline="central">' + p20 + '%</text>'
        );

        // 6. 7-Yr eWAR / Surplus numeric + flat ggplot2/gtExtras bar
        const val = info.isSurplusMode ? num(d.surplus_7yr_ewar, 0) : num(d.proj_7yr_ewar, 0);
        const valStr = (val >= 0 ? '+' : '') + val.toFixed(1);
        const valCol = info.isSurplusMode
          ? (val >= 0 ? '#00747A' : '#C43E3E')
          : '#0F172A';
        parts.push(
          '<text x="' + (tx + 498) + '" y="' + ry.toFixed(1) + '" fill="' + valCol + '" font-size="14" font-weight="700" text-anchor="end" dominant-baseline="central">' + escXml(valStr) + '</text>'
        );

        const barH = 12;
        const barTop = ry - barH / 2;
        if (useDiverging) {
          const span = Math.max(maxBound - minBound, 0.5);
          if (val >= 0) {
            const w = val > 0 ? Math.max(1.5, (val / span) * barMaxW) : 0;
            if (w > 0) {
              parts.push('<rect x="' + (tx + zeroLocalX).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#00747A" />');
            }
          } else {
            const w = Math.max(1.5, ((-val) / span) * barMaxW);
            parts.push('<rect x="' + (tx + zeroLocalX - w).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#C43E3E" />');
          }
        } else if (val > 0) {
          const w = Math.max(2, (val / posScaleDen) * barMaxW);
          parts.push('<rect x="' + (tx + zeroLocalX).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#00747A" />');
        }

        // 7. Projected Role (plain text, subtle color hierarchy, no pill)
        const roleInfo = formatCompactRoleTier(d.nhl_projection_tier, d.role_type, d.position_group);
        parts.push(
          '<text x="' + (tx + 610) + '" y="' + ry.toFixed(1) + '" fill="' + roleInfo.fg + '" font-size="13" font-weight="' + roleInfo.weight + '" dominant-baseline="central">' + escXml(roleInfo.label) + '</text>'
        );
      });

      // Continuous vertical zero baseline running down the bar column
      parts.push(
        '<line x1="' + (tx + zeroLocalX).toFixed(1) + '" y1="' + ruleTopY + '" x2="' + (tx + zeroLocalX).toFixed(1) + '" y2="' + tableBottomY.toFixed(1) + '" stroke="' + (useDiverging ? '#64748B' : '#94A3B8') + '" stroke-width="1" />'
      );

      // Crisp gt closing bottom rule
      parts.push(
        '<line x1="' + tx + '" y1="' + tableBottomY.toFixed(1) + '" x2="' + (tx + tableW) + '" y2="' + tableBottomY.toFixed(1) + '" stroke="#334155" stroke-width="1.5" />'
      );
    });

    // --- MINIMAL R-STYLE CAPTION FOOTER ---
    let captionTxt = '7-Yr eWAR: projected Wins Above Replacement over first 7 NHL seasons.  \u25B2/\u25BC: 30-day rank change.';
    if (info.isGoalieOnly) {
      captionTxt = '7-Yr eWAR: projected Wins Above Replacement over first 7 NHL seasons.';
    } else if (showAct) {
      captionTxt = 'Act: actual NHL draft pick.  7-Yr eWAR: pre-draft projected Wins Above Replacement (first 7 NHL seasons).';
    } else if (info.sortMode === 'ewar_bpa') {
      captionTxt = 'Pick: projected draft slot.  7-Yr eWAR: projected Wins Above Replacement (first 7 NHL seasons).';
    } else if (info.sortMode === 'surplus_ewar') {
      captionTxt = 'Pick: projected draft slot.  Surplus: projected 7-year eWAR above expected pick value.';
    } else if (info.sortMode === 'risers_30d') {
      captionTxt = '\u25B2: 30-day projected pick gain.  7-Yr eWAR: projected Wins Above Replacement (first 7 NHL seasons).';
    }

    parts.push(
      '<text x="36" y="869" fill="#64748B" font-size="12.5" font-weight="400" dominant-baseline="central">' + escXml(captionTxt) + '</text>'
    );
    parts.push(
      '<text x="1564" y="869" fill="#00747A" font-size="13.5" font-weight="700" text-anchor="end" dominant-baseline="central">dispellingvoodoo.com/nhl-draft</text>'
    );

    parts.push('</svg>');
    return parts.join('');
  }

  function buildPositionalTopLists(allRows, options) {
    const opts = options || {};
    const cohortYr = opts.year !== undefined && opts.year !== null && opts.year !== ''
      ? parseInt(opts.year, 10)
      : null;
    const league = String(opts.league || 'ALL').toUpperCase();
    const limit = Math.max(1, Math.min(30, parseInt(opts.limit || 15, 10) || 15));

    const scoped = (Array.isArray(allRows) ? allRows : []).filter(function (d) {
      if (!d) return false;
      if (cohortYr !== null && !Number.isNaN(cohortYr) && Number(d.draft_cohort_year) !== cohortYr) return false;
      if (league !== 'ALL' && String(d.league || '').toUpperCase() !== league) return false;
      return true;
    });

    const ewarSort = function (a, b) {
      return (num(b.proj_7yr_ewar, 0) - num(a.proj_7yr_ewar, 0))
        || (num(a.expected_pick, 999) - num(b.expected_pick, 999))
        || (num(b.draft_equity_score, 0) - num(a.draft_equity_score, 0))
        || (num(b.p_drafted, 0) - num(a.p_drafted, 0));
    };

    const forwards = scoped.filter(function (d) {
      return String(d.role_type || '').toLowerCase() === 'skater' && String(d.position_group || '').toUpperCase() === 'F';
    }).sort(ewarSort).slice(0, limit);

    const defensemen = scoped.filter(function (d) {
      return String(d.role_type || '').toLowerCase() === 'skater' && String(d.position_group || '').toUpperCase() === 'D';
    }).sort(ewarSort).slice(0, limit);

    const goaltenders = scoped.filter(function (d) {
      return String(d.role_type || '').toLowerCase() === 'goalie';
    }).sort(ewarSort).slice(0, limit);

    return {
      forwards: forwards,
      defensemen: defensemen,
      goaltenders: goaltenders,
      limit: limit
    };
  }

  function buildPositionalEwarCardSvg(groups, meta) {
    const safeGroups = groups || {};
    const forwards = Array.isArray(safeGroups.forwards) ? safeGroups.forwards : [];
    const defensemen = Array.isArray(safeGroups.defensemen) ? safeGroups.defensemen : [];
    const goaltenders = Array.isArray(safeGroups.goaltenders) ? safeGroups.goaltenders : [];
    const allShown = forwards.concat(defensemen, goaltenders);

    const opts = meta || {};
    const year = parseInt(opts.year || (allShown[0] && allShown[0].draft_cohort_year) || 2027, 10);
    const league = String(opts.league || 'ALL').toUpperCase();
    const limit = Math.max(1, parseInt(opts.limit || safeGroups.limit || 15, 10) || 15);
    const fmtDate = formatSyncDate(opts.updatedAt);
    const hasActualPicks = allShown.some(function (d) { return num(d.actual_draft_pick, 0) > 0; });
    const fontStack = "'Assistant', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

    const lgTag = league !== 'ALL' ? ' (' + formatCompactLeague(league) + ')' : '';
    const title = year + ' NHL Draft: Top ' + limit + ' by Position' + lgTag;
    const subtitle = 'Forwards, Defensemen, and Goaltenders Ranked by Projected 7-Year eWAR';

    const parts = [];
    parts.push(
      '<svg id="positional_board_card_svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900" style="display:block; background:#FFFFFF; font-family:' + escXml(fontStack) + ';">'
    );

    // Pure white canvas
    parts.push('<rect x="0" y="0" width="1600" height="900" fill="#FFFFFF" />');

    // Full-bleed #00747A teal header matching Top 32 graphic
    parts.push('<rect x="0" y="0" width="1600" height="104" fill="#00747A" />');
    parts.push(buildDvLogoSvg(36, 22, 60));

    const titleSize = title.length > 48 ? 27 : (title.length > 40 ? 29.5 : 32);
    parts.push(
      '<text x="126" y="41" fill="#FFFFFF" font-size="' + titleSize + '" font-weight="700" dominant-baseline="central">' + escXml(title) + '</text>'
    );
    parts.push(
      '<text x="126" y="73" fill="#D6ECEE" font-size="16" font-weight="400" dominant-baseline="central">' + escXml(subtitle) + '</text>'
    );
    if (fmtDate) {
      parts.push(
        '<text x="1564" y="58" fill="#D6ECEE" font-size="15" font-weight="600" text-anchor="end" dominant-baseline="central">Updated ' + escXml(fmtDate) + '</text>'
      );
    }

    // Shared global eWAR bar scale across all 3 panels
    const barVals = allShown.map(function (d) { return num(d.proj_7yr_ewar, 0); });
    const minBarVal = barVals.length > 0 ? Math.min.apply(null, barVals) : 0;
    const maxBarVal = barVals.length > 0 ? Math.max.apply(null, barVals) : 0;
    const useDiverging = minBarVal < 0;

    const barX0 = 428;
    const barMaxW = 62;
    let zeroLocalX = barX0;
    let posScaleDen = Math.max(8, maxBarVal * 1.05);
    let minBound = 0;
    let maxBound = posScaleDen;
    if (useDiverging) {
      minBound = Math.min(0, minBarVal * 1.08);
      maxBound = Math.max(0.5, maxBarVal * 1.08);
      const span = Math.max(maxBound - minBound, 0.5);
      zeroLocalX = barX0 + ((-minBound) / span) * barMaxW;
    }

    const panelW = 492;
    const hdrY = 152;
    const hdrH = 30;
    const hdrCy = hdrY + hdrH / 2; // 167
    const ruleTopY = hdrY + hdrH; // 182
    const maxRowsCount = Math.max(forwards.length, defensemen.length, goaltenders.length);
    const rowH = limit > 15 ? (660 / limit) : 44.0;
    const divBottomY = ruleTopY + Math.max(1, maxRowsCount) * rowH;

    // Subtle vertical gutter hairlines between panels
    if (defensemen.length > 0 || goaltenders.length > 0) {
      parts.push('<line x1="539" y1="128" x2="539" y2="' + divBottomY.toFixed(1) + '" stroke="#E2E8F0" stroke-width="1" />');
    }
    if (goaltenders.length > 0 || defensemen.length > 0) {
      parts.push('<line x1="1061" y1="128" x2="1061" y2="' + divBottomY.toFixed(1) + '" stroke="#E2E8F0" stroke-width="1" />');
    }

    const col4Hdr = hasActualPicks ? 'Act' : 'Pick';
    const panels = [
      { x: 32, title: 'Forwards', rows: forwards },
      { x: 554, title: 'Defensemen', rows: defensemen },
      { x: 1076, title: 'Goaltenders', rows: goaltenders }
    ];

    panels.forEach(function (panel) {
      const px = panel.x;

      // Section label
      parts.push(
        '<text x="' + px + '" y="136" fill="#00747A" font-size="17" font-weight="700" dominant-baseline="central">' + escXml(panel.title) + '</text>'
      );

      // Column headers
      parts.push('<text x="' + (px + 20) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" text-anchor="end" dominant-baseline="central">#</text>');
      parts.push('<text x="' + (px + 30) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" dominant-baseline="central">Player</text>');
      parts.push('<text x="' + (px + 234) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" dominant-baseline="central">League</text>');
      parts.push('<text x="' + (px + 326) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" text-anchor="end" dominant-baseline="central">' + escXml(col4Hdr) + '</text>');
      parts.push('<text x="' + (px + 372) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" text-anchor="end" dominant-baseline="central">NHL%</text>');
      parts.push('<text x="' + (px + 384) + '" y="' + hdrCy + '" fill="#475569" font-size="11.5" font-weight="700" letter-spacing="0.25" dominant-baseline="central">7-Yr eWAR</text>');

      // Crisp gt header underline rule
      parts.push('<line x1="' + px + '" y1="' + ruleTopY + '" x2="' + (px + panelW) + '" y2="' + ruleTopY + '" stroke="#1E293B" stroke-width="2" />');

      if (panel.rows.length === 0) {
        parts.push(
          '<text x="' + (px + panelW / 2) + '" y="260" fill="#64748B" font-size="13.5" font-weight="400" text-anchor="middle" dominant-baseline="central">No matching prospects.</text>'
        );
        return;
      }

      const tableBottomY = ruleTopY + panel.rows.length * rowH;

      panel.rows.forEach(function (d, idx) {
        const rank = idx + 1;
        const ryTop = ruleTopY + idx * rowH;
        const ry = ryTop + rowH / 2;
        const rowFill = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';

        parts.push('<rect x="' + px + '" y="' + ryTop.toFixed(1) + '" width="' + panelW + '" height="' + rowH.toFixed(1) + '" fill="' + rowFill + '" />');
        if (idx < panel.rows.length - 1) {
          parts.push('<line x1="' + px + '" y1="' + (ryTop + rowH).toFixed(1) + '" x2="' + (px + panelW) + '" y2="' + (ryTop + rowH).toFixed(1) + '" stroke="#E5E7EB" stroke-width="0.9" />');
        }

        // 1. Rank
        parts.push(
          '<text x="' + (px + 20) + '" y="' + ry.toFixed(1) + '" fill="#0F172A" font-size="14" font-weight="700" text-anchor="end" dominant-baseline="central">' + rank + '</text>'
        );

        // 2. Player name + optional plain-text D+N
        const rawName = String(d.display_name || d.player_name || 'Prospect').trim();
        const reLvl = parseInt(d.re_entry_level || 0, 10);
        const hasRe = reLvl > 0;
        const nmDisp = truncateName(rawName, hasRe ? 21 : 25);
        let nmFont = 14;
        if (hasRe) {
          nmFont = nmDisp.length > 20 ? 12.2 : (nmDisp.length > 17 ? 13 : 14);
        } else if (nmDisp.length > 20) {
          nmFont = 13;
        }
        parts.push(
          '<text x="' + (px + 30) + '" y="' + ry.toFixed(1) + '" fill="#0F172A" font-size="' + nmFont + '" font-weight="700" dominant-baseline="central">' + escXml(nmDisp) + '</text>'
        );
        if (hasRe) {
          parts.push(
            '<text x="' + (px + 224) + '" y="' + (ry + 0.3).toFixed(1) + '" fill="#9A6700" font-size="10.5" font-weight="600" text-anchor="end" dominant-baseline="central">D+' + reLvl + '</text>'
          );
        }

        // 3. League
        parts.push(
          '<text x="' + (px + 234) + '" y="' + ry.toFixed(1) + '" fill="#475569" font-size="12.5" font-weight="500" dominant-baseline="central">' + escXml(formatCompactLeague(d.league)) + '</text>'
        );

        // 4. Pick or Actual Pick
        let pkTxt = '';
        let pkCol = '#64748B';
        if (hasActualPicks) {
          const actPick = parseInt(d.actual_draft_pick || 0, 10);
          if (actPick > 0) {
            pkTxt = '#' + actPick;
            pkCol = '#0284C7';
          } else {
            pkTxt = '\u2013';
            pkCol = '#94A3B8';
          }
        } else {
          pkTxt = '#' + Math.max(1, Math.round(num(d.expected_pick, 224)));
          pkCol = '#64748B';
        }
        parts.push(
          '<text x="' + (px + 326) + '" y="' + ry.toFixed(1) + '" fill="' + pkCol + '" font-size="12.5" font-weight="600" text-anchor="end" dominant-baseline="central">' + escXml(pkTxt) + '</text>'
        );

        // 5. NHL%
        const p20 = Math.round(num(d.p_nhl_20gp, 0));
        parts.push(
          '<text x="' + (px + 372) + '" y="' + ry.toFixed(1) + '" fill="#1E293B" font-size="13" font-weight="600" text-anchor="end" dominant-baseline="central">' + p20 + '%</text>'
        );

        // 6. 7-Yr eWAR value + flat shared-scale bar
        const val = num(d.proj_7yr_ewar, 0);
        const valStr = (val >= 0 ? '+' : '') + val.toFixed(1);
        parts.push(
          '<text x="' + (px + 420) + '" y="' + ry.toFixed(1) + '" fill="#0F172A" font-size="13.5" font-weight="700" text-anchor="end" dominant-baseline="central">' + escXml(valStr) + '</text>'
        );

        const barH = 12;
        const barTop = ry - barH / 2;
        if (useDiverging) {
          const span = Math.max(maxBound - minBound, 0.5);
          if (val >= 0) {
            const w = val > 0 ? Math.max(1.5, (val / span) * barMaxW) : 0;
            if (w > 0) {
              parts.push('<rect x="' + (px + zeroLocalX).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#00747A" />');
            }
          } else {
            const w = Math.max(1.5, ((-val) / span) * barMaxW);
            parts.push('<rect x="' + (px + zeroLocalX - w).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#C43E3E" />');
          }
        } else if (val > 0) {
          const w = Math.max(2, (val / posScaleDen) * barMaxW);
          parts.push('<rect x="' + (px + zeroLocalX).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="#00747A" />');
        }
      });

      // Vertical zero baseline
      parts.push(
        '<line x1="' + (px + zeroLocalX).toFixed(1) + '" y1="' + ruleTopY + '" x2="' + (px + zeroLocalX).toFixed(1) + '" y2="' + tableBottomY.toFixed(1) + '" stroke="' + (useDiverging ? '#64748B' : '#94A3B8') + '" stroke-width="1" />'
      );

      // Closing gt bottom rule
      parts.push(
        '<line x1="' + px + '" y1="' + tableBottomY.toFixed(1) + '" x2="' + (px + panelW) + '" y2="' + tableBottomY.toFixed(1) + '" stroke="#334155" stroke-width="1.5" />'
      );
    });

    // Minimal footer
    const captionTxt = hasActualPicks
      ? 'Act: actual NHL draft pick.  7-Yr eWAR: pre-draft projected Wins Above Replacement (first 7 NHL seasons).'
      : 'Pick: projected draft slot.  7-Yr eWAR: projected Wins Above Replacement over first 7 NHL seasons.';
    parts.push(
      '<text x="32" y="871" fill="#64748B" font-size="12.5" font-weight="400" dominant-baseline="central">' + escXml(captionTxt) + '</text>'
    );
    parts.push(
      '<text x="1568" y="871" fill="#00747A" font-size="13.5" font-weight="700" text-anchor="end" dominant-baseline="central">dispellingvoodoo.com/nhl-draft</text>'
    );

    parts.push('</svg>');
    return parts.join('');
  }

  function buildPositionalExportFilename(meta) {
    const opts = meta || {};
    const year = parseInt(opts.year || 2027, 10) || 2027;
    const league = String(opts.league || 'ALL').toUpperCase();
    const limit = Math.max(1, parseInt(opts.limit || 15, 10) || 15);
    const slugParts = ['dv_nhl_draft_positions', String(year)];
    if (league !== 'ALL') slugParts.push(league.toLowerCase());
    slugParts.push('ewar', 'top' + limit);
    return slugParts.join('_').replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_') + '.png';
  }

  function buildBoardExportFilename(meta) {
    const opts = meta || {};
    const year = parseInt(opts.year || 2027, 10) || 2027;
    const role = String(opts.role || 'all').toLowerCase();
    const sortMode = String(opts.sortMode || opts.sort || 'market_pick').toLowerCase();
    const league = String(opts.league || 'ALL').toUpperCase();
    const pos = String(opts.pos || opts.posFilter || 'ALL').toUpperCase();
    const count = Math.min(num(opts.displayCount, 32) || 32, 32);

    const slugParts = ['dv_nhl_draft_board', String(year)];
    if (role !== 'all') slugParts.push(role);
    if (sortMode !== 'market_pick' && role !== 'goalie') slugParts.push(sortMode);
    if (league !== 'ALL') slugParts.push(league.toLowerCase());
    if (role === 'skater' && pos !== 'ALL') slugParts.push(pos.toLowerCase());
    slugParts.push('top' + count);

    return slugParts.join('_').replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_') + '.png';
  }

  return {
    CARD_LEAGUE_MAP: CARD_LEAGUE_MAP,
    unpackRows: unpackRows,
    filterAndSortBoardRows: filterAndSortBoardRows,
    formatCompactLeague: formatCompactLeague,
    formatCompactRoleTier: formatCompactRoleTier,
    equityColor: equityColor,
    formatSyncDate: formatSyncDate,
    buildBoardMetaSummary: buildBoardMetaSummary,
    buildDraftBoardCardSvg: buildDraftBoardCardSvg,
    buildBoardExportFilename: buildBoardExportFilename,
    buildPositionalTopLists: buildPositionalTopLists,
    buildPositionalEwarCardSvg: buildPositionalEwarCardSvg,
    buildPositionalExportFilename: buildPositionalExportFilename
  };
}));

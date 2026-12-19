#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const cardMod = require(path.join(REPO_ROOT, 'assets', 'js', 'draft_board_card.js'));

const BLUESKY_MAX_BYTES = 976 * 1024; // ~976 KiB (1,000,000 byte platform limit buffer)

function parseArgs(argv) {
  const opts = {
    mode: 'board',
    top: 15,
    year: null,
    role: 'all',
    sort: 'market_pick',
    league: 'ALL',
    pos: 'ALL',
    minEquity: 0,
    out: null,
    svg: null,
    scale: 2,
    browser: null,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    const eqIdx = arg.indexOf('=');
    const key = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const val = eqIdx >= 0 ? arg.slice(eqIdx + 1) : argv[i + 1];
    const consumeNext = eqIdx < 0;

    switch (key) {
      case '--mode':
        opts.mode = String(val || 'board').toLowerCase();
        if (consumeNext) i++;
        break;
      case '--top':
        opts.top = parseInt(val, 10);
        if (consumeNext) i++;
        break;
      case '--year':
        opts.year = parseInt(val, 10);
        if (consumeNext) i++;
        break;
      case '--role':
        opts.role = String(val || 'all').toLowerCase();
        if (consumeNext) i++;
        break;
      case '--sort':
        opts.sort = String(val || 'market_pick').toLowerCase();
        if (consumeNext) i++;
        break;
      case '--league':
        opts.league = String(val || 'ALL').toUpperCase();
        if (consumeNext) i++;
        break;
      case '--pos':
        opts.pos = String(val || 'ALL').toUpperCase();
        if (consumeNext) i++;
        break;
      case '--min-equity':
        opts.minEquity = Number(val || 0);
        if (consumeNext) i++;
        break;
      case '--out':
        opts.out = String(val || '');
        if (consumeNext) i++;
        break;
      case '--svg':
        opts.svg = String(val || '');
        if (consumeNext) i++;
        break;
      case '--scale':
        opts.scale = Number(val || 2);
        if (consumeNext) i++;
        break;
      case '--browser':
        opts.browser = String(val || '');
        if (consumeNext) i++;
        break;
      default:
        throw new Error(`Unknown option: ${arg}. Pass --help for usage.`);
    }
  }
  return opts;
}

function printHelp() {
  console.log([
    'Usage: node scripts/render_draft_board_graphic.mjs [options]',
    '',
    'Options:',
    '  --mode <board|positions>  Graphic layout (default: board)',
    '  --top <N>                 Rows per position in positions mode (default: 15)',
    '  --year <YYYY>             Draft cohort year (default: manifest active_cohort)',
    '  --role <pool>          all | skater | goalie (default: all)',
    '  --sort <mode>          market_pick | ewar_bpa | surplus_ewar | risers_30d (default: market_pick)',
    '  --league <CODE>        League filter code, e.g. OHL, WHL, SHL, ALL (default: ALL)',
    '  --pos <POS>            Position filter for skater role: ALL | F | D | C | LW | RW (default: ALL)',
    '  --min-equity <NUM>     Minimum Draft Equity score (default: 0)',
    '  --scale <NUM>          Device pixel ratio multiplier; 2 => 3200x1800 (default: 2)',
    '  --out <PATH>           Output PNG path (default: output/social/<generated-name>.png)',
    '  --svg <PATH>           Optional path to also write the raw SVG',
    '  --browser <PATH>       Explicit Chrome/Edge binary path',
    '  --help                 Show this help text'
  ].join('\n'));
}

function resolveDataDir() {
  const candidates = [
    path.join(REPO_ROOT, 'docs', 'assets', 'data'),
    path.join(REPO_ROOT, 'assets', 'data')
  ];
  const valid = [];
  for (const dir of candidates) {
    const mPath = path.join(dir, 'draft_projections_manifest.json');
    if (fs.existsSync(mPath)) {
      const stat = fs.statSync(mPath);
      let genTs = '';
      try {
        const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
        genTs = String(m.data_synced_at || m.generated_at || '');
      } catch (_) {}
      valid.push({ dir, mtimeMs: stat.mtimeMs, genTs });
    }
  }
  if (valid.length === 0) {
    throw new Error('Could not find draft_projections_manifest.json in docs/assets/data or assets/data.');
  }
  valid.sort((a, b) => {
    if (a.genTs && b.genTs && a.genTs !== b.genTs) return b.genTs.localeCompare(a.genTs);
    return b.mtimeMs - a.mtimeMs;
  });
  return valid[0].dir;
}

function resolveSyncDate(manifest) {
  if (!manifest) return '';
  if (manifest.data_synced_at) return String(manifest.data_synced_at).slice(0, 10);
  if (Array.isArray(manifest.sync_log) && manifest.sync_log.length > 0) {
    const tsVals = manifest.sync_log
      .filter((r) => Array.isArray(r) && r.length >= 8 && r[7])
      .map((r) => String(r[7]))
      .sort();
    if (tsVals.length > 0) return tsVals[tsVals.length - 1].slice(0, 10);
  }
  return manifest.generated_at ? String(manifest.generated_at).slice(0, 10) : '';
}

function findBrowser(explicitPath) {
  if (explicitPath) {
    if (!fs.existsSync(explicitPath)) {
      throw new Error(`Browser binary not found: ${explicitPath}`);
    }
    return explicitPath;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chrome or Edge executable found. Pass --browser <path>.');
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error(`Output file is not a valid PNG: ${filePath}`);
  }
  const chunkType = buf.toString('ascii', 12, 16);
  if (chunkType !== 'IHDR') {
    throw new Error(`Invalid PNG header chunk (${chunkType}): ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  if (!['board', 'positions'].includes(opts.mode)) {
    throw new Error(`Invalid --mode "${opts.mode}". Expected board or positions.`);
  }
  if (!Number.isFinite(opts.top) || opts.top < 1 || opts.top > 30) {
    throw new Error(`Invalid --top "${opts.top}". Expected an integer in [1, 30].`);
  }
  if (!['all', 'skater', 'goalie'].includes(opts.role)) {
    throw new Error(`Invalid --role "${opts.role}". Expected all, skater, or goalie.`);
  }
  if (!['market_pick', 'ewar_bpa', 'surplus_ewar', 'risers_30d'].includes(opts.sort)) {
    throw new Error(`Invalid --sort "${opts.sort}". Expected market_pick, ewar_bpa, surplus_ewar, or risers_30d.`);
  }
  if (!Number.isFinite(opts.scale) || opts.scale <= 0 || opts.scale > 4) {
    throw new Error(`Invalid --scale "${opts.scale}". Expected a number in (0, 4].`);
  }

  const dataDir = resolveDataDir();
  const manifestPath = path.join(dataDir, 'draft_projections_manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const cohortYr = opts.year && !Number.isNaN(opts.year)
    ? opts.year
    : parseInt(manifest.active_cohort || (Array.isArray(manifest.cohorts) ? manifest.cohorts[0] : 2027), 10);

  const shardPattern = String(manifest.shard_pattern || 'draft_projections_{year}.json');
  const shardPath = path.join(dataDir, shardPattern.replace('{year}', String(cohortYr)));
  if (!fs.existsSync(shardPath)) {
    throw new Error(`Cohort shard not found: ${shardPath}`);
  }

  const shardPayload = JSON.parse(fs.readFileSync(shardPath, 'utf8'));
  const allRows = cardMod.unpackRows(shardPayload, manifest.cols);
  const syncDate = resolveSyncDate(manifest);

  let svgStr;
  let outPng;
  let summaryRows;
  let shownCount;

  if (opts.mode === 'positions') {
    const groups = cardMod.buildPositionalTopLists(allRows, {
      year: cohortYr,
      league: opts.league,
      limit: opts.top
    });
    const totalShown = groups.forwards.length + groups.defensemen.length + groups.goaltenders.length;
    if (totalShown === 0) {
      throw new Error(`No prospects matched filters (mode=positions, year=${cohortYr}, league=${opts.league}).`);
    }
    const meta = {
      year: cohortYr,
      league: opts.league,
      limit: groups.limit,
      updatedAt: syncDate
    };
    svgStr = cardMod.buildPositionalEwarCardSvg(groups, meta);
    outPng = opts.out
      ? path.resolve(opts.out)
      : path.join(REPO_ROOT, 'output', 'social', cardMod.buildPositionalExportFilename(meta));
    summaryRows = `${groups.forwards.length}F/${groups.defensemen.length}D/${groups.goaltenders.length}G`;
    shownCount = totalShown;
  } else {
    const filteredRows = cardMod.filterAndSortBoardRows(allRows, {
      year: cohortYr,
      role: opts.role,
      sortMode: opts.sort,
      league: opts.league,
      pos: opts.pos,
      minEquity: opts.minEquity
    });

    if (filteredRows.length === 0) {
      throw new Error(`No prospects matched filters (year=${cohortYr}, role=${opts.role}, league=${opts.league}, pos=${opts.pos}, minEquity=${opts.minEquity}).`);
    }

    const meta = {
      year: cohortYr,
      role: opts.role,
      sortMode: opts.sort,
      league: opts.league,
      pos: opts.pos,
      minEquity: opts.minEquity,
      totalPoolCount: filteredRows.length,
      displayCount: Math.min(filteredRows.length, 32),
      updatedAt: syncDate
    };

    svgStr = cardMod.buildDraftBoardCardSvg(filteredRows, meta);
    outPng = opts.out
      ? path.resolve(opts.out)
      : path.join(REPO_ROOT, 'output', 'social', cardMod.buildBoardExportFilename(meta));
    summaryRows = String(filteredRows.length);
    shownCount = meta.displayCount;
  }

  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  if (opts.svg) {
    const outSvg = path.resolve(opts.svg);
    fs.mkdirSync(path.dirname(outSvg), { recursive: true });
    fs.writeFileSync(outSvg, svgStr, 'utf8');
    console.log(`[SVG] Wrote ${outSvg}`);
  }

  const browser = findBrowser(opts.browser);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dv-board-'));
  const profileDir = path.join(tmpDir, 'profile');
  fs.mkdirSync(profileDir, { recursive: true });
  const htmlPath = path.join(tmpDir, 'board.html');

  const html = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<style>',
    'html, body { margin: 0; padding: 0; width: 1600px; height: 900px; overflow: hidden; background: #FFFFFF; }',
    'svg { display: block; width: 1600px; height: 900px; }',
    '</style>',
    '</head>',
    '<body>',
    svgStr,
    '</body>',
    '</html>'
  ].join('\n');

  try {
    fs.writeFileSync(htmlPath, html, 'utf8');
    const fileUrl = pathToFileURL(htmlPath).href;
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-background-networking',
      `--user-data-dir=${profileDir}`,
      '--window-size=1600,900',
      `--force-device-scale-factor=${opts.scale}`,
      '--hide-scrollbars',
      `--screenshot=${outPng}`,
      fileUrl
    ];
    execFileSync(browser, args, { stdio: ['ignore', 'pipe', 'pipe'] });

    if (!fs.existsSync(outPng)) {
      throw new Error(`Browser exited without writing PNG to ${outPng}`);
    }

    const info = readPngDimensions(outPng);
    const expW = Math.round(1600 * opts.scale);
    const expH = Math.round(900 * opts.scale);
    const kb = (info.bytes / 1024).toFixed(1);
    console.log(`[PNG] ${outPng}`);
    console.log(`[INFO] mode=${opts.mode} | data=${path.relative(REPO_ROOT, dataDir) || '.'} | year=${cohortYr} | rows=${summaryRows} (shown=${shownCount}) | sync=${syncDate}`);
    console.log(`[INFO] dims=${info.width}x${info.height} (expected ${expW}x${expH}) | size=${kb} KB (${info.bytes} bytes)`);

    if (info.width !== expW || info.height !== expH) {
      throw new Error(`Dimension mismatch: got ${info.width}x${info.height}, expected ${expW}x${expH}`);
    }
    if (info.bytes > BLUESKY_MAX_BYTES) {
      console.warn(`[WARN] File size ${kb} KB exceeds Bluesky 976 KB lossless limit (${BLUESKY_MAX_BYTES} bytes).`);
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_) {}
  }
}

try {
  main();
} catch (err) {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
}

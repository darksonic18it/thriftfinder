import { check, sleep } from 'k6';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';

// ==========================================
// CONFIGURATION
// ==========================================

const BASE = (__ENV.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = __ENV.SUPABASE_KEY || '';

const VUS = Number(__ENV.VUS || 25);
const DURATION = __ENV.DURATION || '90s';

const headers = {
  apikey: KEY,
  'Content-Type': 'application/json',
};

if (KEY.startsWith('eyJ')) {
  headers.Authorization = `Bearer ${KEY}`;
}

// ==========================================
// CUSTOM METRICS (3 endpoints)
// ==========================================

const endpoints = ['browse', 'search', 'detail'];

const endpointMetrics = {};

for (const name of endpoints) {
  endpointMetrics[name] = {
    duration: new Trend(`${name}_duration`, true),
    requests: new Counter(`${name}_requests`),
    failures: new Counter(`${name}_failures`),
  };
}

// ==========================================
// K6 OPTIONS
// ==========================================

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: VUS },
        { duration: DURATION, target: VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '0s',
    },
  },

  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],

    browse_duration: ['p(95)<2000'],
    search_duration: ['p(95)<2000'],
    detail_duration: ['p(95)<2000'],
  },
};

// ==========================================
// HELPERS
// ==========================================

const NO_FILTERS = {
  p_search: null,
  p_category: null,
  p_condition: null,
  p_min_price: null,
  p_max_price: null,
};

const TERMS = ['shirt', 'shoes', 'bag', 'jacket', 'dress'];

function think() {
  sleep(1 + Math.random() * 2);
}

function recordEndpoint(name, res) {
  const metrics = endpointMetrics[name];
  if (!metrics) return;

  metrics.duration.add(res.timings.duration);
  metrics.requests.add(1);

  if (res.status < 200 || res.status >= 300) {
    metrics.failures.add(1);
  }
}

function logFailure(name, res) {
  if (res.status >= 200 && res.status < 300) return;

  console.error(
    `[FAILED: ${name}] ` +
      `HTTP ${res.status} | ` +
      `Error: ${res.error || 'none'} | ` +
      `Response: ${String(res.body || '').slice(0, 500)}`
  );
}

function rpc(name, body, tag) {
  const res = http.post(
    `${BASE}/rest/v1/rpc/${name}`,
    JSON.stringify(body),
    {
      headers,
      tags: { name: tag },
      timeout: '30s',
    }
  );

  recordEndpoint(tag, res);
  logFailure(tag, res);

  return res;
}

// ==========================================
// SETUP
// ==========================================

export function setup() {
  if (!BASE || !KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_KEY.');
  }

  if (!BASE.startsWith('https://')) {
    throw new Error('SUPABASE_URL must start with https://');
  }

  if (!Number.isInteger(VUS) || VUS < 1) {
    throw new Error('VUS must be a positive integer.');
  }

  console.log('');
  console.log('========== THRIFTFINDER LOAD TEST ==========');
  console.log(`Supabase URL: ${BASE}`);
  console.log(`Concurrent users: ${VUS}`);
  console.log(`Hold duration: ${DURATION}`);
  console.log('Endpoints: browse, search, detail');
  console.log('============================================');
  console.log('');

  const res = http.post(
    `${BASE}/rest/v1/rpc/browse_listings`,
    JSON.stringify({ ...NO_FILTERS, p_limit: 50, p_offset: 0 }),
    { headers, tags: { name: 'setup' }, timeout: '30s' }
  );

  if (res.status !== 200) {
    throw new Error(
      `Setup failed: HTTP ${res.status}: ` +
        String(res.body || '').slice(0, 1000)
    );
  }

  let rows;

  try {
    rows = res.json();
  } catch (e) {
    throw new Error('Setup failed: Invalid JSON response.');
  }

  if (!Array.isArray(rows)) {
    throw new Error('Setup failed: browse_listings did not return an array.');
  }

  const ids = rows.map((row) => row.id || row.listing_id).filter(Boolean);

  if (ids.length === 0) {
    console.warn('WARNING: No listing IDs returned. Detail will not be tested.');
  }

  console.log(`Loaded ${ids.length} listing IDs.`);
  console.log('');

  // Warm-up searches (setup only, not measured)
  for (const term of TERMS) {
    http.post(
      `${BASE}/rest/v1/rpc/browse_listings`,
      JSON.stringify({ ...NO_FILTERS, p_search: term, p_limit: 12, p_offset: 0 }),
      { headers, tags: { name: 'setup' }, timeout: '30s' }
    );
  }

  return { ids };
}

// ==========================================
// USER JOURNEY: browse -> search -> detail
// ==========================================

export default function (data) {
  // BROWSE

  const browseRes = rpc(
    'browse_listings',
    { ...NO_FILTERS, p_limit: 12, p_offset: 0 },
    'browse'
  );

  check(browseRes, {
    'browse returned HTTP 200': (res) => res.status === 200,
  });

  think();

  // SEARCH

  const term = TERMS[Math.floor(Math.random() * TERMS.length)];

  const searchRes = rpc(
    'browse_listings',
    { ...NO_FILTERS, p_search: term, p_limit: 12, p_offset: 0 },
    'search'
  );

  check(searchRes, {
    'search returned HTTP 200': (res) => res.status === 200,
  });

  think();

  // DETAIL

  if (data.ids.length > 0) {
    const id = data.ids[Math.floor(Math.random() * data.ids.length)];

    const detailRes = rpc(
      'get_listing_detail',
      { p_listing_id: id },
      'detail'
    );

    check(detailRes, {
      'detail returned HTTP 200': (res) => res.status === 200,
    });

    think();
  }
}

// ==========================================
// SUMMARY
// ==========================================

function getValues(data, name) {
  const metric = data.metrics[name];
  if (!metric) return {};
  return metric.values || metric;
}

function ms(value) {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : 'n/a';
}

function percentage(value) {
  return `${(value * 100).toFixed(2)}%`;
}

export function handleSummary(data) {
  const duration = getValues(data, 'http_req_duration');
  const failed = getValues(data, 'http_req_failed');
  const requests = getValues(data, 'http_reqs');
  const checks = getValues(data, 'checks');
  const iterations = getValues(data, 'iterations');

  const failedPercent = (failed.rate || 0) * 100;

  const perEndpoint = endpoints
    .map((name) => {
      const d = getValues(data, `${name}_duration`);
      const r = getValues(data, `${name}_requests`);
      const f = getValues(data, `${name}_failures`);

      const count = r.count || 0;

      if (count === 0) {
        return `  ${name.padEnd(10)} NOT TESTED (0 requests)`;
      }

      const errorPercent = ((f.count || 0) / count) * 100;

      return (
        `  ${name.padEnd(10)} ` +
        `requests ${count} | ` +
        `avg ${ms(d.avg)} | ` +
        `p95 ${ms(d['p(95)'])} | ` +
        `max ${ms(d.max)} | ` +
        `errors ${errorPercent.toFixed(2)}%`
      );
    })
    .join('\n');

  const missedLines = [];

  for (const [name, metric] of Object.entries(data.metrics)) {
    for (const [expression, result] of Object.entries(metric.thresholds || {})) {
      const ok =
        typeof result === 'object' && result !== null
          ? result.ok
          : Boolean(result);

      if (!ok) {
        missedLines.push(`  X ${name}: ${expression}`);
      }
    }
  }

  const row =
    `| ${VUS} users | ` +
    `${ms(duration.min)}-${ms(duration.max)} ` +
    `(avg ${ms(duration.avg)}, p95 ${ms(duration['p(95)'])}) | ` +
    `errors ${failedPercent.toFixed(2)}%, ` +
    `${requests.count || 0} requests, ` +
    `${(requests.rate || 0).toFixed(1)} req/s |`;

  const summary = [
    '',
    '============================================',
    `THRIFTFINDER LOAD TEST: ${VUS} USERS`,
    `Hold duration: ${DURATION}`,
    '============================================',
    '',
    'GENERAL RESULTS:',
    `  Iterations: ${iterations.count || 0}`,
    `  Requests: ${requests.count || 0}`,
    `  Throughput: ${(requests.rate || 0).toFixed(2)} req/s`,
    `  Checks passed: ${percentage(checks.rate || 0)}`,
    `  Failed requests: ${failedPercent.toFixed(2)}%`,
    '',
    'RESPONSE TIME (ALL REQUESTS):',
    `  Minimum: ${ms(duration.min)}`,
    `  Average: ${ms(duration.avg)}`,
    `  Median: ${ms(duration.med)}`,
    `  P90: ${ms(duration['p(90)'])}`,
    `  P95: ${ms(duration['p(95)'])}`,
    `  Maximum: ${ms(duration.max)}`,
    '',
    'BY ENDPOINT:',
    perEndpoint,
    '',
    missedLines.length > 0
      ? 'THRESHOLDS MISSED:\n' + missedLines.join('\n')
      : 'ALL THRESHOLDS PASSED.',
    '',
    'BENCHMARK TABLE ROW:',
    row,
    '',
    '============================================',
    '',
  ].join('\n');

  return {
    stdout: summary,
    [`result-${VUS}.json`]: JSON.stringify(data, null, 2),
  };
}
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const TARGET = (__ENV.TARGET || 'http://127.0.0.1:8099').replace(/\/+$/, '');
const MODE = __ENV.MODE || 'local_stress';

export const serverErrorRate = new Rate('server_5xx_errors');
export const rateLimitedRate = new Rate('waf_or_app_429');
export const homeLatency = new Trend('home_duration_ms');
export const apiLatency = new Trend('api_duration_ms');

export const options = MODE === 'live_safe'
  ? {
      // Safe non-destructive live concurrency check: measures real production p50/p95/p99 and edge behavior cleanly
      scenarios: {
        live_steady: {
          executor: 'constant-arrival-rate',
          rate: 3,
          timeUnit: '1s',
          duration: '20s',
          preAllocatedVUs: 6,
          maxVUs: 12,
        },
      },
      thresholds: {
        server_5xx_errors: ['rate==0'],
        http_req_duration: ['p(95)<2000'],
      },
    }
  : {
      // Full Origin Stress Ramp on local/staging PHP server (10 -> 50 -> 100 VUs)
      stages: [
        { duration: '8s', target: 20 },
        { duration: '15s', target: 50 },
        { duration: '12s', target: 100 },
        { duration: '5s', target: 0 },
      ],
      thresholds: {
        server_5xx_errors: ['rate==0'],
        http_req_duration: ['p(95)<1200'],
      },
    };

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

export default function () {
  const routes = ['/', '/projects', '/blog', '/skills', '/experience', '/certifications', '/resume', '/faq', '/contact'];
  const path = routes[Math.floor(Math.random() * routes.length)];

  const r1 = http.get(`${TARGET}${path}`, { headers: BROWSER_HEADERS, timeout: '10s' });
  homeLatency.add(r1.timings.duration);
  serverErrorRate.add(r1.status >= 500);
  rateLimitedRate.add(r1.status === 429);
  check(r1, {
    'page status < 500': (r) => r.status < 500,
    'has security headers': (r) => Boolean(r.headers['X-Frame-Options'] || r.headers['x-frame-options']),
  });

  if (MODE !== 'live_safe') {
    const r2 = http.get(`${TARGET}/api/search?q=rag`, {
      headers: { ...BROWSER_HEADERS, Accept: 'application/json' },
      timeout: '10s',
    });
    apiLatency.add(r2.timings.duration);
    serverErrorRate.add(r2.status >= 500);
    rateLimitedRate.add(r2.status === 429);
    check(r2, {
      'search status < 500': (r) => r.status < 500,
    });
  }

  sleep(MODE === 'live_safe' ? 0.4 : 0.15);
}

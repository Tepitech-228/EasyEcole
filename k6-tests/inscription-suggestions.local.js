import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://[::1]:3000/api/v1';

export const options = {
  stages: [
    { duration: '5s', target: 1 },
    { duration: '10s', target: 5 },
    { duration: '5s', target: 5 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/api\/v1\/?$/i.test(BASE_URL)) {
    throw new Error('This test is restricted to a local /api/v1 URL.');
  }
}

export default function () {
  const response = http.post(
    `${BASE_URL}/auth/register/identifiant-suggestions`,
    JSON.stringify({
      nom: `Perf${__VU}x${__ITER}`,
      prenoms: `Test${__VU}`,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'registration_identifier_suggestions' },
    },
  );

  check(response, {
    'suggestion endpoint returns 200': (res) => res.status === 200,
    'suggestions are returned': (res) => {
      if (res.status !== 200) return false;
      try {
        return Array.isArray(res.json('suggestions'));
      } catch {
        return false;
      }
    },
  });

  sleep(0.5);
}

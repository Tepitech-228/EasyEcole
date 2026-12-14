import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://[::1]:3001/api/v1';
const RUN_ID = __ENV.RUN_ID || 'async';
const VUS = Number(__ENV.VUS || 25);

export const options = {
  discardResponseBodies: true,
  scenarios: {
    registration_burst: {
      executor: 'per-vu-iterations',
      vus: VUS,
      iterations: 1,
      maxDuration: '60s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  if (BASE_URL !== 'http://[::1]:3001/api/v1') {
    throw new Error('This test is restricted to the isolated local harness at [::1]:3001.');
  }
  if (!/^[a-z0-9]{1,12}$/i.test(RUN_ID)) {
    throw new Error('RUN_ID must contain only 1-12 alphanumeric characters.');
  }
  if (!Number.isInteger(VUS) || VUS < 1 || VUS > 25) {
    throw new Error('VUS must be an integer from 1 to 25 on this workstation.');
  }
}

export default function () {
  const suffix = `${RUN_ID.toLowerCase()}vu${__VU}`;
  const response = http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({
      nom: `Load${suffix}`,
      prenoms: 'Test',
      identifiant: `test.load${suffix}`,
      email: `perf-${suffix}@example.invalid`,
      motDePasse: 'SyntheticLoadTest2026!',
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'registration_create_synthetic_user' },
    },
  );

  check(response, {
    'registration returns 201': (res) => res.status === 201,
  });
}

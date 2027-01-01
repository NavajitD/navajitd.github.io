import { onRequest } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createHandler, APPS } from './handler.js';
import { createAgent, ASKING } from './agent.js';
import { createProviders, SECRETS } from './providers.js';

// Checking a token needs the project's name only, not a key to the project.
const auths = Object.fromEntries(APPS.map(projectId => [projectId, getAuth(initializeApp({ projectId }, projectId))]));

// Where the pages that call these are: the site, and a copy of it on a computer.
const PAGES = ['https://navajitd.github.io', /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export const healtheeLLM = onRequest({
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 120,
  maxInstances: 3, // each keeps its own count of a user's requests
  secrets: SECRETS,
  cors: PAGES,
}, createHandler({
  verify: (projectId, token) => auths[projectId].verifyIdToken(token),
  complete: createProviders(),
}));

export const khelaGharAgent = onRequest({
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 60,
  maxInstances: 1, // its limits are counts in memory
  secrets: SECRETS,
  cors: PAGES,
}, createAgent({ complete: createProviders(ASKING) }));

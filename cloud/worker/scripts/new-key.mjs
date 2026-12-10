#!/usr/bin/env node
// Prints one fresh random 32-byte key (base64) for STATE_KEY or ACCESS_KEY, meant to be piped straight into
// `npx wrangler secret put <NAME> --config wrangler.deploy.jsonc --env <env>` so the value is never typed, shown in a
// file or kept in shell history. Run once per key and per environment: every key must be different.
import { randomBytes } from 'node:crypto';

process.stdout.write(randomBytes(32).toString('base64'));

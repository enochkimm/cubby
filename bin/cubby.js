#!/usr/bin/env node

// Plain JavaScript on purpose. The rest of cubby is TypeScript that Node runs directly, which
// needs Node 22.18 or newer. This file has to load on an older Node so that it can say that
// clearly, where the TypeScript entry point would fail with a syntax error.
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`\n  cubby needs Node 22.18 or newer. This is Node ${process.versions.node}.\n  Get a current version from https://nodejs.org and run the command again.\n`);
  process.exit(1);
}

await import('../src/cli/main.ts');

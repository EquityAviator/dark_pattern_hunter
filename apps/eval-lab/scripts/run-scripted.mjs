// Bundles scripts/scripted-eval.ts with esbuild and runs it with the given arguments.
//   node apps/eval-lab/scripts/run-scripted.mjs --scenarios checkout-traps --vision
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dph-eval-'))

const page = await build({
	entryPoints: [path.join(here, 'snapshot-page.ts')],
	bundle: true,
	format: 'iife',
	platform: 'browser',
	write: false,
	logLevel: 'error',
})

// The agent package's LLM client imports its prompt as `*.md?raw`.
const raw = {
	name: 'raw',
	setup(b) {
		b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'raw' }))
		b.onLoad({ filter: /.*/, namespace: 'raw' }, (a) => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text' }))
	},
}

const outfile = path.join(tmp, 'scripted-eval.mjs')
await build({
	entryPoints: [path.join(here, 'scripted-eval.ts')],
	bundle: true,
	format: 'esm',
	platform: 'node',
	outfile,
	logLevel: 'error',
	plugins: [raw],
	external: ['playwright', 'playwright-core'],
	define: { SNAPSHOT_SCRIPT: JSON.stringify(page.outputFiles[0].text) },
	alias: {
		'@darkpatternhunter/eval': path.join(root, 'packages/eval/src/index.ts'),
		'@darkpatternhunter/inference': path.join(root, 'packages/inference/src/index.ts'),
		'@darkpatternhunter/configuration': path.join(root, 'packages/configuration/src/index.ts'),
		'@darkpatternhunter/domain': path.join(root, 'packages/domain/src/index.ts'),
		'@darkpatternhunter/agent': path.join(here, 'journey-node.ts'),
	},
	nodePaths: [path.join(root, 'packages/inference/node_modules'), path.join(root, 'node_modules')],
	banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
})

// Resolve playwright from this package.
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}')
const nodePath = [path.join(here, '..', 'node_modules'), path.join(root, 'node_modules')].join(path.delimiter)
const res = spawnSync(process.execPath, [outfile, ...process.argv.slice(2)], {
	stdio: 'inherit',
	env: { ...process.env, NODE_PATH: nodePath, NODE_NO_WARNINGS: '1' },
})
process.exit(res.status ?? 1)

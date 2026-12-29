'use strict'
const { join, resolve, isAbsolute } = require('node:path')
const { homedir } = require('node:os')
const mode = process.argv[2]
if (!['windows', 'mac', 'test'].includes(mode)) throw Error('Missing client type')
for (const key of ['HOST', 'PUBLIC_URL', 'PORT', 'SHARED_LAN_URL', 'DB_PATH', 'DINE_BUNDLE_DIR'])
  delete process.env[key]
const base =
  mode === 'mac'
    ? join(homedir(), 'Library', 'Application Support', 'Fandadao')
    : mode === 'windows'
      ? join(process.env.LOCALAPPDATA, 'Fandadao')
      : process.env.DINE_TEST_HOME
if (!base || !isAbsolute(base)) throw Error('Missing user data directory')
process.env.DINE_BUNDLE_DIR = __dirname
process.env.DINE_HOME = resolve(base)
process.env.DINE_DB_PATH = join(base, 'dinners.sqlite')
if (mode !== 'test') delete process.env.DINE_DESKTOP_PORT
require('./desktop.cjs')

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../src/worker/index.js'

test('hot feed is anonymous, public only, ranked and capped at 20', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
  const insert = db.prepare(`INSERT INTO themes
    (id, user_id, name, is_public, like_count, created_at, theme_config, ui_theme_config)
    VALUES (?, 'owner', ?, ?, ?, ?, '{"foreground":"#abc"}', '{"main":"#123"}')`)
  for (let i = 1; i <= 22; i++) {
    insert.run(String(i), 'Theme ' + i, 1, i <= 2 ? 10 : 0, `2026-01-${String(i).padStart(2, '0')}`)
  }
  insert.run('private', 'Private', 0, 100, '2026-01-23')

  // Execute the Worker's D1 query against the real schema in memory.
  const DB = {
    prepare: sql => ({
      bind: (...params) => ({
        all: () => ({ results: db.prepare(sql).all(...params) })
      })
    })
  }
  const request = new Request('https://theme.electerm.org/api/themes/hot?limit=100', {
    headers: { Origin: 'https://cloud.electerm.org' }
  })
  const response = await worker.fetch(request, { DB })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*')
  const { themes } = await response.json()
  assert.equal(themes.length, 20)
  assert.deepEqual(themes[0], {
    id: '2',
    name: 'Theme 2',
    likeCount: 10,
    themeConfig: { foreground: '#abc' },
    uiThemeConfig: { main: '#123' }
  })
  assert.deepEqual(themes.map(t => t.id), ['2', '1', ...Array.from({ length: 18 }, (_, i) => String(22 - i))])
})

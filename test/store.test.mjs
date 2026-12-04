import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cutSentence } from '../src/sentence.js'
import { addLookup, setAi, sortedWords, toCsv } from '../src/store.js'
import { buildRequest, explain, readResponse } from '../src/explain.js'

test('文を切り出す', () => {
  const text = 'I like tea. The pursuit of a simple design is worth it! Thanks.'
  assert.equal(cutSentence(text, text.indexOf('pursuit'), 7), 'The pursuit of a simple design is worth it!')
  assert.equal(cutSentence(text, text.indexOf('tea'), 3), 'I like tea.')
  assert.equal(cutSentence(text, text.indexOf('Thanks'), 6), 'Thanks.')
  assert.equal(cutSentence('first line\nsecond word here\nthird', 18, 4), 'second word here')
  assert.equal(cutSentence('version 1.5 is fine imo', 20, 3), 'version 1.5 is fine imo')
  assert.equal(cutSentence('', 0, 3), '')
  assert.equal(cutSentence(undefined, 0, 3), '')
})

test('長い文は、語句のまわりだけ残す', () => {
  const text = 'a '.repeat(400) + 'pursuit' + ' b'.repeat(400)
  const s = cutSentence(text, 800, 7)
  assert.ok(s.length <= 300)
  assert.ok(s.includes('pursuit'))
})

test('調べた単語をためる', () => {
  const words = {}
  addLookup(words, { head: 'pursue', meaning: '追う', form: 'pursuing', sentence: 'He is pursuing it.', now: 1 })
  addLookup(words, { head: 'pursue', meaning: '追う', form: 'pursued', sentence: 'She pursued it.', now: 2 })
  addLookup(words, { head: 'pursue', meaning: '追う', form: 'pursued', sentence: 'She pursued it.', now: 3 })
  const rec = words.pursue
  assert.equal(rec.count, 3)
  assert.equal(rec.first, 1)
  assert.equal(rec.last, 3)
  assert.deepEqual(rec.sentences.map((s) => s.text), ['She pursued it.', 'He is pursuing it.'])
  for (let i = 0; i < 10; i++) addLookup(words, { head: 'pursue', meaning: '追う', form: 'pursue', sentence: `s${i}`, now: 10 + i })
  assert.equal(rec.sentences.length, 5)
  assert.equal(rec.sentences[0].text, 's9')
})

test('AI の説明は、辞書に無い語でも残る', () => {
  const words = {}
  setAi(words, { head: 'wagmi', form: 'wagmi', sentence: 'wagmi friends', ai: 'みんなうまくいく', now: 5 })
  assert.equal(words.wagmi.ai, 'みんなうまくいく')
  assert.equal(words.wagmi.count, 1)
  assert.equal(words.wagmi.meaning, '')
})

test('並べる・さがす・書き出す', () => {
  const words = {}
  addLookup(words, { head: 'tea', meaning: 'お茶', form: 'tea', sentence: 'I like "tea".', now: 1 })
  addLookup(words, { head: 'rally', meaning: '集める', form: 'rallying', sentence: 'rallying people', now: 2 })
  assert.deepEqual(sortedWords(words).map((r) => r.head), ['rally', 'tea'])
  assert.deepEqual(sortedWords(words, 'お茶').map((r) => r.head), ['tea'])
  assert.deepEqual(sortedWords(words, 'PEOPLE').map((r) => r.head), ['rally'])
  const csv = toCsv(words)
  assert.equal(csv.split('\r\n').length, 4)
  assert.ok(csv.includes('"I like ""tea""."'))
})

test('AI に送る中身', () => {
  const opus = buildRequest({ text: 'pursuit', sentence: 'The pursuit of it.', model: 'claude-opus-5-5' })
  assert.equal(opus.body.model, 'claude-opus-5-5')
  assert.equal(opus.body.fallbacks, 'default')
  assert.equal(opus.headers['anthropic-beta'], 'server-side-fallback-2026-07-01')
  assert.match(opus.body.messages[0].content, /文: The pursuit of it\.\n語句: pursuit/)
  assert.ok(!('x-api-key' in opus.headers))
  const haiku = buildRequest({ text: 'imo', sentence: '', model: 'claude-haiku-5-5' })
  assert.ok(!('fallbacks' in haiku.body))
  assert.ok(!('anthropic-beta' in haiku.headers))
  assert.equal(haiku.body.messages[0].content, '語句: imo')
})

test('AI の答えを読む', async () => {
  assert.deepEqual(readResponse({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: ' 追求 ' }] }), { text: '追求' })
  assert.ok(readResponse({ stop_reason: 'refusal', content: [] }).error)
  assert.ok(readResponse({ content: [] }).error)
  assert.ok((await explain({ text: 'a', sentence: '', apiKey: '' })).nokey)
  let sent
  const ok = await explain({
    text: 'pursuit', sentence: 's', apiKey: 'k', model: 'claude-haiku-5-5',
    fetchFn: async (url, init) => {
      sent = { url, init }
      return { ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '追求' }] }) }
    },
  })
  assert.deepEqual(ok, { text: '追求' })
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages')
  assert.equal(sent.init.headers['x-api-key'], 'k')
  const bad = await explain({ text: 'a', sentence: '', apiKey: 'k', fetchFn: async () => ({ ok: false, status: 401, json: async () => ({}) }) })
  assert.match(bad.error, /鍵/)
  const down = await explain({ text: 'a', sentence: '', apiKey: 'k', fetchFn: async () => { throw new Error('x') } })
  assert.match(down.error, /ネット/)
})

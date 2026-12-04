import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildIndex, candidates, isLookupTarget, lookup } from '../src/lookup.js'

const read = (name) => readFileSync(new URL(`../dict/${name}`, import.meta.url), 'utf8')
const index = buildIndex([read('extra.txt'), read('ejdict.txt')])
const heads = (text) => lookup(index, text).map((e) => e.head)

test('そのままの形で引ける', () => {
  assert.deepEqual(heads('pursuit'), ['pursuit'])
  assert.match(lookup(index, 'pursuit')[0].meaning, /追求/)
  assert.deepEqual(heads('Enthusiasm'), ['enthusiasm'])
})

test('変化した形から、元の形を引ける', () => {
  const cases = {
    pursuing: 'pursue', rallying: 'rally', studies: 'study', stopped: 'stop',
    making: 'make', approved: 'approve', bigger: 'big', happiest: 'happy',
    easily: 'easy', "community's": 'community', lying: 'lie', outsourced: 'outsource',
  }
  for (const [word, base] of Object.entries(cases)) {
    assert.ok(heads(word).includes(base), `${word} → ${base}（出たもの: ${heads(word)}）`)
  }
})

test('辞書にある変化形は、それが先に出る', () => {
  assert.equal(heads('went')[0], 'went')
  assert.equal(heads('children')[0], 'children')
})

test('大文字と小文字のちがう語は、両方出る', () => {
  assert.deepEqual(heads('polish').sort(), ['Polish', 'polish'])
})

test('自分で足した辞書（extra.txt）が引ける', () => {
  assert.match(lookup(index, 'imo')[0].meaning, /in my opinion/)
})

test('熟語は全体で引き、無ければ 1 語ずつ', () => {
  assert.deepEqual(heads('color line'), ['color line'])
  assert.deepEqual(heads('goal pursuit'), ['goal', 'pursuit'])
})

test('無い語は空', () => {
  assert.deepEqual(heads('zzzqqq'), [])
  assert.deepEqual(heads('one two three four five'), [])
})

test('引く対象かどうか', () => {
  assert.ok(isLookupTarget('pursuit'))
  assert.ok(isLookupTarget(' let’s go '))
  assert.ok(!isLookupTarget('@someone123'))
  assert.ok(!isLookupTarget('https://example.com'))
  assert.ok(!isLookupTarget('今日 pursuit'))
  assert.ok(!isLookupTarget('one two three four five'))
  assert.ok(!isLookupTarget(''))
})

test('候補は、そのままの形が先', () => {
  assert.equal(candidates('Used')[0], 'used')
  assert.ok(candidates('used').includes('use'))
})

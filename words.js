// 調べた単語の一覧
import { sortedWords, toCsv } from './src/store.js'

const list = document.getElementById('list')
const count = document.getElementById('count')
const q = document.getElementById('q')
let words = {}

const el = (tag, className, text) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}
const day = (ms) => new Date(ms).toLocaleDateString('ja-JP')

/** 文の中の、調べた語を目立たせる */
function sentenceNode(s) {
  const p = el('p', 'sentence')
  const at = s.form ? s.text.toLowerCase().indexOf(s.form.toLowerCase()) : -1
  if (at < 0) p.textContent = s.text
  else p.append(s.text.slice(0, at), el('mark', '', s.text.slice(at, at + s.form.length)), s.text.slice(at + s.form.length))
  return p
}

function meaningNode(meaning) {
  const ul = el('ul')
  for (const sense of meaning.split(' / ')) {
    if (!sense.trim()) continue
    const li = el('li')
    sense.split(/『([^』]*)』/).forEach((part, i) => part && li.append(i % 2 ? el('b', '', part) : part))
    ul.append(li)
  }
  return ul
}

function render() {
  const all = Object.keys(words).length
  const shown = sortedWords(words, q.value)
  count.textContent = all ? (q.value.trim() ? `${all} 語のうち ${shown.length} 語` : `${all} 語`) : ''
  list.replaceChildren()
  if (!all) {
    list.append(el('p', 'sub', 'まだありません。英語のページで単語をダブルクリックすると、ここにたまります。'))
    return
  }
  for (const rec of shown) {
    const card = el('div', 'card')
    const top = el('div', 'row')
    const head = el('div', 'head grow', rec.head)
    head.append(el('span', 'meta', `${rec.count} 回・${day(rec.last)}`))
    const del = el('button', '', '消す')
    del.setAttribute('aria-label', `${rec.head} を消す`)
    del.addEventListener('click', async () => {
      const { words: now = {} } = await chrome.storage.local.get('words')
      delete now[rec.head]
      await chrome.storage.local.set({ words: now })
    })
    top.append(head, del)
    card.append(top)
    if (rec.meaning) card.append(meaningNode(rec.meaning))
    for (const s of rec.sentences) card.append(sentenceNode(s))
    if (rec.ai) card.append(el('div', 'ai', rec.ai))
    list.append(card)
  }
}

async function load() {
  words = (await chrome.storage.local.get('words')).words ?? {}
  render()
}

q.addEventListener('input', render)
chrome.storage.onChanged.addListener((changes) => changes.words && load())

document.getElementById('csv').addEventListener('click', () => {
  // 先頭の印（BOM）は、表計算ソフトで日本語が化けないようにするため
  const url = URL.createObjectURL(new Blob(['﻿' + toCsv(words)], { type: 'text/csv' }))
  const a = el('a')
  a.href = url
  a.download = `chottojisho-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})

document.getElementById('clear').addEventListener('click', async () => {
  const n = Object.keys(words).length
  if (n && confirm(`調べた単語 ${n} 語を、全部消します。元には戻せません。よいですか？`)) {
    await chrome.storage.local.set({ words: {} })
  }
})

load()

// 裏で動く部分。辞書を読み込んで持ち、ページからの「引いて」に答える。
// 調べた単語の記録と、AI への問い合わせも、ここで行う。
import { buildIndex, isLookupTarget, lookup } from './src/lookup.js'
import { cutSentence } from './src/sentence.js'
import { addLookup, setAi } from './src/store.js'
import { DEFAULT_MODEL, explain } from './src/explain.js'

let indexPromise = null

function loadIndex() {
  indexPromise ??= Promise.all(
    // extra.txt（自分で足す辞書）を先に読むので、その意味が先に出る
    ['dict/extra.txt', 'dict/ejdict.txt'].map((path) =>
      fetch(chrome.runtime.getURL(path)).then((res) => res.text()),
    ),
  )
    .then(buildIndex)
    .catch((err) => {
      indexPromise = null
      throw err
    })
  return indexPromise
}

// 記録の書き込みは、1 つずつ順番に行う（同時に書いて消し合わないように）
let writing = Promise.resolve()
function updateWords(change) {
  writing = writing
    .then(async () => {
      const { words = {} } = await chrome.storage.local.get('words')
      change(words)
      await chrome.storage.local.set({ words })
    })
    .catch(() => {})
  return writing
}

async function handleLookup(message) {
  const text = String(message.text)
  // 英語の 1〜4 語でなければ、何も出さない
  if (!isLookupTarget(text)) return { skip: true }
  const entries = lookup(await loadIndex(), text)
  const sentence = cutSentence(message.context, message.offset, text.length)
  const { save = true, apiKey = '' } = await chrome.storage.local.get(['save', 'apiKey'])
  if (save && entries.length) {
    const [{ head, meaning }] = entries
    updateWords((words) => addLookup(words, { head, meaning, form: text, sentence, now: Date.now() }))
  }
  // ai: 「くわしく」のボタンを出すか（API キーを入れてあるときだけ）
  return { entries, sentence, ai: !!apiKey }
}

async function handleExplain(message) {
  const text = String(message.text).slice(0, 200)
  const sentence = String(message.sentence ?? '').slice(0, 600)
  const { apiKey = '', model = DEFAULT_MODEL, save = true } = await chrome.storage.local.get(['apiKey', 'model', 'save'])
  const result = await explain({ text, sentence, apiKey, model })
  if (save && result.text) {
    const head = String(message.head || text.toLowerCase())
    updateWords((words) => setAi(words, { head, form: text, sentence, ai: result.text, now: Date.now() }))
  }
  return result
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'lookup') {
    handleLookup(message).then(sendResponse, () => sendResponse({ entries: [], error: true }))
    return true // あとで答える
  }
  if (message?.type === 'explain') {
    handleExplain(message).then(sendResponse, () => sendResponse({ error: 'うまくいきませんでした' }))
    return true
  }
  if (message?.type === 'openOptions') chrome.runtime.openOptionsPage()
})

// 止めている間は、アイコンに OFF と出す
async function showBadge() {
  const { enabled = true } = await chrome.storage.local.get('enabled')
  await chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' })
  await chrome.action.setBadgeBackgroundColor({ color: '#888' })
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.enabled) showBadge()
})
chrome.runtime.onInstalled.addListener(showBadge)
chrome.runtime.onStartup.addListener(showBadge)

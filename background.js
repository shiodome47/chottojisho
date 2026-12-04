// 裏で動く部分。辞書を読み込んで持ち、ページからの「引いて」に答える。
import { buildIndex, isLookupTarget, lookup } from './src/lookup.js'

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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'lookup') return
  const text = String(message.text)
  // 英語の 1〜4 語でなければ、何も出さない
  if (!isLookupTarget(text)) {
    sendResponse({ skip: true })
    return
  }
  loadIndex()
    .then((index) => sendResponse({ entries: lookup(index, text) }))
    .catch(() => sendResponse({ entries: [], error: true }))
  return true // あとで答える
})

// ツールバーのアイコンを押すと、入・切
async function showBadge() {
  const { enabled = true } = await chrome.storage.local.get('enabled')
  await chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' })
  await chrome.action.setBadgeBackgroundColor({ color: '#888' })
  await chrome.action.setTitle({
    title: enabled ? 'ちょっと辞書（入。押すと切）' : 'ちょっと辞書（切。押すと入）',
  })
}

chrome.action.onClicked.addListener(async () => {
  const { enabled = true } = await chrome.storage.local.get('enabled')
  await chrome.storage.local.set({ enabled: !enabled })
  await showBadge()
})

chrome.runtime.onInstalled.addListener(showBadge)
chrome.runtime.onStartup.addListener(showBadge)

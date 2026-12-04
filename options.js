// 設定の画面
import { DEFAULT_MODEL, MODELS } from './src/explain.js'

const save = document.getElementById('save')
const key = document.getElementById('key')
const model = document.getElementById('model')
const msg = document.getElementById('msg')
const say = (text) => (msg.textContent = text)

for (const m of MODELS) model.append(new Option(m.label, m.id))

const state = await chrome.storage.local.get(['save', 'apiKey', 'model'])
save.checked = state.save ?? true
model.value = state.model ?? DEFAULT_MODEL
// 入っているキーは、画面に出さない
if (state.apiKey) key.placeholder = `保存済み（…${state.apiKey.slice(-4)}）`

save.addEventListener('change', () => chrome.storage.local.set({ save: save.checked }))
model.addEventListener('change', async () => {
  await chrome.storage.local.set({ model: model.value })
  say('モデルを変えました')
})
document.getElementById('saveKey').addEventListener('click', async () => {
  const value = key.value.trim()
  if (!value) return say('キーを入れてください')
  await chrome.storage.local.set({ apiKey: value })
  key.value = ''
  key.placeholder = `保存済み（…${value.slice(-4)}）`
  say('キーを保存しました')
})
document.getElementById('removeKey').addEventListener('click', async () => {
  await chrome.storage.local.remove('apiKey')
  key.value = ''
  key.placeholder = 'sk-ant-…'
  say('キーを消しました')
})

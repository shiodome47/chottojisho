// ツールバーのアイコンを押すと出る、小さな窓
const enabled = document.getElementById('enabled')
const wordsBtn = document.getElementById('words')

const state = await chrome.storage.local.get(['enabled', 'words'])
enabled.checked = state.enabled ?? true
wordsBtn.textContent = `調べた単語を見る（${Object.keys(state.words ?? {}).length}）`

enabled.addEventListener('change', () => chrome.storage.local.set({ enabled: enabled.checked }))
wordsBtn.addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('words.html') }))
document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage())

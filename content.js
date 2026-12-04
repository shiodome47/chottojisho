// ページの中で動く部分。選んだ文字を裏（background.js）に渡し、答えを吹き出しで出す。
(() => {
  let enabled = true
  let host = null // 吹き出しの入れ物（ページの見た目と混ざらないよう、shadow DOM の中に描く）
  let box = null
  let lastText = ''

  const alive = () => {
    try {
      return !!chrome.runtime?.id
    } catch {
      return false
    }
  }

  chrome.storage.local.get('enabled').then((v) => (enabled = v.enabled ?? true))
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) {
      enabled = changes.enabled.newValue ?? true
      if (!enabled) hide()
    }
  })

  const STYLE = `
    :host {
      all: initial; position: fixed; inset: 0 auto auto 0; width: 0; height: 0; margin: 0; padding: 0;
      border: 0; background: none; overflow: visible; z-index: 2147483647;
    }
    .box {
      position: fixed; z-index: 2147483647; box-sizing: border-box; max-width: min(360px, calc(100vw - 16px));
      max-height: 260px; overflow: auto; padding: 10px 12px; border-radius: 10px;
      font: 14px/1.6 system-ui, -apple-system, "Hiragino Sans", "Yu Gothic UI", sans-serif;
      color: #1f2328; background: #fffdf5; border: 1px solid #d9d2b8;
      box-shadow: 0 6px 24px rgba(0,0,0,.18);
    }
    .head { font-weight: 700; font-size: 15px; margin: 0; }
    .entry + .entry { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e6e0c8; }
    ul { margin: 2px 0 0; padding-left: 1.2em; }
    li { margin: 0; }
    b { color: #b3261e; font-weight: 700; }
    .none { color: #6b6b6b; }
    @media (prefers-color-scheme: dark) {
      .box { color: #e6e6e6; background: #26262b; border-color: #47474f; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
      .entry + .entry { border-top-color: #47474f; }
      b { color: #ffb4ab; }
      .none { color: #a0a0a0; }
    }
  `

  function ensureHost() {
    if (host?.isConnected) return
    host = document.createElement('chottojisho-popup')
    const root = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = STYLE
    box = document.createElement('div')
    box.className = 'box'
    box.setAttribute('role', 'tooltip')
    root.append(style, box)
    document.documentElement.append(host)
    // ページのどの部品よりも手前に出す（重なりの順が高い部品や、小窓の上にも出るように）
    try {
      host.popover = 'manual'
      host.showPopover()
    } catch {
      // 古いブラウザ。z-index だけで手前に出す
    }
  }

  function hide() {
    host?.remove()
    host = null
    box = null
    lastText = ''
  }

  /** 意味の文字を、行に分けて入れる。『…』は大事な訳なので太字にする */
  function fillMeaning(ul, meaning) {
    for (const sense of meaning.split(' / ')) {
      if (!sense.trim()) continue
      const li = document.createElement('li')
      sense.split(/『([^』]*)』/).forEach((part, i) => {
        if (!part) return
        if (i % 2) {
          const b = document.createElement('b')
          b.textContent = part
          li.append(b)
        } else li.append(part)
      })
      ul.append(li)
    }
  }

  function show(rect, entries, word) {
    ensureHost()
    box.replaceChildren()
    if (!entries.length) {
      const p = document.createElement('div')
      p.className = 'none'
      p.textContent = `「${word}」は辞書にありません`
      box.append(p)
    }
    for (const entry of entries) {
      const div = document.createElement('div')
      div.className = 'entry'
      const head = document.createElement('p')
      head.className = 'head'
      head.textContent = entry.head
      const ul = document.createElement('ul')
      fillMeaning(ul, entry.meaning)
      div.append(head, ul)
      box.append(div)
    }
    // 選んだ文字の上に出す。上に入らなければ下
    box.style.left = '0px'
    box.style.top = '0px'
    const w = box.offsetWidth
    const h = box.offsetHeight
    const gap = 8
    let top = rect.top - h - gap
    if (top < 4) top = Math.min(rect.bottom + gap, Math.max(4, innerHeight - h - 4))
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, innerWidth - w - 8))
    box.style.left = `${left}px`
    box.style.top = `${top}px`
    box.scrollTop = 0
  }

  function isEditable(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement
    if (!el) return false
    return !!el.closest('input, textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')
  }

  async function check() {
    if (!enabled || !alive()) return
    const sel = getSelection()
    const text = sel?.toString().trim() ?? ''
    if (!text || sel.rangeCount === 0 || sel.isCollapsed) return hide()
    if (text.length > 60 || isEditable(sel.anchorNode)) return hide()
    if (text === lastText && host) return
    const rect = sel.getRangeAt(0).getBoundingClientRect()
    if (!rect.width && !rect.height) return
    let res
    try {
      res = await chrome.runtime.sendMessage({ type: 'lookup', text })
    } catch {
      return // 拡張機能を更新した直後など
    }
    if (!res || res.skip) return hide()
    // 引いている間に、選ぶ場所が変わっていたら出さない
    if ((getSelection()?.toString().trim() ?? '') !== text) return
    // 見つからないと知らせるのは、1 語を選んだときだけ
    if (!res.entries.length && !/^[A-Za-z]{2,}$/.test(text)) return hide()
    show(rect, res.entries, text)
    lastText = text
  }

  // ページが出来事を止めていても届くように、いちばん外（window）で、先に受け取る
  const inPopup = (e) => !!host && e.composedPath().includes(host)
  let mouseDown = false
  let timer = 0
  const later = (ms) => {
    clearTimeout(timer)
    timer = setTimeout(check, ms)
  }

  addEventListener(
    'mousedown',
    (e) => {
      if (inPopup(e)) return
      mouseDown = true
      hide()
    },
    true,
  )
  addEventListener(
    'mouseup',
    (e) => {
      mouseDown = false
      if (!inPopup(e)) later(10)
    },
    true,
  )
  // マウスの出来事が届かないページ・キーボードで選んだときのために、選ぶ場所の変化も見る
  document.addEventListener('selectionchange', () => {
    if (!mouseDown) later(250)
  })
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') hide()
    },
    true,
  )
  addEventListener(
    'scroll',
    (e) => {
      if (host && e.target !== host) hide()
    },
    { capture: true, passive: true },
  )
  addEventListener('resize', hide)
})()

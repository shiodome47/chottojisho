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
    .foot { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e6e0c8; }
    button {
      font: inherit; font-size: 13px; padding: 3px 10px; border-radius: 6px; cursor: pointer;
      color: inherit; background: transparent; border: 1px solid #c9c2a6;
    }
    button:hover { background: rgba(0,0,0,.06); }
    button:disabled { opacity: .6; cursor: default; }
    .ai { margin-top: 6px; white-space: pre-wrap; }
    .err { color: #b3261e; }
    @media (prefers-color-scheme: dark) {
      .box { color: #e6e6e6; background: #26262b; border-color: #47474f; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
      .entry + .entry { border-top-color: #47474f; }
      b { color: #ffb4ab; }
      .none { color: #a0a0a0; }
      .foot { border-top-color: #47474f; }
      button { border-color: #5a5a63; }
      button:hover { background: rgba(255,255,255,.08); }
      .err { color: #ffb4ab; }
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

  /** 選んだ文字の上に置く。上に入らなければ下 */
  function place(rect) {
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
  }

  /** 「くわしく」: 押したときだけ、語句と文を AI に送って、この文での意味を聞く */
  function addExplain(rect, entries, word, sentence) {
    const foot = document.createElement('div')
    foot.className = 'foot'
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = 'くわしく（AI に聞く）'
    const out = document.createElement('div')
    out.className = 'ai'
    foot.append(btn, out)
    box.append(foot)
    // 押しても、選んだ文字が外れないようにする
    btn.addEventListener('mousedown', (e) => e.preventDefault())
    btn.addEventListener('click', async () => {
      const mine = box
      btn.disabled = true
      out.className = 'ai none'
      out.textContent = '聞いています…'
      let res
      try {
        res = await chrome.runtime.sendMessage({ type: 'explain', text: word, sentence, head: entries[0]?.head })
      } catch {
        res = { error: '拡張機能を更新したあとは、ページを読み込み直してください' }
      }
      if (box !== mine) return // もう別の吹き出しになっている
      out.className = res?.text ? 'ai' : 'ai err'
      out.textContent = res?.text ?? res?.error ?? 'うまくいきませんでした'
      if (res?.text) btn.remove()
      else btn.disabled = false
      if (res?.nokey) {
        btn.textContent = '設定を開く'
        btn.onclick = () => chrome.runtime.sendMessage({ type: 'openOptions' }).catch(() => {})
      }
      place(rect)
    })
  }

  function show(rect, entries, word, sentence, ai) {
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
    if (ai) addExplain(rect, entries, word, sentence)
    place(rect)
    box.scrollTop = 0
  }

  function isEditable(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement
    if (!el) return false
    return !!el.closest('input, textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')
  }

  /** マウスの場所から、中へ中へと箱（shadow DOM。閉じたものも）をたどって並べる */
  function shadowRootsAt(x, y) {
    const roots = []
    let el = document.elementFromPoint(x, y)
    while (el && roots.length < 20) {
      const root = chrome.dom?.openOrClosedShadowRoot?.(el) ?? el.shadowRoot
      if (!root) break
      roots.push(root)
      const inner = root.elementFromPoint(x, y)
      if (!inner || inner === el) break
      el = inner
    }
    return roots
  }

  /**
   * 選んだ範囲。箱（shadow DOM）の中の文字は、ふつうの方法では取れないので、箱をたどって取り直す。
   */
  function selectionRange(sel) {
    const ok = (r) => {
      const rect = r.getBoundingClientRect()
      return rect.width || rect.height
    }
    try {
      const range = sel.getRangeAt(0)
      if (ok(range)) return range
    } catch {}
    if (!lastPoint) return null
    try {
      const [sr] = sel.getComposedRanges({ shadowRoots: shadowRootsAt(lastPoint.x, lastPoint.y) })
      const range = document.createRange()
      range.setStart(sr.startContainer, sr.startOffset)
      range.setEnd(sr.endContainer, sr.endOffset)
      if (ok(range)) return range
    } catch {}
    return null
  }

  /** 選んだ語句のまわりの文字（段落）と、その中で語句が始まる場所。文を切り出すのは裏で行う */
  function contextOf(range) {
    try {
      let el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement
      // 段落など、行の中の部品ではない親まで上がる
      for (let i = 0; i < 8 && el?.parentElement && getComputedStyle(el).display.startsWith('inline'); i++) {
        el = el.parentElement
      }
      if (!el) return null
      const before = document.createRange()
      before.selectNodeContents(el)
      before.setEnd(range.startContainer, range.startOffset)
      let offset = before.toString().length
      let context = el.textContent ?? ''
      // 長い段落は、語句のまわりだけ送る
      const from = Math.max(0, offset - 600)
      context = context.slice(from, offset + 600)
      offset -= from
      return { context, offset }
    } catch {
      return null
    }
  }

  async function check() {
    if (!enabled || !alive()) return
    const sel = getSelection()
    const text = sel?.toString().trim() ?? ''
    if (!text) return hide()
    if (text.length > 60 || isEditable(sel.anchorNode)) return hide()
    if (text === lastText && host) return
    // 吹き出しの中の文字を選んだときは、何もしない
    if (host && (sel.anchorNode === host || host.contains(sel.anchorNode))) return
    const range = selectionRange(sel)
    // 場所が取れなければ、マウスを離した場所に出す
    const rect = range
      ? range.getBoundingClientRect()
      : lastPoint && { left: lastPoint.x, right: lastPoint.x, top: lastPoint.y - 12, bottom: lastPoint.y + 12, width: 0, height: 24 }
    if (!rect) return
    const ctx = (range && contextOf(range)) ?? { context: text, offset: 0 }
    let res
    try {
      res = await chrome.runtime.sendMessage({ type: 'lookup', text, ...ctx })
    } catch {
      return // 拡張機能を更新した直後など
    }
    if (!res || res.skip) return hide()
    // 引いている間に、選ぶ場所が変わっていたら出さない
    if ((getSelection()?.toString().trim() ?? '') !== text) return
    // 見つからないと知らせるのは、1 語を選んだときだけ
    if (!res.entries.length && !/^[A-Za-z]{2,}$/.test(text)) return hide()
    show(rect, res.entries, text, res.sentence || '', !!res.ai)
    lastText = text
  }

  // ページが出来事を止めていても届くように、いちばん外（window）で、先に受け取る
  const inPopup = (e) => !!host && e.composedPath().includes(host)
  let mouseDown = false
  let lastPoint = null // 最後にマウスを離した場所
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
      if (inPopup(e)) return
      lastPoint = { x: e.clientX, y: e.clientY }
      later(10)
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

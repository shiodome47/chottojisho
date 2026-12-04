// 辞書を引く計算だけ。画面もブラウザの API も使わない（Node でもテストできる）。

/**
 * 辞書のテキスト（「見出し語 \t 意味」が 1 行ずつ）から、引くための表を作る。
 * 先に渡したテキストの意味が、先に出る。
 * @param {string[]} texts
 * @returns {Map<string, {head: string, meaning: string}[]>} 小文字の見出し語 → 項目
 */
export function buildIndex(texts) {
  const index = new Map()
  for (const text of texts) {
    for (const line of text.split('\n')) {
      const tab = line.indexOf('\t')
      if (tab <= 0 || line.startsWith('#')) continue
      const meaning = line.slice(tab + 1).trim()
      if (!meaning) continue
      // 「color,colour」のように、つづりの違う語がカンマで並んでいる
      for (const raw of line.slice(0, tab).split(',')) {
        const head = raw.trim()
        if (!head) continue
        const key = head.toLowerCase()
        const list = index.get(key)
        if (!list) index.set(key, [{ head, meaning }])
        else {
          const same = list.find((e) => e.head === head)
          if (same) same.meaning += ' / ' + meaning
          else list.push({ head, meaning })
        }
      }
    }
  }
  return index
}

const VOWEL = /[aeiou]/

/** 語尾が同じ子音 2 つ（stopp など）なら、1 つ取る */
function undouble(s) {
  const n = s.length
  return n >= 3 && s[n - 1] === s[n - 2] && !VOWEL.test(s[n - 1]) ? s.slice(0, -1) : null
}

/**
 * 変化した形（pursuing・studies・bigger など）から、元の形の候補を並べる。
 * はじめは、そのままの形。辞書にあるかどうかは見ない。
 * @param {string} word
 * @returns {string[]}
 */
export function candidates(word) {
  let w = word.toLowerCase().replace(/’/g, "'")
  const out = [w]
  const add = (...list) => {
    for (const s of list) if (s && s.length >= 2 && !out.includes(s)) out.push(s)
  }
  // 所有の 's・s'
  if (w.endsWith("'s")) add((w = w.slice(0, -2)))
  else if (w.endsWith("s'")) add((w = w.slice(0, -1)))

  if (w.endsWith('ies')) add(w.slice(0, -3) + 'y')
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1))
  if (w.endsWith('es')) add(w.slice(0, -2))

  if (w.endsWith('ied')) add(w.slice(0, -3) + 'y')
  if (w.endsWith('ed')) {
    const stem = w.slice(0, -2)
    add(w.slice(0, -1), stem, undouble(stem))
  }
  if (w.endsWith('ing')) {
    const stem = w.slice(0, -3)
    add(stem, stem + 'e', undouble(stem))
    if (stem.endsWith('y')) add(stem.slice(0, -1) + 'ie') // lying → lie
  }
  if (w.endsWith('ier')) add(w.slice(0, -3) + 'y')
  if (w.endsWith('iest')) add(w.slice(0, -4) + 'y')
  if (w.endsWith('er')) {
    const stem = w.slice(0, -2)
    add(stem, w.slice(0, -1), undouble(stem))
  }
  if (w.endsWith('est')) {
    const stem = w.slice(0, -3)
    add(stem, w.slice(0, -2), undouble(stem))
  }
  if (w.endsWith('ily')) add(w.slice(0, -3) + 'y')
  if (w.endsWith('ly')) add(w.slice(0, -2))
  return out
}

/** 1 語を引く。そのままの形が先、元の形が後。多くて 3 つ */
function lookupWord(index, word) {
  const found = []
  for (const cand of candidates(word)) {
    for (const entry of index.get(cand) ?? []) {
      if (!found.includes(entry)) found.push(entry)
    }
    if (found.length >= 3) break
  }
  return found.slice(0, 3)
}

/**
 * 選んだ文字を引く。
 * - 1 語: その語（無ければ元の形）
 * - 2〜4 語: まず全体を熟語として引き、無ければ 1 語ずつ
 * @param {Map<string, {head: string, meaning: string}[]>} index
 * @param {string} text
 * @returns {{head: string, meaning: string}[]}
 */
export function lookup(index, text) {
  const words = text.replace(/’/g, "'").match(/[A-Za-z][A-Za-z'-]*/g)
  if (!words || words.length > 4) return []
  if (words.length > 1) {
    const phrase = index.get(words.join(' ').toLowerCase())
    if (phrase) return phrase.slice(0, 3)
  }
  const out = []
  for (const word of words) {
    let found = lookupWord(index, word)
    // well-known のような語が無ければ、- で分けて引く
    if (!found.length && word.includes('-')) {
      found = word.split('-').flatMap((part) => (part ? lookupWord(index, part) : []))
    }
    for (const entry of found) if (!out.includes(entry)) out.push(entry)
  }
  return out
}

/**
 * 選んだ文字が、引く対象か（英字を含む・長すぎない・4 語まで）。
 * @param {string} text
 */
export function isLookupTarget(text) {
  const t = text.trim()
  if (!t || t.length > 60 || /[\n\r]/.test(t)) return false
  // 日本語などが混ざった文字・URL・@名前 は引かない
  if (!/^[A-Za-z][A-Za-z'’\- .,!?;:"()]*$/.test(t)) return false
  const words = t.match(/[A-Za-z][A-Za-z'’-]*/g)
  return !!words && words.length <= 4
}

// 調べた単語の記録。計算だけ（保存は background.js が行う）。
//
// words: { [見出し語]: { head, meaning, count, first, last, sentences: [{ text, form, at }], ai?, aiAt? } }

const MAX_SENTENCES = 5

function touch(words, head, now) {
  const rec = (words[head] ??= { head, meaning: '', count: 0, first: now, last: now, sentences: [] })
  rec.last = now
  return rec
}

function addSentence(rec, form, sentence, now) {
  if (!sentence) return
  rec.sentences = rec.sentences.filter((s) => s.text !== sentence)
  rec.sentences.unshift({ text: sentence, form, at: now })
  rec.sentences.length = Math.min(rec.sentences.length, MAX_SENTENCES)
}

/** 引いたことを記録する。同じ語は回数が増え、文は新しい順に 5 つまで残る */
export function addLookup(words, { head, meaning, form, sentence, now }) {
  const rec = touch(words, head, now)
  rec.meaning = meaning
  rec.count += 1
  addSentence(rec, form, sentence, now)
  return rec
}

/** AI の説明を記録する（辞書に無い語でも残る） */
export function setAi(words, { head, form, sentence, ai, now }) {
  const rec = touch(words, head, now)
  if (!rec.count) rec.count = 1
  rec.ai = ai
  rec.aiAt = now
  addSentence(rec, form, sentence, now)
  return rec
}

/** 新しく調べた順に並べる。query があれば、語・意味・文にそれを含むものだけ */
export function sortedWords(words, query = '') {
  const q = query.trim().toLowerCase()
  return Object.values(words)
    .filter(
      (r) =>
        !q ||
        r.head.toLowerCase().includes(q) ||
        r.meaning.toLowerCase().includes(q) ||
        (r.ai ?? '').toLowerCase().includes(q) ||
        r.sentences.some((s) => s.text.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.last - a.last)
}

const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

/** 表計算ソフトで開ける形（CSV）にする */
export function toCsv(words) {
  const rows = [['単語', '回数', '意味', '文', 'AI の説明', '最後に調べた日']]
  for (const r of sortedWords(words)) {
    rows.push([r.head, r.count, r.meaning, r.sentences[0]?.text ?? '', r.ai ?? '', new Date(r.last).toISOString().slice(0, 10)])
  }
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

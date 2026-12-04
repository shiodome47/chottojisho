// AI（Claude）に「この文での意味」を聞く。押したときだけ呼ばれる。

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5（かしこい。はじめの設定）' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5（中くらい）' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5（速い・安い）' },
]
export const DEFAULT_MODEL = MODELS[0].id

const SYSTEM = `あなたは、英語を学ぶ日本人のための辞書です。文の中で選ばれた語句について、やさしい日本語で、短く答えます。
前置きや締めの言葉は書きません。Markdown の記号（#・*・表）は使いません。

次の形で答えます。
この文での意味: （その文脈に合う訳を 1 つか 2 つ。1 行で）
文の訳: （文全体の自然な訳。文が無いときは、この行は書かない）
ひとこと: （ニュアンス・熟語・略語・くだけた言い方など、学ぶ人に役立つことがあれば 1〜2 行。なければ、この行は書かない）`

/** API に送る中身を作る（計算だけ） */
export function buildRequest({ text, sentence, model }) {
  const headers = {
    'content-type': 'application/json',
    'anthropic-version': '2026-10-21',
    // 拡張機能（ブラウザ）から、使う人自身の鍵で直接呼ぶための指定
    'anthropic-dangerous-direct-browser-access': 'true',
  }
  const body = {
    model,
    max_tokens: 2000,
    output_config: { effort: 'low' },
    system: SYSTEM,
    messages: [{ role: 'user', content: sentence ? `文: ${sentence}\n語句: ${text}` : `語句: ${text}` }],
  }
  // Opus・Sonnet は、安全の仕組みがまちがって断ったときに、別のモデルで答え直してもらう
  if (model !== 'claude-haiku-5-5') {
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'
    body.fallbacks = 'default'
  }
  return { headers, body }
}

/** API の答えから、文字を取り出す（計算だけ） */
export function readResponse(json) {
  if (json?.stop_reason === 'refusal') return { error: 'この語句には答えられませんでした' }
  const text = (json?.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim()
  return text ? { text } : { error: '答えが空でした' }
}

/**
 * @returns {Promise<{text: string} | {error: string, nokey?: true}>}
 */
export async function explain({ text, sentence, apiKey, model = DEFAULT_MODEL, fetchFn = fetch }) {
  if (!apiKey) return { nokey: true, error: 'AI の鍵（API キー）がまだ入っていません' }
  const { headers, body } = buildRequest({ text, sentence, model })
  let res
  try {
    res = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { ...headers, 'x-api-key': apiKey },
      body: JSON.stringify(body),
    })
  } catch {
    return { error: 'ネットにつながりませんでした' }
  }
  if (!res.ok) {
    if (res.status === 401) return { error: '鍵が正しくないようです。設定を見てください' }
    if (res.status === 429) return { error: '使いすぎの制限にかかりました。少し待ってください' }
    let message = ''
    try {
      message = (await res.json())?.error?.message ?? ''
    } catch {}
    return { error: `AI から答えが返りませんでした（${res.status}）${message ? ' ' + message : ''}` }
  }
  return readResponse(await res.json())
}

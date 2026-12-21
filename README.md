# aima ― AIを介してふたりで話すチャット

ふたりがそれぞれAIと話し、AIが相手に向けた言葉を言い換えて取り次ぎます。自分の画面に表示されるのは、自分とAIの会話だけです。

## 使い方

1. ルームを作り、招待リンクを相手に送ります。登録は不要で、リンクを知る人が参加できます。
2. ふたりが揃ったら、相手に伝えたいことをAIに話します。AIが発言の意図をくみ取り、言い換えた内容を自動で送ります。
3. 相手から言葉が届くと、こちらから話しかけなくてもAIが伝えてくれます。返事も同じようにAIに話してください。

たとえば「昨日話せてめっちゃうれしかった」と話すと、相手にはAIから「昨日お話しできて、とてもうれしかったそうですよ」といった形で伝わります。

AIへの相談や「伝えないで」と指定した内容は取り次がないようAIに指示しています。送信前の確認はなく、AIが意図を取り違えることがあります。相手に知られたくない情報は入力しないでください。

## 技術構成

| 役割 | 採用技術 |
| --- | --- |
| 開発言語・ワークスペース | TypeScript、pnpm workspace |
| Web | React、Vite、shadcn/ui、Tailwind CSS |
| API・入力検証 | Hono、Cloudflare Workers、Zod |
| AI推論 | Workers AI の AI バインディング、AI Gateway、OpenAI API |
| 接続の確立 | Durable Objects、WebSocket |
| ブラウザ間のデータ交換 | WebRTC DataChannel |

## 通信とデータの扱い

- **接続** — ルームごとに Durable Object を割り当て、WebSocket で WebRTC の接続情報を交換する。直接接続できない環境では TURN による中継が必要になる。
- **個別の会話** — 各ブラウザは推論に必要な会話内容を HTTPS で Workers に送り、AI Gateway 経由で OpenAI API を呼び出す。
- **相手への中継** — 相手のブラウザへ渡すのは言い換えた本文だけです。通常は WebRTC DataChannel を使い、開発モードでは WebSocket と Durable Object で中継します。

## 保存とログの方針

アプリは表示用の会話履歴を各ブラウザのメモリに保持し、退出時に破棄する。会話やセッションを永続化しないため、ページを再読み込みしても履歴は復元できない。

Workers と AI Gateway のログ収集は無効にし、OpenAI API では `store: false` を指定する。**アプリ側でログを残さない方針でも、外部サービスでの記録がすべてなくなるわけではない。** [Cloudflare の Unified Billing](https://developers.cloudflare.com/ai-gateway/observability/logging/) では課金メタデータが記録され、[OpenAI API](https://developers.openai.com/api/docs/guides/your-data) では不正利用の監視用にデータが保持される場合がある。

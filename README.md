# aima ― ふたりで話すチャット

会話のきっかけや返事に迷ったとき、Museがふたりの会話に合わせて3つの案を出します。

## 使い方

1. ルームを作り、招待リンクを相手に送ります。登録は不要で、リンクを知る人が参加できます。
2. ふたりが揃ったら、Museに話題を提案してもらえます。相手からメッセージが届くと、返信候補が自分だけに表示されます。自分の事情を伏せて伝えたいときは、気持ちを専用欄に入力してください。
3. 候補を選び、下書きを確認して送ります。編集した文はそのまま届きます。伝えたくない事情が含まれていないか確認してください。通常の入力欄から送った文は、AIが自動で言い換えます。
4. 自分だけでAIに相談するときは、毎回先頭に `@AI` を付けます。たとえば「@AI なんて返せばいい？」と送ると、自分の画面だけに回答が表示されます。

**送信前に入力欄の宛先を確認してください。** 先頭の `@AI` は小文字や全角でも認識します。文中に「伝えないで」と書いても相談には切り替わりません。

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
- **相手への中継** — 相手に渡すのは送信した本文だけです。候補や相談は相手に表示されません。通常は WebRTC DataChannel を使い、開発モードでは WebSocket と Durable Object で中継します。

## 保存とログの方針

アプリは表示用の会話履歴を各ブラウザのメモリに保持し、退出時に破棄する。会話やセッションを永続化しないため、ページを再読み込みしても履歴は復元できない。

Workers と AI Gateway のログ収集は無効にし、OpenAI API では `store: false` を指定する。**アプリ側でログを残さない方針でも、外部サービスでの記録がすべてなくなるわけではない。** [Cloudflare の Unified Billing](https://developers.cloudflare.com/ai-gateway/observability/logging/) では課金メタデータが記録され、[OpenAI API](https://developers.openai.com/api/docs/guides/your-data) では不正利用の監視用にデータが保持される場合がある。

# 双方向AI仲介チャット（設計案）

2人がそれぞれ自分のAIと話すだけで、お互いの希望をすり合わせられるチャット。AIが曖昧な言葉から具体的な希望を聞き出し、双方の条件に合う案を提案する。

## 利用の流れ

1. ルームを作成し、話したい相手にランダムな招待URLを送る。アカウント登録は不要で、URLを知っている人が参加できる。
2. 相手が参加したら、それぞれが自分のAIと個別に話す。画面に表示されるのは自分とAIの会話だけ。
3. AIが質問を重ね、本人の希望や制約を整理する。相手のAIに伝える内容はAIが判断し、送信のたびに本人の確認を求めずに共有する。
4. 双方のAIが条件をすり合わせ、それぞれの本人に提案する。希望が変われば、自分のAIに伝えて再調整する。

たとえば、一方が「今月は金欠だけど会いたい」、もう一方が「疲れているから遠出はきつい」と話したとする。AI同士は「予算を抑えたい」「近場がいい」という条件を共有し、「近くのカフェでお茶しない？」と提案する。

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
- **相手への共有** — WebRTC DataChannel で相手のブラウザに送るのは、AIが共有すると判断した内容だけ。相手のAIに個別の会話履歴を直接参照させない。

## 保存とログの方針

アプリは表示用の会話履歴を各ブラウザのメモリに保持し、退出時に破棄する。会話やセッションを永続化しないため、ページを再読み込みしても履歴は復元できない。

Workers と AI Gateway のログ収集は無効にし、OpenAI API では `store: false` を指定する。**アプリ側でログを残さない方針でも、外部サービスでの記録がすべてなくなるわけではない。** [Cloudflare の Unified Billing](https://developers.cloudflare.com/ai-gateway/observability/logging/) では課金メタデータが記録され、[OpenAI API](https://developers.openai.com/api/docs/guides/your-data) では不正利用の監視用にデータが保持される場合がある。

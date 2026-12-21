# 双方向AI仲介チャットのアーキテクチャ

[aima](./README.md) では、各参加者がAIと個別に話す。送信側のAIが相手に向けた発言を言い換え、受信側のAIがその内容を本人の会話の流れに合わせて伝える。

## 1. 通常のシステム構成

```mermaid
flowchart TB
    A["ブラウザ A<br/>React・個別チャット"] <-->|WebRTC DataChannel| B["ブラウザ B<br/>React・個別チャット"]
    subgraph CF["Cloudflare"]
        W["Workers / Hono"]
        D["Durable Object<br/>1ルームに1つ"]
        G["AI Gateway"]
        W <-->|WebSocket の接続先を振り分け| D
        W <-->|Workers AI バインディング| G
    end
    A <-->|WebSocket・HTTPS| W
    B <-->|WebSocket・HTTPS| W
    G <-->|推論| O["OpenAI API"]
```

| 通信経路 | 運ぶデータ | 担当 |
| --- | --- | --- |
| WebSocket | 入退室、接続情報 | Durable Object が参加者を2人まで受け付け、接続情報を中継する |
| HTTPS | 推論に必要な会話、送受信した中継文、AIの応答 | Hono が入出力を Zod で検証し、推論を依頼する |
| WebRTC DataChannel | 言い換えた本文 | ブラウザ間で交換する。直接接続できない場合は TURN が暗号化された通信を中継する |

## 2. 招待から接続まで

作成者のブラウザが推測しにくいランダムなルームIDを生成し、招待URLに含める。URLを持つ人が参加でき、本人確認は行わない。以下は通常の接続手順。開発モードでは両者が入室すると `local-ready` を通知し、WebRTC を使わず Durable Object が WebSocket で中継文を転送する。

```mermaid
sequenceDiagram
    participant A as 作成者 A
    participant D as ルームの Durable Object
    participant B as 招待された B
    A->>D: WebSocket で入室
    A-->>B: 招待URLを別の連絡手段で渡す
    B->>D: 同じルームIDで入室
    alt すでに満員
        D-->>B: 参加を拒否
    else 2人目として参加
        D-->>A: 相手の参加を通知
        A->>A: DataChannel を作成
        A->>D: SDP Offer
        D->>B: SDP Offer
        B->>D: SDP Answer
        D->>A: SDP Answer
        A->>D: Aの ICE 候補
        D->>B: Aの ICE 候補
        B->>D: Bの ICE 候補
        D->>A: Bの ICE 候補
        Note over A,B: DataChannel が開通
    end
```

DataChannel が開通すると中継文を送受信できる。

## 3. 発言の中継

各ブラウザは `POST /api/chat` に、本人とAIの履歴 `history`、中継文の送信履歴 `sent` と受信履歴 `received` をそれぞれ直近100件まで送る。

```mermaid
sequenceDiagram
    participant A as ブラウザ A
    participant API as 推論API
    participant B as ブラウザ B
    A->>API: trigger=user、Aの履歴「昨日はありがとう」
    API-->>A: Aへの返答と中継文「昨日のことに感謝しています」
    A->>B: 中継文のみ
    B->>API: trigger=received、Bの履歴と中継文
    API-->>B: Bへの返答「昨日のこと、感謝しているそうですよ」
```

- `user` では本人の最新発言を処理する。`reply` は本人にだけ表示し、`share` があれば `{ text }` を相手に送る。AIへの相談や共有範囲が曖昧な場合は `share: null` とするよう指示する。
- `received` では本人の入力を待たず、AIが届いた内容を本人に伝える。推論結果に中継文が含まれても破棄する。次に相手へ送れるのは本人が発言したときだけ。

Worker とブラウザの両方で出力を検証する。中継文は前後の空白を取り除いて1〜1000文字の本文のみを受け付け、個別履歴の本文と一致する場合は送信を拒否する。部分的な引用や私的な事情の混入は、この検証だけでは防げない。

## 4. 状態の寿命

| 状態 | 保持場所 | 破棄するタイミング |
| --- | --- | --- |
| 個別履歴、送受信した中継文 | 各ブラウザのメモリ | 本人の退出、再読み込み、タブを閉じたとき |
| 参加者と接続の対応 | Durable Object のメモリ | 一方の切断時に両者をルームから除き、もう一方の接続も閉じる |
| 推論の入出力 | Worker のリクエスト内 | リクエスト処理の終了時 |

Durable Object の WebSocket 休眠機能を使わない。再起動などで WebSocket が切れたら、ブラウザは DataChannel を閉じ、切断を表示して再入室を案内する。

会話やセッションを永続化しない。退出後に同じURLを開いても、以前の履歴は復元できない。自分が退出しても、すでに相手に届いた情報は相手のブラウザに残り得る。

Workers と AI Gateway のログ収集を無効にし、OpenAI API には `store: false` を指定する。外部サービスによる保持の例外は [README の保存とログの方針](./README.md#保存とログの方針) に記載する。

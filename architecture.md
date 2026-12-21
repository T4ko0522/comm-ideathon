# 双方向AI仲介チャットのアーキテクチャ

[aima](./README.md) では、自由入力は送信側で本人の視点のまま言い換え、Museの下書きは本人が確認した文を送る。受信側は届いた本文をそのまま表示する。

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
| HTTPS | 送信先、今回の本文、発言者付きの履歴、推論結果 | Hono が入出力を Zod で検証し、推論を依頼する |
| WebRTC DataChannel | 送信した本文 | ブラウザ間で交換する。直接接続できない場合は TURN が暗号化された通信を中継する |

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

## 3. 通常送信・相談・提案

ブラウザが操作と入力の先頭でモードを決め、`POST /api/chat` に `mode`、今回の本文 `text`、過去の発言 `history` を送る。履歴は対象の発言を時系列に並べた直近100件までとする。

| 入力 | モード | 履歴に含める発言 | 推論結果の扱い |
| --- | --- | --- | --- |
| 通常 | `relay` | 自分の入力 `self`、相手からの受信文 `partner` | `share` の本文だけを相手に送る |
| 先頭に `@AI` | `consult` | 通常の会話に加え、自分の相談 `consult` とAIの回答 `assistant` | `reply` を本人だけに表示する |
| Museの提案 | `suggest` | `self` と `partner` のみ | `suggestions` 3件を本人だけに表示する |

Museの提案は、受信時の返信候補（`reply`）、話題（`topic`）、気持ちからの作成（`feeling`）の3種類。気持ちの入力はその提案の生成時だけ送る。候補と気持ちは会話履歴に含めず、本人が確定した下書きだけを再推論せずに送信する。

Worker とブラウザの両方で、モードに対応する出力形式を検証する。通常送信で言い換えた本文は1〜1000文字とし、今回の原文と同じ場合は一度だけ言い換えを再要求する。再び同じ場合は送信しない。

## 4. 状態の寿命

| 状態 | 保持場所 | 破棄するタイミング |
| --- | --- | --- |
| 自分の入力、受信文、相談と回答 | 各ブラウザのメモリ | 本人の退出、再読み込み、タブを閉じたとき |
| 参加者と接続の対応 | Durable Object のメモリ | 一方の切断時に両者をルームから除き、もう一方の接続も閉じる |
| 推論の入出力 | Worker のリクエスト内 | リクエスト処理の終了時 |

Durable Object の WebSocket 休眠機能を使わない。再起動などで WebSocket が切れたら、ブラウザは DataChannel を閉じ、切断を表示して再入室を案内する。

会話やセッションを永続化しない。退出後に同じURLを開いても、以前の履歴は復元できない。自分が退出しても、すでに相手に届いた情報は相手のブラウザに残り得る。

Workers と AI Gateway のログ収集を無効にし、OpenAI API には `store: false` を指定する。外部サービスによる保持の例外は [README の保存とログの方針](./README.md#保存とログの方針) に記載する。

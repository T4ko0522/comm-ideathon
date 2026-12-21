# 双方向AI仲介チャットのアーキテクチャ

[README](./README.md) の方針に基づく実装前の設計。2人はそれぞれ自分のAIと話す。個別の会話履歴は各ブラウザが管理し、AIが共有用に抽出した希望・条件・提案や本人の回答だけを相手に自動送信する。

## 1. システム構成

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
| HTTPS | 推論に必要な会話、相手から届いた条件、AIの応答 | Hono が入出力を Zod で検証し、推論を依頼する |
| WebRTC DataChannel | 共有用の希望・条件・提案・回答 | ブラウザ間で交換する。直接接続できない場合は TURN が暗号化された通信を中継する |

## 2. 招待から接続まで

作成者のブラウザが推測しにくいランダムなルームIDを生成し、招待URLに含める。URLを持つ人が参加でき、本人確認は行わない。以下では Hono 経由の WebSocket 接続をまとめて示す。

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

Offer と Answer で通信条件を合意し、ICE 候補で接続先を交換する。候補の交換は条件の交渉と並行して進む。チャットの共有は DataChannel の開通後に開始する。

## 3. 発言から提案まで

AとBの担当AIは同じ推論APIを使う。各ブラウザが自分の会話履歴と受信した共有情報をリクエストに含めることで、担当AIごとに文脈を分ける。

```mermaid
sequenceDiagram
    participant A as ブラウザ A
    participant API as 推論API
    participant B as ブラウザ B
    A->>API: 「会いたいけど今月は金欠」＋ Aの文脈
    API-->>A: 本人への質問「予算はどのくらい？」、共有なし
    A->>API: 「2,000円以内かな」＋ Aの文脈
    API-->>A: 本人への返答 ＋ 共有条件「予算2,000円以内」
    A->>B: DataChannel で共有条件のみ送信
    B->>API: 受信した条件 ＋ Bの文脈「遠出はきつい」
    API-->>B: 本人への返答 ＋ 共有提案「近場のカフェ」
    B->>A: DataChannel で共有提案のみ送信
    A->>API: 受信した提案 ＋ Aの文脈
    API-->>A: 本人への提案「近くのカフェはどう？」
```

### 共有範囲を決める処理

推論結果を本人向けの `reply` と共有候補の `share` に分ける。以下は、相手への誤送信とAI同士の無限応答を防ぐための実装案。

```mermaid
flowchart TD
    I["推論結果"] --> V{"Zod の検証に成功？"}
    V -->|いいえ| E["送信せず本人にエラーを表示"]
    V -->|はい| R["reply を本人の画面に表示"]
    R --> S{"share がある？"}
    S -->|いいえ| F["次の入力を待つ"]
    S -->|はい| T{"今回の推論のきっかけ"}
    T -->|本人の発言| P["条件・提案・回答のいずれかを送信"]
    T -->|相手の条件| Q["提案のみ返信可能"]
    T -->|相手の提案や回答| F
    P --> F
    Q --> F
```

提案への同意や断りは、本人が意思を示したときに、その提案に対する回答として共有する。AIが本人に代わって合意することはない。

送信処理は `share` だけを受け取り、個別履歴や `reply` を参照しない。受信側でも共有データを検証し、AIへの指示として扱わない。型の検証だけでは、AIが共有文に私的な事情を含めるリスクは防げない。

## 4. 状態の寿命

| 状態 | 保持場所 | 破棄するタイミング |
| --- | --- | --- |
| 個別履歴、受信した条件・提案 | 各ブラウザのメモリ | 本人の退出、再読み込み、タブを閉じたとき |
| 参加者と接続の対応 | Durable Object のメモリ | WebSocket の切断時に該当者を除く。最後の退出でルーム状態を破棄 |
| 推論の入出力 | Worker のリクエスト内 | リクエスト処理の終了時 |

接続管理の実装案では、Durable Object の WebSocket 休眠機能を使わない。再起動などで WebSocket が切れたら、ブラウザは DataChannel を閉じ、再入室を案内する。

会話やセッションを永続化しない。退出後に同じURLを開いても、以前の履歴は復元できない。自分が退出しても、すでに相手に届いた情報は相手のブラウザに残り得る。

Workers と AI Gateway のログ収集を無効にし、OpenAI API には `store: false` を指定する。外部サービスによる保持の例外は [README の保存とログの方針](./README.md#保存とログの方針) に記載する。

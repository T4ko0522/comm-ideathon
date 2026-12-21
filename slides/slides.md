---
theme: default
title: aima
favicon: /pair.svg
lang: ja
colorSchema: light
fonts:
  provider: none
duration: 5min
transition: fade
layout: default
class: opening
---

<div>
  <h1>aima</h1>
  <p>二人の希望を聞いて、<br>AIが週末のプランを提案</p>
</div>
<img src="/pair.svg" alt="寄り添うピンクと紫の吹き出し" />

<!--
**0:00〜0:20**

- 友だちから遊びに誘われて、会いたいのに返事に困ったことはありませんか。今日は、そんなときに使える二人用チャット、aimaを紹介します。


**出典**

- apps/frontend/src/main.tsx、apps/frontend/src/pair.svg
-->

---
class: wishes-intro
---

<div>
  <h2>「どこでもいいよ」</h2>
  <p>そう答えた二人にも、本当は希望があります。</p>
  <dl>
    <dt>Aさん</dt>
    <dd>今月は金欠だけど、<br>会いたいな。</dd>
    <dt>Bさん</dt>
    <dd>最近ちょっと疲れてて、<br>遠出はきついな。</dd>
  </dl>
</div>

<!--
**0:20〜0:55**

- 週末に会う約束をした二人を想像してください。Aさんは予算が気になります。でも、今月のお財布事情まで話すのはちょっと恥ずかしい。Bさんも遠出は避けたいけれど、せっかく誘ってくれた相手に気を遣っています。
- 二人とも「どこでもいいよ」と答えたら、行き先を決めるのは難しくなります。二人がそれぞれのAIに相談するところから見てみましょう。


**出典**

- 元資料 ideathon-5min.pdf 1〜2ページ（利用場面）
-->

---
class: planning
---

<div class="scenario">週末の予定を決めるデモ　1 / 3　｜　架空の予定を使用</div>

# AIが二人のカレンダーから空き時間を探す

<div class="wishes">
  <div>
    <h3>Aさん</h3>
    <p>「500円以内で遊びたいな」</p>
    <div>10:00〜13:00　アルバイト</div>
    <strong>移動を含めて、14時から会えるよ。</strong>
  </div>
  <div>
    <h3>Bさん</h3>
    <p>「近場でのんびりしたいな」</p>
    <div>16:00〜17:00　駅前の美容院</div>
    <strong>駅の近くなら、15時半まで会えるよ。</strong>
  </div>
</div>

<!--
**0:55〜1:30**

- 架空のカレンダーを使って、週末の予定が決まるまでを見てみましょう。AさんとBさんは、自分のAIにだけ本音を話します。
- AIはそれぞれのカレンダーを見ます。Aさんは移動時間を入れて14時から。Bさんは美容院に間に合うように15時半まで。二人が何度も空き時間を聞き合う必要はありません。
-->

---
class: planning negotiation
---

<div class="scenario">週末の予定を決めるデモ　2 / 3</div>

# AI同士で待ち合わせの時間と場所を決める

<div class="exchange">
  <div><b>AさんのAI</b><span>土曜の14時から空いてるよ。一人500円以内でどう？</span></div>
  <div><b>BさんのAI</b><span>駅の近くなら15時半まで会えるよ。駅前公園はどうかな？</span></div>
  <div><b>AさんのAI</b><span>予報は晴れで22℃。公園を散歩するのにちょうどいいね。</span></div>
  <div><b>BさんのAI</b><span>公園の入口に、コーヒーを一杯450円で買えるお店があるよ。</span></div>
  <div><b>AさんのAI</b><span>じゃあ、14時に公園で集合。コーヒー片手に散歩で提案しよう！</span></div>
</div>

<!--
**1:30〜2:00**

- この間、二人は返信しなくて大丈夫です。AI同士が、空き時間、予算、移動範囲をすり合わせます。金欠や疲れといった事情、予定の名前は相手に渡しません。
- 天気や近くのお店まで調べると、二人が無理なく会えるプランが一つにまとまります。天気や価格も説明用の架空の例です。
-->

---
class: planning result
---

<div class="scenario">週末の予定を決めるデモ　3 / 3</div>

# 二人が「これで決定」を押せば、約束成立

<WeekendPlan />

<!--
**2:00〜2:30**

- 二人の画面に同じ提案が届きます。土曜の14時から90分間、駅前公園をコーヒー片手にお散歩。これなら予算にも収まり、次の予定にも間に合います。
- 「別のプランを探す」で別案を表示できます。「これで決定」を押すと、相手の賛成を待って予定が決まる様子を再現します。実際の予約やカレンダーへの登録は行いません。
-->

---
class: mechanism
---

# AIにだけ相談して、返信を選べる

<table>
  <thead><tr><th></th><th>AIに相談</th><th>返信案を選んで送信</th><th>通常送信</th></tr></thead>
  <tbody>
    <tr><th>操作</th><td>先頭に @AI</td><td>候補を選び、文を確認</td><td>自分で入力</td></tr>
    <tr><th>相手に届く内容</th><td>何も届かない</td><td>確認して送った文</td><td>AIが言い換えた文</td></tr>
  </tbody>
</table>
<p>「今月は金欠」とAIに相談して、相手には<br>「一人500円以内で遊べるところにしよう！」と送れます。</p>
<RenderWhen context="main"><DemoVideo /></RenderWhen>

<!--
**2:30〜3:35（動画50秒を含む）**

- 先ほどのデモでは、予定や天気、お店の情報を使った自動調整を再現しました。続いて、実際のチャットで、事情はAIにだけ話して、希望を相手に伝える方法を紹介します。
- 2:45を目安にデモ動画を再生します。動画では、別の例として、@AI で予算を相談し、通常送信で希望を伝える様子を紹介します。デモ用にAIの応答を固定しています。

**出典**

- apps/frontend/src/main.tsx、apps/frontend/src/chat/session.ts、packages/contracts/src/chat.ts
-->

---
class: stack
---

# aimaの技術スタック

```mermaid
%%{init: {"theme":"base","htmlLabels":false,"themeVariables":{"fontSize":"20px","fontFamily":"Noto Sans JP Variable, sans-serif","lineColor":"#586161","edgeLabelBackground":"#ffffff","primaryTextColor":"#202626"},"flowchart":{"wrappingWidth":280,"curve":"linear","nodeSpacing":92,"rankSpacing":64,"padding":16}}}%%
flowchart LR
  A["自分の画面<br/>React"] <-->|メッセージ<br/>WebRTC| B["相手の画面<br/>React"]
  A <-->|接続 WSS<br/>AI相談 HTTPS| W["Cloudflare Workers<br/>Hono・Zod"]
  W <-->|接続管理| D["Durable Objects"]
  W <-->|AI相談| G["AI Gateway<br/>↓<br/>OpenAI API"]
  classDef default fill:#f3f5f5,stroke:#586161,color:#202626,stroke-width:1.5px
  classDef client fill:#e7f4f0,stroke:#11685f,color:#11685f,stroke-width:1.5px
  class A,B client
```

<!--
**3:35〜4:05**

- 二人の画面はReactで作っています。相手に送る本文は、上の矢印のようにWebRTCでブラウザー間を行き来します。直接つながらないときはTURNが中継します。
- 接続の準備はWSS、AIへの相談はHTTPSでCloudflare Workersが受け付けます。Honoでリクエストを振り分け、Zodでデータを検証します。ルームごとの接続はDurable Objectsが管理し、相談や返信案の生成にはAI Gateway経由でOpenAI APIを使います。

**出典**

- apps/frontend/src/rtc/connect.ts、apps/backend/src/worker.ts、apps/backend/src/room/room.ts
- apps/backend/src/chat/inference.ts、packages/contracts/src/chat.ts、vite.config.ts、cloudflare.config.ts
-->

---
class: caution
---

# 通常送信の前に気をつけること

<p class="quote">「今月は金欠だから、<br>　2,000円以内でもいい？」</p>

<p>こう書くと、金欠という事情も相手に伝わる可能性があります。<br>AIが言い換えた文は、本人が確認する前に届きます。</p>

<small>AIの処理のため、会話はCloudflareとOpenAIに送られます。<br>外部サービスに記録が残る場合があります。</small>

<!--
**4:05〜4:30**

- 先ほどとの違いに注目してください。今回は金欠という事情まで、普通のメッセージに書いています。言い換えは元の意図を保つように設計しているので、この事情も伝わり得ます。AIが意図を取り違える可能性もあります。
- 相手に話したくない事情は相談の中だけにとどめます。また、相談の内容もAIの処理に使います。退出や再読み込みでブラウザーの会話履歴は消えますが、外部サービスに記録が残る場合があります。


**出典**

- apps/frontend/src/main.tsx の使い方、apps/frontend/src/chat/session.ts、apps/backend/src/chat/prompt.ts
-->

---
class: picture closing
---

<div>
  <h2>「どこでもいいよ」から<br>「公園に行こう！」へ</h2>
  <p>一人500円以内で、駅の近く。<br>二人の希望が重なったのは、<br>駅前公園でのお散歩。</p>
  <p>土曜の14時に待ち合わせ。<br>15時半には、またね。</p>
  <p>事情はAIにだけ話して、<br>二人に合う約束ができます。</p>
</div>
<img src="/cafe.jpg" alt="近所のカフェで話す二人" />

<!--
**4:30〜4:50（予備10秒）**

- 最初は「どこでもいいよ」と言っていた二人。予算と場所の希望を伝えたら、土曜の午後に駅前公園を散歩する約束ができました。金欠や疲れのことまで説明しなくても、二人とも無理なく楽しめます。

**出典**

- 元資料 ideathon-5min.pdf 7ページ（イラスト）
-->

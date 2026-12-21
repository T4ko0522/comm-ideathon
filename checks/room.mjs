import { chromium } from "playwright";
import assert from "node:assert/strict";
const baseURL = process.env.BASE_URL ?? "http://localhost:5173/";
const local = ["localhost", "127.0.0.1", "[::1]"].includes(
  new URL(baseURL).hostname,
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
});
try {
  const page = async (url) => {
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    if (local)
      await p.addInitScript(() => {
        window.RTCPeerConnection = undefined;
      });
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto(url);
    return p;
  };
  const a = await page(baseURL);
  await a.getByText("ルームをつくる").click();
  const link = await a.getByLabel("招待リンク").inputValue();
  const b = await page(link);
  for (const p of [a, b])
    await p.getByPlaceholder("メッセージを入力").waitFor();
  // Only the inference HTTP boundary is intercepted. The room transport is real.
  const requestsA = [],
    requestsB = [];
  for (const [p, requests, share] of [
    [a, requestsA, "明日空いてる？"],
    [b, requestsB, "午後なら空いてるよ！"],
  ]) {
    await p.route("**/api/chat", (route) => {
      const input = route.request().postDataJSON();
      requests.push(input);
      if (input.mode === "suggest")
        return route.fulfill({
          json: {
            suggestions: [
              { label: "気軽に誘う", text: "一緒にお茶しない？" },
              { label: "短く聞く", text: "少し話せる？" },
              { label: "日を改める", text: "また今度にしようか？" },
            ],
          },
        });
      return route.fulfill({
        json:
          input.mode === "consult"
            ? { reply: "午後の予定だけ返そう。" }
            : { share: { text: share } },
      });
    });
  }
  async function send(p, text) {
    await p.getByPlaceholder("メッセージを入力").fill(text);
    await p.getByLabel("送信", { exact: true }).click();
  }
  await send(a, "明日暇？");
  await b.getByText("明日空いてる？", { exact: true }).waitFor();
  const option = (p) =>
    p.getByRole("button", { name: "提案「気軽に誘う」を編集" });
  await option(b).waitFor();
  const history = [{ role: "partner", text: "明日空いてる？" }];
  assert.deepEqual(requestsB.shift(), {
    mode: "suggest",
    kind: "reply",
    history,
    text: "",
  });
  assert.equal(await a.getByRole("log").innerText(), "明日暇？");
  await b.getByPlaceholder("メッセージを入力").fill("@AI");
  assert.ok(await b.getByLabel("送信", { exact: true }).isDisabled());
  await b.getByText("AIに相談 · 自分だけ").waitFor();
  await send(b, "@AI 午前は面接。どう返す？");
  await b.getByText("午後の予定だけ返そう。").waitFor();
  await send(b, "午後なら空いてる！");
  await a.getByText("午後なら空いてるよ！", { exact: true }).waitFor();
  await option(a).waitFor();
  assert.deepEqual(requestsB, [
    { mode: "consult", history, text: "午前は面接。どう返す？" },
    { mode: "relay", history, text: "午後なら空いてる！" },
  ]);
  assert.deepEqual(
    requestsA.filter((r) => r.mode !== "suggest"),
    [{ mode: "relay", history: [], text: "明日暇？" }],
  );
  assert.doesNotMatch(await a.getByRole("log").innerText(), /面接|予定だけ/);
  assert.equal(await b.getByLabel("AIからの返答", { exact: true }).count(), 1);
  await option(a).click();
  const draft = a.getByLabel("提案の下書き", { exact: true });
  assert.equal(await draft.inputValue(), "一緒にお茶しない？");
  await draft.fill("午後、公園で会わない？");
  assert.equal(await b.getByText("一緒にお茶しない？").count(), 0);
  const count = requestsA.length;
  await a.getByRole("button", { name: "この言葉で送る" }).click();
  await b.getByText("午後、公園で会わない？", { exact: true }).waitFor();
  assert.equal(requestsA.length, count);
  await b.getByRole("button", { name: "気持ちを言葉に" }).click();
  await b
    .getByLabel("自分だけの気持ち", { exact: true })
    .fill("金欠だけど会いたい");
  await b.getByRole("button", { name: "言葉を考える" }).click();
  await option(b).waitFor();
  assert.equal(requestsB.at(-1).kind, "feeling");
  await b.getByRole("button", { name: "提案を閉じる" }).click();
  await b.getByRole("button", { name: "話題を見つける" }).click();
  await option(b).waitFor();
  assert.equal(requestsB.at(-1).kind, "topic");
  assert.doesNotMatch(JSON.stringify(requestsB.at(-1)), /金欠|面接|予定だけ/);
  assert.doesNotMatch(
    await a.getByRole("log").innerText(),
    /金欠|面接|予定だけ/,
  );
  const c = await page(link);
  await c.getByText("ルームは満員です").waitFor();
  await b.getByText("退出する").click();
  await a.getByText(/退出しました|接続が切れました/).waitFor();
  assert.equal(await a.locator("textarea").count(), 0);
  console.log("入室・双方向の中継・非公開相談・満員・退出 OK");
} finally {
  await browser.close();
}

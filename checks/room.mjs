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
    await p.getByPlaceholder("AIにメッセージを送る").waitFor();
  // Only the inference HTTP boundary is intercepted. The room transport is real.
  const fromA = { text: "昨日話せたことを喜んでいます。" };
  const fromB = { text: "またお話ししたいそうです。" };
  const requestsA = [],
    requestsB = [];
  await a.route("**/api/chat", (route) => {
    const input = route.request().postDataJSON();
    requestsA.push(input);
    return route.fulfill({
      json:
        input.trigger === "user"
          ? { reply: "うれしかったことを伝えますね。", share: fromA }
          : { reply: "また話したいそうですよ。", share: null },
    });
  });
  await b.route("**/api/chat", (route) => {
    const input = route.request().postDataJSON();
    requestsB.push(input);
    return route.fulfill({
      json:
        input.trigger === "user"
          ? { reply: "また話したいと伝えますね。", share: fromB }
          : {
              reply: "昨日話せてうれしかったそうですよ。",
              share: { text: "勝手な返事" },
            },
    });
  });
  await a.locator("textarea").fill("昨日話せてめっちゃうれしかった");
  await a.getByLabel("送信").click();
  await b.getByText("昨日話せてうれしかったそうですよ。").waitFor();
  assert.deepEqual(requestsB, [
    { history: [], trigger: "received", received: [fromA], sent: [] },
  ]);
  assert.equal(
    await b.getByRole("log").innerText(),
    "昨日話せてうれしかったそうですよ。",
  );
  await b.locator("textarea").fill("また話そうね");
  await b.getByLabel("送信").click();
  await a.getByText("また話したいそうですよ。").waitFor();
  assert.deepEqual(
    requestsA.map((input) => input.trigger),
    ["user", "received"],
  );
  assert.deepEqual(requestsA[1].received, [fromB]);
  assert.deepEqual(requestsA[1].sent, [fromA]);
  assert.equal(await a.getByText("また話そうね").count(), 0);
  const c = await page(link);
  await c.getByText("ルームは満員です").waitFor();
  await b.getByText("退出する").click();
  await a.getByText(/退出しました|接続が切れました/).waitFor();
  assert.equal(await a.locator("textarea").count(), 0);
  console.log("入室・双方向の中継・受信時のAI発言・満員・退出 OK");
} finally {
  await browser.close();
}

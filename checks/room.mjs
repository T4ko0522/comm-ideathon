import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
});
try {
  const page = async (url) => {
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto(url);
    return p;
  };
  const a = await page(process.env.BASE_URL ?? "http://localhost:5173/");
  await a.getByText("ルームをつくる").click();
  const link = await a.getByLabel("招待リンク").inputValue();
  const b = await page(link);
  for (const p of [a, b])
    await p.getByPlaceholder("AIにメッセージを送る").waitFor();
  // Only the inference HTTP boundary is intercepted. WebRTC carries shared data between browsers.
  const received = [];
  await a.route("**/api/chat", (route) => {
    const input = route.request().postDataJSON();
    const result =
      input.trigger === "user"
        ? {
            reply: "予算を共有しました",
            share: { kind: "condition", text: "予算2000円" },
          }
        : { reply: "カフェはどうですか？", share: null };
    return route.fulfill({ json: result });
  });
  await b.route("**/api/chat", (route) => {
    received.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        reply: "提案しました",
        share: { kind: "proposal", text: "カフェ" },
      },
    });
  });
  await a.locator("textarea").fill("私的な事情で2000円まで");
  await a.getByLabel("送信").click();
  await a.getByText("カフェはどうですか？").waitFor();
  assert.deepEqual(received, [
    {
      history: [],
      trigger: "condition",
      received: [{ kind: "condition", text: "予算2000円" }],
      sent: [],
    },
  ]);
  const c = await page(link);
  await c.getByText("ルームは満員です").waitFor();
  await b.getByText("退出する").click();
  await a.getByText(/退出しました|接続が切れました/).waitFor();
  assert.equal(await a.locator("textarea").count(), 0);
  console.log("入室・接続・満員・退出 OK");
} finally {
  await browser.close();
}

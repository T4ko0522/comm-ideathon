import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  Check,
  CircleHelp,
  Copy,
  LockKeyhole,
  LogOut,
  Plus,
  X,
} from "lucide-react";
import { chatModel } from "@aima/contracts/chat";
import { join, type View } from "./chat/session.ts";
import { Button } from "./components/button.tsx";
import pair from "./pair.svg";
import "./style.css";

function Help() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="ghost" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={18} />
        使い方
      </Button>
      <dialog ref={dialog}>
        <Button
          className="absolute right-3 top-3"
          variant="ghost"
          aria-label="閉じる"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </Button>
        <h2>使い方</h2>
        <ol className="list-decimal pl-5 space-y-3 my-5">
          <li>
            ルームをつくり、招待リンクを相手に送ります。リンクを知っている人が参加できます。
          </li>
          <li>
            相手に伝えたいことをAIに話します。AIが言い換えて、自動で相手に届けます。
          </li>
          <li>
            相手から言葉が届くと、AIがあなたに話しかけます。返事もAIに話してください。
          </li>
        </ol>
        <p>
          AIが意図を取り違えることがあります。相手に知られたくない情報は入力しないでください。
        </p>
        <p>
          退出や再読み込みで履歴は消えます。推論のため会話をCloudflareとOpenAIに送ります。外部サービスに記録が残る場合があります。
        </p>
      </dialog>
    </>
  );
}
function Home() {
  return (
    <main>
      <img src={pair} alt="" />
      <h1>
        あなたの言葉を、
        <br />
        AIが相手に届けます。
      </h1>
      <p>
        ふたりはそれぞれAIと話します。
        <br />
        AIが気持ちをくみ取り、言い換えて伝えます。
      </p>
      <Button
        className="start"
        onClick={() => {
          location.hash = crypto.randomUUID().replaceAll("-", "");
        }}
      >
        <Plus size={22} />
        ルームをつくる
      </Button>
      <small>
        <LockKeyhole size={14} />
        登録不要・会話履歴は保存されません
      </small>
    </main>
  );
}
function Invite() {
  const [label, set] = useState("リンクをコピー");
  const field = useRef<HTMLInputElement>(null);
  return (
    <main>
      <img src={pair} alt="" />
      <h2>相手の参加を待っています</h2>
      <p>招待リンクを話したい相手に送ってください。</p>
      <input
        readOnly
        aria-label="招待リンク"
        ref={field}
        onFocus={(e) => e.target.select()}
        value={location.href}
      />
      <Button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            set("コピーしました");
          } catch {
            field.current?.select();
            set("選択したURLをコピーしてください");
          }
        }}
      >
        {label === "コピーしました" ? <Check /> : <Copy size={18} />}
        {label}
      </Button>
    </main>
  );
}
function Room({ id }: { id: string }) {
  const [view, set] = useState<View>({
    status: "connecting",
    messages: [],
    busy: false,
    error: "",
  });
  const session = useRef<ReturnType<typeof join> | null>(null);
  const [draft, edit] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const current = join(id, set);
    session.current = current;
    const leave = () => current.close();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [view]);
  if (view.status === "waiting") return <Invite />;
  if (view.status !== "open")
    return (
      <main>
        <h2>
          {
            {
              full: "ルームは満員です",
              connecting: "接続しています…",
              closed: "接続が切れました",
              left: "相手が退出しました",
            }[view.status]
          }
        </h2>
        {view.status !== "connecting" && (
          <Button onClick={() => location.reload()}>再入室する</Button>
        )}
      </main>
    );
  function send() {
    if (!draft.trim() || view.busy) return;
    session.current?.send(draft.trim());
    edit("");
  }
  return (
    <section>
      <h2 className="text-center">{chatModel}</h2>
      <small>
        <LockKeyhole size={14} />
        AIが言い換えた内容を相手に届けます
      </small>
      <div className="grow overflow-auto" role="log">
        {!view.messages.length && (
          <div className="empty">
            <img src={pair} alt="" />
            <h2>相手に何を伝えたいですか？</h2>
          </div>
        )}
        {view.messages.map((m, i) => (
          <div key={i} className={m.role}>
            {m.text}
          </div>
        ))}
        {view.busy && <p>考えています…</p>}
        {view.error && <p role="alert">{view.error}</p>}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          rows={2}
          maxLength={4000}
          placeholder="AIにメッセージを送る"
          value={draft}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <Button disabled={!draft.trim() || view.busy} aria-label="送信">
          <ArrowUp />
        </Button>
      </form>
    </section>
  );
}
function App() {
  const [hash, set] = useState(location.hash);
  useEffect(() => {
    const change = () => set(location.hash);
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return (
    <>
      <header>
        <a href="/" className="brand">
          <i />
          aima
        </a>
        <div className="flex">
          <Help />
          {hash && (
            <Button variant="ghost" asChild>
              <a href="/">
                <LogOut size={17} />
                退出する
              </a>
            </Button>
          )}
        </div>
      </header>
      {!hash ? (
        <Home />
      ) : /^#[a-f0-9]{32}$/.test(hash) ? (
        <Room key={hash} id={hash.slice(1)} />
      ) : (
        <main>招待リンクが無効です</main>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  Check,
  CircleHelp,
  Copy,
  LockKeyhole,
  LogOut,
  MessageCirclePlus,
  X,
} from "lucide-react";
import { join, parseDraft, type View } from "./chat/session.ts";
import { Button } from "./components/button.tsx";
import { Muse } from "./Muse.tsx";
import pair from "./pair.svg?no-inline";
import "./style.css";

function Help() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="ghost" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={18} />
        使い方
      </Button>
      <dialog ref={dialog} aria-labelledby="help-title">
        <Button
          className="absolute right-3 top-3"
          variant="ghost"
          aria-label="閉じる"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </Button>
        <h2 id="help-title">使い方</h2>
        <ol className="list-decimal pl-5 space-y-3 my-5">
          <li>
            ルームをつくり、招待リンクを相手に送ります。リンクを知っている人が参加できます。
          </li>
          <li>
            相手にメッセージを送ります。言葉のニュアンスを保ちながら、自然な表現に整えて届きます。
          </li>
          <li>
            返事に迷ったらMuseの候補から選びます。話題や本音をもとに言葉を考えることもできます。候補は編集してから、自分で送信します。
          </li>
          <li>
            AIに相談したいときは、先頭に @AI
            を付けて送ります。相談とAIの返答は相手に送られません。
          </li>
        </ol>
        <p>
          通常のメッセージは相手に送られます。AIが意図を取り違えることもあります。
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
    <main className="home">
      <figure aria-label="言い換えの例">
        <div className="phrase original">
          <span>あなたの画面</span>
          昨日話せて
          <br />
          めっちゃうれしかった
        </div>
        <svg
          className="thread"
          viewBox="0 0 140 62"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 39C49 69 91 5 65 7C37 9 75 81 133 23m-18 1 19-3-2 18"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="phrase delivered">
          <span>相手の画面</span>
          昨日話せたのが
          <br />
          すごく嬉しかった！
        </div>
        <img className="sender" src={pair + "#left"} alt="" />
        <img className="receiver" src={pair + "#right"} alt="" />
      </figure>
      <div className="intro">
        <h1>ふたりの言葉をつなぐチャット</h1>
        <p>
          AIがあなたの口調を残しながら、
          <br className="compact-break" />
          自然な言葉に整えて届けます。
          <br />
          返事に迷ったら、Museが次の言葉を一緒に考えます。
        </p>
        <Button
          className="start"
          onClick={() => {
            location.hash = crypto.randomUUID().replaceAll("-", "");
          }}
        >
          <MessageCirclePlus size={20} />
          ルームをつくる
        </Button>
        <small>
          <LockKeyhole size={14} />
          登録不要。退出すると履歴は消えます。
        </small>
      </div>
    </main>
  );
}
function Invite() {
  const [label, set] = useState("リンクをコピー");
  const field = useRef<HTMLInputElement>(null);
  return (
    <main className="invite">
      <img src={pair} alt="" />
      <div className="waiting" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <h2>相手の参加を待っています</h2>
      <p>招待リンクを相手に送ってください。</p>
      <div className="share-link">
        <input
          readOnly
          aria-label="招待リンク"
          ref={field}
          onFocus={(e) => e.target.select()}
          value={location.href}
        />
        <Button
          aria-live="polite"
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
      </div>
    </main>
  );
}
function Room({ id }: { id: string }) {
  const [view, set] = useState<View>({
    status: "connecting",
    messages: [],
    busy: false,
    error: "",
    muse: null,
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
      if (session.current === current) session.current = null;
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
  const destination = parseDraft(draft);
  async function send() {
    const current = session.current;
    if (!destination.text || view.busy || !current) return;
    const submitted = draft;
    edit("");
    const sent = await current.send(submitted);
    if (!sent && session.current === current)
      edit((value) => value || submitted);
  }
  return (
    <section>
      <div className="grow overflow-auto" role="log">
        {!view.messages.length && (
          <div className="empty">
            <img src={pair} alt="" />
            <h2>何から話そう？</h2>
          </div>
        )}
        {view.messages.map((m, i) => (
          <div
            key={i}
            className={`message ${m.role}`}
            aria-label={
              {
                self: "あなた",
                partner: "相手",
                consult: "AIへの相談",
                assistant: "AIからの返答",
              }[m.role]
            }
          >
            {(m.role === "consult" || m.role === "assistant") && (
              <span className="message-label">
                <LockKeyhole size={12} />
                {m.role === "consult" ? "AIへの相談" : "AI"}
              </span>
            )}
            {m.text}
          </div>
        ))}
        {view.busy && (
          <p role="status" aria-label="処理中">
            …
          </p>
        )}
        {view.error && <p role="alert">{view.error}</p>}
        <div ref={end} />
      </div>
      <Muse
        muse={view.muse}
        busy={view.busy}
        suggest={(kind, text) =>
          session.current?.suggest(kind, text) ?? Promise.resolve()
        }
        dismiss={() => session.current?.dismiss()}
        sendSuggestion={(text) =>
          session.current?.sendSuggestion(text) ?? false
        }
      />
      <div className="composer" data-mode={destination.mode}>
        <div className="destination" aria-live="polite">
          {destination.mode === "consult" ? (
            <>
              <LockKeyhole size={13} />
              <span>AIに相談 · 自分だけ</span>
            </>
          ) : (
            <>
              <span>相手へ</span>
              <span className="destination-hint">@AI で自分だけの相談</span>
            </>
          )}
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
            placeholder="メッセージを入力"
            aria-label={
              destination.mode === "consult"
                ? "AIへの相談を入力"
                : "相手へのメッセージを入力"
            }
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
          <Button disabled={!destination.text || view.busy} aria-label="送信">
            <ArrowUp />
          </Button>
        </form>
      </div>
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
          <svg viewBox="0 0 48 34" aria-hidden="true">
            <path
              fill="var(--mauve)"
              d="M2 17C2 7 11 2 20 3c10 1 13 9 9 17-4 7-12 8-17 7L3 32l2-9Z"
            />
            <path
              fill="var(--pink)"
              d="M46 17C46 7 37 2 28 3c-10 1-13 9-9 17 4 7 12 8 17 7l9 5-2-9Z"
            />
          </svg>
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

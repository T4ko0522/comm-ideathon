import { useState } from "react";
import { LockKeyhole, RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "./components/button.tsx";
import type { SuggestionKind } from "@aima/contracts/chat";
import type { View } from "./chat/session.ts";

type Props = {
  muse: View["muse"];
  busy: boolean;
  suggest: (kind: SuggestionKind, text?: string) => Promise<void>;
  dismiss: () => void;
  sendSuggestion: (text: string) => boolean;
};

export function Muse({ muse, busy, suggest, dismiss, sendSuggestion }: Props) {
  const [feeling, setFeeling] = useState("");
  const [showFeeling, setShowFeeling] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [source, setSource] = useState("");

  function close() {
    dismiss();
    setDraft(null);
    setShowFeeling(false);
    setFeeling("");
    setSource("");
  }
  function generateFeeling() {
    if (!feeling.trim()) return;
    setSource(feeling.trim());
    setShowFeeling(false);
    void suggest("feeling", feeling.trim());
  }
  return (
    <aside className="muse" aria-label="Muse">
      <div className="muse-heading">
        <span>
          <Sparkles size={14} />
          Muse
        </span>
        <span className="muse-private">
          <LockKeyhole size={12} />
          提案は自分だけ
        </span>
        {muse && !showFeeling && (
          <button
            type="button"
            className="muse-alternate"
            disabled={muse.loading}
            onClick={() =>
              void suggest(
                muse.kind,
                muse.kind === "feeling" ? source : undefined,
              )
            }
          >
            <RefreshCw size={12} />
            別案
          </button>
        )}
        {(muse || showFeeling || draft !== null) && (
          <button type="button" aria-label="提案を閉じる" onClick={close}>
            <X size={16} />
          </button>
        )}
      </div>
      {muse && !showFeeling && (
        <div className="muse-suggestions">
          {muse.loading && <p role="status">言葉を考えています…</p>}
          {muse.error && <p role="alert">{muse.error}</p>}
          {muse.suggestions.length > 0 && (
            <div className="muse-chips">
              {muse.suggestions.map((suggestion, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`提案「${suggestion.label}」を編集`}
                  onClick={() => {
                    setDraft(suggestion.text);
                    setShowFeeling(false);
                  }}
                >
                  {suggestion.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {draft !== null && !showFeeling && (
        <form
          className="muse-draft"
          onSubmit={(event) => {
            event.preventDefault();
            if (sendSuggestion(draft)) {
              setDraft(null);
              setShowFeeling(false);
              setFeeling("");
              setSource("");
            }
          }}
        >
          <label htmlFor="muse-draft">相手に送る下書き</label>
          <textarea
            id="muse-draft"
            aria-label="提案の下書き"
            rows={2}
            maxLength={1000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" disabled={!draft.trim() || busy}>
            この言葉で送る
          </Button>
        </form>
      )}
      {showFeeling && (
        <form
          className="muse-feeling"
          onSubmit={(event) => {
            event.preventDefault();
            generateFeeling();
          }}
        >
          <label htmlFor="muse-feeling">本音をもとに、伝え方を考える</label>
          <textarea
            id="muse-feeling"
            aria-label="自分だけの気持ち"
            placeholder="うまく言えない気持ちを書いてみて"
            maxLength={1000}
            rows={2}
            value={feeling}
            onChange={(event) => setFeeling(event.target.value)}
          />
          <p>ここに書いた内容は相手に送られません。</p>
          <Button type="submit" disabled={!feeling.trim() || muse?.loading}>
            言葉を考える
          </Button>
        </form>
      )}
      {draft === null && !showFeeling && (
        <div className="muse-actions">
          <button
            type="button"
            disabled={muse?.loading}
            onClick={() => void suggest("topic")}
          >
            話題を見つける
          </button>
          <button
            type="button"
            aria-expanded={showFeeling}
            onClick={() => setShowFeeling((show) => !show)}
          >
            気持ちを言葉に
          </button>
        </div>
      )}
    </aside>
  );
}

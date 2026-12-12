import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { chat } from "../api/client";
import type { ChatPlan, ChatResponse, ChatTurn, DesignChange, NeedField } from "../api/types";
import { GeminiSpark } from "../components/Gemini";
import { Label } from "../components/Label";
import { changesText, designSummary, lowerFirst } from "../lib/design";
import { loadChat, saveChat } from "../lib/firebase";
import { formatPct, formatPkr } from "../lib/format";
import { chatPlanFromQuery, requestToQuery } from "../lib/plan";
import { geminiUnavailable, saveAnswer, savedAnswer } from "../lib/savedAnswers";
import { useTitle } from "../lib/useTitle";
import { BEHAVIOURS, cityName, FACINGS, STATIONS, WINDOW_SIZES } from "../lib/vocab";

type Message = { role: "user"; text: string } | { role: "assistant"; response: ChatResponse };

// A reply reused from an earlier identical question carries this prefix on `model`.
const SAVED = "saved: ";

// Quick replies for the details the assistant still needs. Budget is free text.
const QUICK_REPLIES: Record<NeedField, string[]> = {
  station: STATIONS.map((s) => s.city),
  behaviour: BEHAVIOURS.map((b) => b.title),
  budget_pkr: [],
  plot_facing: [...FACINGS.map((f) => f.name), "Don't know"],
  current_wwr: WINDOW_SIZES.map((w) => w.name),
};

const EXAMPLES = [
  "Lahore mein naya ghar bana rahe hain, budget 5 lakh, shaam se subah tak poore ghar mein AC chalta hai",
  "We're building in Karachi with a 3 lakh budget. Both of us work, AC runs from 6 pm to midnight.",
];

// When the chat opens from a results page, it starts on that plan.
const PLAN_EXAMPLES = [
  "Make the windows large. How much will my bill change?",
  "Which direction should my house face, and why?",
  "Skip the overhangs. What does that do to my bill?",
];

const TOOL_NAMES: Record<string, string> = {
  recommend_plan: "planner",
  preview_design_change: "design change",
  compare_cities: "city comparison",
  compare_facings: "facing comparison",
};

// The chat this browser is in the middle of; it's saved in Firestore and reopened on the next visit.
const CHAT_KEY = "climateplot.chat";

export function Chat() {
  const [params] = useSearchParams();
  const [startPlan] = useState(() => chatPlanFromQuery(params));
  useTitle(startPlan ? `Ask Gemini about your ${cityName(startPlan.inputs.station)} plan` : "Ask Gemini");
  // A chat opened from a results page starts fresh on that plan; otherwise the last chat comes back.
  const [resumeId] = useState(() => (startPlan ? null : localStorage.getItem(CHAT_KEY)));
  const [chatId, setChatId] = useState(() => resumeId ?? crypto.randomUUID());
  const [restoring, setRestoring] = useState(resumeId !== null);
  const [storeNote, setStoreNote] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [plan, setPlan] = useState<ChatPlan | null>(startPlan);
  const [locale, setLocale] = useState<"en" | "ur">("en");
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!resumeId) return;
    let live = true;
    loadChat<Message>(resumeId)
      .then((saved) => {
        if (!live || !saved) return;
        setMessages(saved.messages);
        setPlan(saved.plan);
        setLocale(saved.locale);
      })
      .catch(() => live && setStoreNote("Your last chat couldn't be loaded."))
      .finally(() => live && setRestoring(false));
    return () => {
      live = false;
    };
  }, [resumeId]);

  const send = useMutation({
    mutationFn: async ({ message, history }: { message: string; history: ChatTurn[]; before: Message[] }) => {
      const asked = { locale, message, history, plan };
      try {
        const response = await chat({ session_id: sessionId, ...asked });
        saveAnswer("chat", asked, response);
        return response;
      } catch (err) {
        const saved = geminiUnavailable(err) ? savedAnswer<ChatResponse>("chat", asked) : null;
        if (!saved) throw err;
        return { ...saved, model: SAVED + saved.model };
      }
    },
    onSuccess: (response, { message, before }) => {
      const next: Message[] = [...before, { role: "user", text: message }, { role: "assistant", response }];
      setSessionId(response.session_id);
      setPlan(response.plan);
      setMessages(next);
      saveChat(chatId, { locale, plan: response.plan, messages: next })
        .then(() => {
          localStorage.setItem(CHAT_KEY, chatId);
          setStoreNote(null);
        })
        .catch(() => setStoreNote("This chat couldn't be saved, so it won't be here next time."));
    },
  });

  const submit = (text: string) => {
    const message = text.trim();
    if (!message || send.isPending) return;
    // The server keeps no memory between turns, so every turn carries the conversation so far.
    const history = messages.map<ChatTurn>((m) =>
      m.role === "user" ? { role: "user", text: m.text } : { role: "assistant", text: m.response.reply },
    );
    setMessages((m) => [...m, { role: "user", text: message }]);
    setDraft("");
    send.mutate({ message, history, before: messages });
  };

  const newChat = () => {
    send.reset();
    setMessages([]);
    setPlan(startPlan);
    setSessionId(null);
    setChatId(crypto.randomUUID());
    setStoreNote(null);
    localStorage.removeItem(CHAT_KEY);
  };

  const last = messages.at(-1);
  const needs = last?.role === "assistant" && !send.isPending ? last.response.needs : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-5 py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <GeminiSpark className="size-7" />
          {startPlan ? "Ask Gemini about your plan" : "Ask Gemini about your house"}
        </h1>
        <div role="group" aria-label="Reply language" className="flex rounded-md border border-line text-sm">
          {(["en", "ur"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={locale === l}
              onClick={() => setLocale(l)}
              className={`px-3 py-1 ${locale === l ? "bg-shade text-paper" : "text-ink-soft"}`}
            >
              {l === "en" ? "English" : <span lang="ur">اردو</span>}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-ink-soft">
        Write in English, Urdu or Roman Urdu. The assistant runs the same calculations as the planner, and every
        number in its reply is checked against them.
      </p>
      {(messages.length > 0 || storeNote) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {messages.length > 0 && (
            <button type="button" onClick={newChat} className="font-semibold text-shade underline underline-offset-2">
              Start a new chat
            </button>
          )}
          {storeNote && <span className="text-alert">{storeNote}</span>}
        </div>
      )}

      {startPlan && (
        <p className="mt-4 rounded-md border border-line bg-paper px-4 py-3 text-sm">
          Your plan: {cityName(startPlan.inputs.station)}, budget {formatPkr(startPlan.inputs.budget_pkr)}. Design:{" "}
          {lowerFirst(designSummary(startPlan.design_key))}.
        </p>
      )}

      <ol className="mt-8 space-y-5" aria-live="polite">
        {restoring && <li className="text-ink-soft">Opening your last chat…</li>}
        {!restoring && messages.length === 0 && (
          <li className="space-y-2">
            <p className="text-sm text-ink-soft">Try one of these:</p>
            {(startPlan ? PLAN_EXAMPLES : EXAMPLES).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => submit(ex)}
                className="block w-full rounded-md border border-line bg-paper p-3 text-left hover:border-shade"
              >
                {ex}
              </button>
            ))}
          </li>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <li key={i} className="ml-auto w-fit max-w-[85%] rounded-lg bg-shade px-4 py-3 text-paper">
              {m.text}
            </li>
          ) : (
            <li key={i} className="max-w-[92%]">
              <AssistantMessage response={m.response} />
            </li>
          ),
        )}
        {send.isPending && <li className="text-ink-soft">Working it out…</li>}
        {send.isError && (
          <li role="alert" className="rounded-md border border-alert bg-paper p-3 text-alert">
            {send.error.message}
          </li>
        )}
      </ol>

      {needs.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {needs.flatMap((n) => QUICK_REPLIES[n]).map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => submit(reply)}
              className="rounded-full border border-shade px-3 py-1 text-sm text-shade hover:bg-shade-soft"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      <form
        className="mt-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Your message
        </label>
        <input
          id="chat-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Islamabad, 3 lakh, AC only at night"
          autoComplete="off"
          className="flex-1 rounded-md border border-line bg-paper px-3 py-2"
        />
        <button
          type="submit"
          disabled={send.isPending || !draft.trim()}
          className="rounded-md bg-shade px-4 py-2 font-semibold text-paper disabled:bg-line disabled:text-ink-soft"
        >
          Send
        </button>
      </form>
    </div>
  );
}

function AssistantMessage({ response }: { response: ChatResponse }) {
  const rec = response.recommendation;
  return (
    <div className="rounded-lg border border-line bg-paper px-4 py-3">
      <p className="whitespace-pre-line">{response.reply}</p>
      {response.model.startsWith(SAVED) && (
        <p className="mt-2 text-sm text-ink-soft">
          Gemini isn't answering right now, so this is the answer it gave earlier to the same question.
        </p>
      )}
      {response.tool_calls.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Calculations used">
          {response.tool_calls.map((t, i) => (
            <li key={i} className="rounded bg-bench-soft px-2 py-0.5 text-xs text-bench">
              used: {TOOL_NAMES[t.name] ?? t.name}
            </li>
          ))}
        </ul>
      )}
      {response.grounding_ok ? (
        response.numbers_checked > 0 && (
          <p className="mt-2 text-sm font-semibold text-shade">Every number checked against the calculations ✓</p>
        )
      ) : (
        <p role="status" className="mt-2 text-sm font-semibold text-alert">
          Some numbers here didn't match the calculations. Check them in the planner before relying on them.
        </p>
      )}
      {response.design_change && <DesignChangeCard change={response.design_change} />}
      {rec && (
        <div className="mt-4 rounded-md bg-shade-soft p-3">
          <p className="font-semibold">{rec.recommended.option_names.join(", ") || "No upgrades"}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            Cost {formatPkr(rec.recommended.incremental_cost_pkr_ASSUMPTION)} <Label kind="ASSUMPTION" /> typical
            saving {formatPct(rec.recommended.saving_range_pct_SIMULATED?.p50 ?? rec.recommended.saving_pct_SIMULATED)}{" "}
            <Label kind="SIMULATED" />
          </p>
          <Link
            to={`/results?${requestToQuery(rec.inputs)}`}
            className="mt-2 inline-block text-sm font-semibold text-shade underline"
          >
            Open full results
          </Link>
        </div>
      )}
    </div>
  );
}

function DesignChangeCard({ change }: { change: DesignChange }) {
  const { before, after } = change;
  const delta = change.bill_delta_pkr_ASSUMPTION;
  const changes = changesText(before.design_key, after.design_key);
  return (
    <div className="mt-4 rounded-md bg-shade-soft p-3 text-sm">
      <p className="font-semibold">Your change: {changes || "no change"}</p>
      <p className="mt-1 flex flex-wrap items-center gap-2">
        Yearly bill {formatPkr(before.annual_bill_pkr_ASSUMPTION)} → {formatPkr(after.annual_bill_pkr_ASSUMPTION)} (
        {delta >= 0 ? "+" : "−"}
        {formatPkr(Math.abs(delta))}) <Label kind="ASSUMPTION" />
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2">
        Saving {formatPct(before.saving_pct_SIMULATED)} → {formatPct(after.saving_pct_SIMULATED)} <Label kind="SIMULATED" />
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2">
        Upgrade cost {formatPkr(after.incremental_cost_pkr_ASSUMPTION)} <Label kind="ASSUMPTION" />
        {!change.within_budget && <span className="font-semibold text-alert">over your budget</span>}
      </p>
    </div>
  );
}

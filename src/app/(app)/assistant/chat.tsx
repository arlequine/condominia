// Client Component: it shows the answer as it arrives. What it shows of each event is decided in src/assistant/chat.ts.
"use client";

import { CheckIcon, MessageSquarePlusIcon, SendIcon, XIcon } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { asked, decodeEvents, showEvent } from "../../../assistant/chat.ts";
import type { Exchange } from "../../../assistant/chat.ts";
import type { Decision } from "../../../assistant/request.ts";
import { messages } from "../../../assistant/messages.ts";
import { Alert, AlertDescription } from "../../../ui/alert.tsx";
import { Button } from "../../../ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../ui/card.tsx";
import { Label } from "../../../ui/label.tsx";
import { Skeleton } from "../../../ui/skeleton.tsx";
import { Textarea } from "../../../ui/textarea.tsx";

const unavailable = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: messages.assistantUnavailable() } as const;

/** The conversation the server opened, as it was left (specs/asistente-reglamento.md §5). */
export function Chat({ threadId: opened, resumed }: { threadId: string; resumed: Exchange[] }) {
  const [threadId, setThreadId] = useState(opened);
  const [exchanges, setExchanges] = useState<Exchange[]>(resumed);
  const [question, setQuestion] = useState("");
  const [starting, setStarting] = useState(false);
  // An approval waits for the person, not for the server: another question can be asked (B-18).
  const answering = exchanges.some(({ status }) => status === "waiting" || status === "consulting" || status === "writing");

  /** Always one the server started, never an id of the browser (B-15). `clear`: what was shown goes too. */
  async function startNew(clear: boolean) {
    setStarting(true);
    try {
      const response = await fetch("/v1/assistant/threads", { method: "POST" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setThreadId(((await response.json()) as { threadId: string }).threadId);
      if (clear) setExchanges([]);
    } finally {
      setStarting(false);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const index = exchanges.length;
    // What was pending is rejected, as the model will receive it (B-18).
    const rejected = (exchange: Exchange): Exchange =>
      exchange.status === "approval" ? { ...exchange, status: "error", error: messages.withdrawalRejected(), approvals: [] } : exchange;
    setExchanges((all) => [...all.map(rejected), asked(question)]);
    setQuestion("");
    await send(index, { question, threadId });
  }

  /** Only once each approval of the question is decided, all of them at once (B-18). */
  async function decide(index: number, decisions: Decision[]) {
    setExchanges((all) => all.map((exchange, i) => (i === index ? { ...exchange, status: "waiting", approvals: [] } : exchange)));
    await send(index, { threadId, decisions });
  }

  async function send(index: number, body: object) {
    const update = (change: (exchange: Exchange) => Exchange) => setExchanges((all) => all.map((exchange, i) => (i === index ? change(exchange) : exchange)));
    let ended = false;
    try {
      const response = await fetch("/v1/assistant/answers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
      for await (const received of decodeEvents(response.body)) {
        ended ||= received.type === "done" || received.type === "error" || received.type === "approval";
        update((exchange) => showEvent(exchange, received));
        // Deleted, or not theirs: the next question goes to a new one, and what was shown stays (§5).
        if (received.type === "error" && received.code === "THREAD_NOT_FOUND") await startNew(false).catch(() => {});
      }
    } catch {
      // Nothing to add: what failed is the connection, not the question.
    }
    if (!ended) update((exchange) => showEvent(exchange, unavailable));
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Asistente</h1>
          <p className="text-sm text-muted-foreground">
            Pregunta por el reglamento de tu privada. El asistente puede equivocarse. Recuerda lo que preguntas en esta conversación durante 90 días.
          </p>
        </div>
        <Button type="button" variant="outline" disabled={answering || starting} onClick={() => void startNew(true)}>
          <MessageSquarePlusIcon />
          Nueva conversación
        </Button>
      </div>
      {exchanges.map((exchange, i) => (
        <Answer key={i} exchange={exchange} onDecide={(decisions) => void decide(i, decisions)} />
      ))}
      <form onSubmit={ask} className="flex flex-col gap-2">
        <Label htmlFor="question">Tu pregunta</Label>
        <Textarea id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="¿Hasta qué hora puedo poner música?" />
        <Button type="submit" disabled={answering || starting} className="self-end">
          <SendIcon />
          Preguntar
        </Button>
      </form>
    </div>
  );
}

function Answer({ exchange, onDecide }: { exchange: Exchange; onDecide: (decisions: Decision[]) => void }) {
  const { question, status, answer, sources, error, approvals } = exchange;
  // What was decided of each approval, until all of them are.
  const [decided, setDecided] = useState<Record<string, boolean>>({});
  function choose(id: string, approve: boolean) {
    const now = { ...decided, [id]: approve };
    setDecided(now);
    if (approvals.every((approval) => approval.id in now)) {
      setDecided({});
      onDecide(approvals.map(({ id: each }) => ({ id: each, approve: now[each]! })));
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardDescription>Preguntaste</CardDescription>
        <CardTitle className="whitespace-pre-wrap">{question}</CardTitle>
      </CardHeader>
      {/* aria-live: a screen reader hears the answer when it changes. As text, never as HTML. */}
      <CardContent aria-live="polite" className="flex flex-col gap-3">
        {status === "waiting" && <Skeleton className="h-4 w-1/2" />}
        {status === "consulting" && <p className="text-sm text-muted-foreground">Consultando…</p>}
        {answer !== "" && <p className="whitespace-pre-wrap">{answer}</p>}
        {approvals.map(({ id, title, rulebook, subdivision }) => (
          // What the database says of the article, never what the model said (B-19).
          <Alert key={id}>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{`¿Retirar ${title} (${rulebook}, ${subdivision})?`}</span>
              {id in decided ? (
                <span className="text-sm text-muted-foreground">{decided[id] ? "Aprobado" : "Rechazado"}</span>
              ) : (
                <span className="flex gap-2">
                  <Button type="button" size="sm" onClick={() => choose(id, true)}>
                    <CheckIcon />
                    Aprobar
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => choose(id, false)}>
                    <XIcon />
                    Rechazar
                  </Button>
                </span>
              )}
            </AlertDescription>
          </Alert>
        ))}
        {error !== null && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {sources.length > 0 && (
          <div className="text-sm text-muted-foreground">
            <p className="font-medium">Artículos consultados</p>
            <ul className="list-disc pl-5">
              {sources.map(({ articleId, title, rulebook, subdivision }) => (
                <li key={articleId}>{`${title} · ${rulebook} · ${subdivision}`}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Client Component: it shows the answer as it arrives. What it shows of each event is decided in src/assistant/chat.ts.
"use client";

import { SendIcon } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { asked, decodeEvents, showEvent } from "../../../assistant/chat.ts";
import type { Exchange } from "../../../assistant/chat.ts";
import { messages } from "../../../assistant/messages.ts";
import { Alert, AlertDescription } from "../../../ui/alert.tsx";
import { Button } from "../../../ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../ui/card.tsx";
import { Label } from "../../../ui/label.tsx";
import { Skeleton } from "../../../ui/skeleton.tsx";
import { Textarea } from "../../../ui/textarea.tsx";

const unavailable = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: messages.assistantUnavailable() } as const;

export function Chat() {
  // Only on this screen: leaving it forgets them (B-14).
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState("");
  const answering = exchanges.some(({ status }) => status !== "done" && status !== "error");

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const index = exchanges.length;
    const update = (change: (exchange: Exchange) => Exchange) =>
      setExchanges((all) => all.map((exchange, i) => (i === index ? change(exchange) : exchange)));
    setExchanges((all) => [...all, asked(question)]);
    setQuestion("");
    let ended = false;
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
      for await (const received of decodeEvents(response.body)) {
        ended ||= received.type === "done" || received.type === "error";
        update((exchange) => showEvent(exchange, received));
      }
    } catch {
      // Nothing to add: what failed is the connection, not the question.
    }
    if (!ended) update((exchange) => showEvent(exchange, unavailable));
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Asistente</h1>
        <p className="text-sm text-muted-foreground">Pregunta por el reglamento de tu privada. El asistente puede equivocarse y no recuerda tus preguntas anteriores.</p>
      </div>
      {exchanges.map((exchange, i) => (
        <Answer key={i} exchange={exchange} />
      ))}
      <form onSubmit={ask} className="flex flex-col gap-2">
        <Label htmlFor="question">Tu pregunta</Label>
        <Textarea id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="¿Hasta qué hora puedo poner música?" />
        <Button type="submit" disabled={answering} className="self-end">
          <SendIcon />
          Preguntar
        </Button>
      </form>
    </div>
  );
}

function Answer({ exchange }: { exchange: Exchange }) {
  const { question, status, answer, sources, error } = exchange;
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

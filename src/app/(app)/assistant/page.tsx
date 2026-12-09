import { Guarded } from "../guarded.tsx";
import { Chat } from "./chat.tsx";

export const metadata = { title: "Asistente · CondominIA" };

export default function AssistantPage() {
  return <Guarded path="/assistant">{() => <Chat />}</Guarded>;
}

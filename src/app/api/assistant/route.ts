import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { ensureConversation, interpretMessage, runAssistantAction } from "@/lib/assistant";
import { json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const [conversation] = await db.select().from(conversations).orderBy(desc(conversations.createdAt)).limit(1);
  const active = conversation ?? (await ensureConversation());
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, active.id))
    .orderBy(messages.createdAt);
  return json({ conversation: active, messages: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    conversationId?: number;
    message?: string;
    action?: string;
    payload?: Record<string, string | number | boolean | null>;
  }>(request);

  const conversation = await ensureConversation(body.conversationId);
  const userText = body.message?.trim() || "";
  const action = body.action || (userText ? interpretMessage(userText) : "general");

  if (userText) {
    await db.insert(messages).values({
      conversationId: conversation.id,
      role: "user",
      content: userText,
      buttons: null,
    });
  } else if (body.action) {
    await db.insert(messages).values({
      conversationId: conversation.id,
      role: "user",
      content: `▸ ${body.action.replace(/_/g, " ")}`,
      buttons: null,
    });
  }

  const turn = await runAssistantAction(action, body.payload ?? {}, userText);
  const [assistantMessage] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      role: "assistant",
      content: turn.content,
      buttons: turn.buttons,
    })
    .returning();

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(messages.createdAt);

  return json({
    conversation,
    messages: rows,
    latest: assistantMessage,
  });
}

import { getBoolSetting, getNumberSetting } from "@/lib/siteSettings";
import { NextResponse } from "next/server";
import { isSameOriginJsonPost } from "@/lib/preferenceCookies";
import { headers } from "next/headers";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/reportError";
import { ATOM_UNAVAILABLE_MESSAGE, GeminiError } from "@/lib/atomFailure";
import { noteAtomSuccess, recordAtomFailure } from "@/lib/atomHealth";
import { askAssistant, assertAssistantRateLimit, appendPersistedMessages, isAssistantConfigured, RateLimitError } from "@/lib/assistant";
import { MAX_BODY_CHARS, clientAddress, sanitizeAssistantHistory } from "@/lib/assistantInput";

// How many recent messages are read is an admin setting (Settings → Atom and support).

/**
 * A real route handler, not a Server Action, the widget is reachable from
 * the public marketing pages with no session, and Server Actions always run
 * as POSTs to the current page's own route, which would tie this to
 * whatever page happened to render it. A plain fetchable endpoint is the
 * simpler contract for a client component that has to work identically on
 * every page in the app.
 *
 * Wrapped in one outer try/catch, this route didn't have one, unlike its
 * sibling /api/assistant/escalate (see that route's own comment for the
 * reasoning, which applies just as much here, if not more: this is the
 * everyday chat endpoint, not just the rarer handoff). Without it, anything
 * unexpected below (a transient Gemini API hiccup, a momentary Postgres
 * connection drop, an auth misconfiguration) crashed as a bare, un-JSON'd
 * 500 with no `error` field, which the widget has no way to distinguish
 * from "the network dropped," so it fell back to its own generic "Something
 * went wrong" text instead of anything actually informative. Caught live
 * during a manual check of the widget end-to-end.
 */
export async function POST(req: Request) {
  if (!isSameOriginJsonPost(req)) return NextResponse.json({ error: "Bad request." }, { status: 403 });
  try {
    if (!(await getBoolSetting("atom.enabled"))) {
      return NextResponse.json({ error: ATOM_UNAVAILABLE_MESSAGE, code: "atom_unavailable" }, { status: 503 });
    }
    const maxMessages = await getNumberSetting("atom.maxConversationMessages");
    // Read the body as text first so an oversized one is refused before it is parsed.
    const text = await req.text().catch(() => "");
    if (text.length > MAX_BODY_CHARS) return NextResponse.json({ error: "That message is too long." }, { status: 413 });
    let body: { messages?: unknown } | null = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      return NextResponse.json({ error: "No message provided." }, { status: 400 });
    }

    // Only role and content are read; any other field in the body (a user id, an admin flag) is ignored.
    const history = sanitizeAssistantHistory(body.messages, maxMessages);

    if (history.length === 0 || history[history.length - 1].role !== "user") {
      return NextResponse.json({ error: "No message provided." }, { status: 400 });
    }

    const session = await getServerAuthSession();

    // IP-based limiting only matters for the anonymous case, a signed-in
    // visitor is already keyed by their own account, which is a stronger,
    // more accountable identifier than whatever IP a shared network puts them
    // behind.
    const identifier = session?.user
      ? `user:${session.user.id}`
      : clientAddress(await headers());

    try {
      await assertAssistantRateLimit(identifier, Boolean(session?.user));
    } catch (err) {
      if (err instanceof RateLimitError) return NextResponse.json({ error: err.message }, { status: 429 });
      throw err;
    }

    let classCredits: number | null = null;
    if (session?.user) {
      const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { classCredits: true } });
      classCredits = user?.classCredits ?? null;
    }

    const reply = await askAssistant(history, {
      signedIn: Boolean(session?.user),
      name: session?.user?.name ?? null,
      hasCurriculumAccess: Boolean(session?.user?.hasCurriculumAccess),
      classCredits,
      isAdmin: session?.user?.role === "ADMIN",
    });

    // Persisted only for a signed-in visitor (see appendPersistedMessages'
    // own doc comment for why), the widget already sent its full local
    // transcript above for the model's own context; this is a separate,
    // server-side append of just the one new exchange, not a re-save of
    // everything the client happened to send.
    if (session?.user) {
      const lastUserMessage = history[history.length - 1].content;
      await appendPersistedMessages(session.user.id, lastUserMessage, reply).catch((err) =>
        console.error("Failed to persist Atom history (non-blocking):", err),
      );
    }

    await noteAtomSuccess();
    // Atom is not set up: its stand-in reply points at a person, so the widget offers the handoff with it (U38).
    return NextResponse.json(isAssistantConfigured() ? { reply } : { reply, handoff: true });
  } catch (err) {
    // Gemini refused or could not be reached: tell the visitor plainly and offer a
    // person (the widget does that on this code), and tell the owner.
    if (err instanceof GeminiError) {
      reportError(err, `POST /api/assistant (Gemini ${err.kind})`);
      await recordAtomFailure(err);
      return NextResponse.json({ error: ATOM_UNAVAILABLE_MESSAGE, code: "atom_unavailable" }, { status: 503 });
    }
    reportError(err, "POST /api/assistant");
    return NextResponse.json({ error: "That didn't go through. Try again in a moment." }, { status: 500 });
  }
}

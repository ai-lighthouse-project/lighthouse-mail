// Every control of an open thread: its toolbar (star, label and unlabel, move, snooze, done, mark unread, trash, back),
// earlier messages folded and shown (by click and by keyboard), quoted text, attachments (preview, the viewer's close
// and Esc, download), pictures shown once or always, the sender beside it (recent threads, all mail with them, write
// to them, VIP), the reply box and R A F with the inline reply's close, the AI's summary and suggested replies (the
// app's agent answering with its tool), and an agent's draft edited or discarded.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, holdCalls, Refusal, test } from "./lighthouse/test";
import { GATHERER } from "./lighthouse/home";
import { appGet, focusList, opened, tool } from "./mail";


test("Thread: its toolbar, earlier messages, attachments and the back button", async ({ page }) => {
  const { panel, instance } = await opened(page);
  const list = panel.locator("#list");
  await list.locator(".row", { hasText: "Q3 budget" }).click();
  const title = panel.locator(".t-title h1");
  await expect(title).toHaveText("Q3 budget: final numbers");
  // an earlier message: folded, shown by keyboard (Enter) and folded again by a click
  const folded = panel.locator(".msg.folded .msg-head").first();
  await folded.focus();
  await page.keyboard.press("Enter");
  await expect(panel.locator("#thread")).toContainText("Finance closed the Q3 numbers");
  // the attachment: preview, the viewer closed by its button and by Esc; download
  const att = panel.locator(".att", { hasText: "Q3-budget.pdf" });
  await att.getByRole("button", { name: "Preview Q3-budget.pdf" }).click();
  const viewer = panel.locator("#viewer");
  await expect(viewer.locator("iframe")).toHaveAttribute("title", "Q3-budget.pdf");
  await viewer.getByRole("button", { name: "Close (Esc)" }).click();
  await expect(viewer).toBeHidden();
  await att.getByRole("button", { name: "Preview Q3-budget.pdf" }).click();
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(panel.locator(".t-title h1")).toHaveText("Q3 budget: final numbers");   // (Esc closed the viewer only)
  const href = await att.getByRole("link", { name: "Download Q3-budget.pdf" }).getAttribute("href");
  expect(href).toContain("dl=1");
  const got = await panel.locator("body").evaluate(async (_, h) => {
    const r = await fetch(h);
    return [r.status, r.headers.get("content-disposition") || "", (await r.text()).slice(0, 5)];
  }, href!);
  expect(got).toEqual([200, expect.stringContaining("attachment"), "%PDF-"]);
  await panel.locator(".msg .msg-head[aria-expanded=true]").first().click();
  await expect(panel.locator(".msg.folded")).toHaveCount(2);
  // star, unstar
  const acts = panel.locator(".t-actions");
  await acts.getByRole("button", { name: "Star (S)" }).click();
  await expect(acts.getByRole("button", { name: "Unstar (S)" })).toHaveAttribute("aria-pressed", "true");
  await acts.getByRole("button", { name: "Unstar (S)" }).click();
  await expect(acts.getByRole("button", { name: "Star (S)" })).toHaveAttribute("aria-pressed", "false");
  // label, then the same label off again
  await acts.getByRole("button", { name: "Label (L)" }).click();
  await panel.locator("#pop .opt", { hasText: "Projects" }).click();
  await expect(panel.locator(".t-chips .chip.lb")).toHaveText(["Projects"]);
  await acts.getByRole("button", { name: "Label (L)" }).click();
  await expect(panel.locator("#pop .opt", { hasText: "Projects" }).locator(".on")).toHaveCount(1);
  await panel.locator("#pop .opt", { hasText: "Projects" }).click();
  await expect(panel.locator(".t-chips .chip.lb")).toHaveCount(0);
  // mark unread: back to the list, the row unread
  await acts.getByRole("button", { name: "Mark unread (U)" }).click();
  await expect(list).toBeVisible();
  await expect(list.locator(".row", { hasText: "Q3 budget" })).toHaveClass(/unread/);
  // move to a label: out of the inbox (the next thread opened)
  await list.locator(".row", { hasText: "Design review" }).click();
  await acts.getByRole("button", { name: "Move (V)" }).click();
  await panel.getByLabel("Move to").fill("trav");
  await page.keyboard.press("Enter");
  await expect(title).not.toHaveText("Design review: Thursday 2pm");
  expect((await appGet(panel, instance, "list?view=inbox")).rows.map((x: { subject: string }) => x.subject)).not.toContain("Design review: Thursday 2pm");
  // snooze, done, trash from the toolbar: each takes it away and opens the next
  for (const [name, toast] of [["Snooze (H)", "Snoozed"], ["Done (E)", "Marked done"], ["Trash (#)", "Moved to trash"]]) {
    const was = await title.textContent();
    await acts.getByRole("button", { name }).click();
    if (name.startsWith("Snooze")) { await expect(panel.locator("#pop h3")).toHaveText("Snooze until"); await page.keyboard.press("2"); }
    await expect(title).not.toHaveText(was || "");
    await expect(panel.locator("#toasts")).toContainText(toast);
  }
  // back
  await panel.getByRole("button", { name: "Back to the list (Esc)" }).click();
  await expect(list).toBeVisible();
});

test("Thread: pictures, quoted text, the sender beside it, and the reply box with R A F", async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 900 });   // (the sender's panel shows beside a thread from 1080px)
  const { panel } = await opened(page);
  const list = panel.locator("#list");
  // HTML mail: its pictures always shown from its sender, kept for the next time
  await panel.getByRole("tab", { name: /News/ }).click();
  await list.locator(".row", { hasText: "Fall layers are here" }).click();
  await panel.getByRole("button", { name: "Always from Trailhead Outfitters" }).click();
  await expect(panel.locator(".imgs-note")).toHaveCount(0);
  expect(await panel.locator("iframe.mailframe").getAttribute("srcdoc")).toContain("https: http:");
  await panel.getByRole("button", { name: "Back to the list (Esc)" }).click();
  await list.locator(".row", { hasText: "Fall layers are here" }).click();
  await expect(panel.locator("iframe.mailframe")).toHaveCount(1);
  await expect(panel.locator(".imgs-note")).toHaveCount(0);
  // quoted text: shown and hidden by its ••• button
  await panel.getByRole("tab", { name: /Other/ }).click();
  await list.locator(".row", { hasText: "API rate limits" }).click();
  const more = panel.locator(".msg:last-child .fold-btn");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.click();
  await expect(panel.locator(".msg:last-child .fold-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(panel.locator(".msg:last-child .plain.quoted")).toBeVisible();
  await panel.locator(".msg:last-child .fold-btn").click();
  await expect(panel.locator(".msg:last-child .plain.quoted")).toHaveCount(0);
  // the sender beside it: recent threads, all mail with them, write to them, VIP
  await panel.getByRole("tab", { name: /Important/ }).click();
  await list.locator(".row", { hasText: "Hiring plan for Q4" }).click();
  const side = panel.locator("#side");
  await expect(side.locator(".who-big .nm")).toHaveText("Nina Okafor");
  await side.getByRole("button", { name: "Mark as VIP" }).click();
  await expect(panel.locator("#toasts")).toContainText("Added to VIPs");
  await expect(side.getByRole("button", { name: "Remove from VIPs" })).toBeVisible();
  await side.getByRole("button", { name: "Remove from VIPs" }).click();
  await expect(side.getByRole("button", { name: "Mark as VIP" })).toBeVisible();
  await side.getByRole("button", { name: "Write to them" }).click();
  await expect(panel.locator("#compose .pchip")).toHaveText(/Nina Okafor/);
  await page.keyboard.press("Escape");
  await side.locator(".rec", { hasText: "Notes from our 1:1" }).click();
  await expect(panel.locator(".t-title h1")).toHaveText("Notes from our 1:1");
  await expect(side.locator(".who-big .nm")).toHaveText("Nina Okafor");
  await side.getByRole("button", { name: "All mail with Nina Okafor" }).click();
  await expect(panel.locator(".list-head h2")).toHaveText("“from:nina.okafor@northwind.example OR to:nina.okafor@northwind.example”");
  await expect(list).toContainText("Hiring plan for Q4");
  await page.keyboard.press("Escape");                        // (Esc: the search left, back to the split)
  await expect(panel.locator(".list-head h2")).toHaveText("Important");
  // the reply box, R, A, F, and the inline reply's close (its draft kept)
  await list.locator(".row", { hasText: "Q3 budget" }).click();
  await panel.locator(".reply-box").click();
  const inline = panel.locator(".compose.inline");
  await expect(inline.locator(".c-head")).toContainText("Reply");
  await expect(inline.locator(".pchip")).toHaveText(/Maya Chen/);
  await inline.getByRole("button", { name: "Close, keeping the draft (Esc)" }).click();
  await expect(inline).toHaveCount(0);
  await expect(panel.locator(".reply-box")).toBeVisible();
  for (const [key, mode] of [["r", "Reply"], ["a", "Reply all"], ["f", "Forward"]]) {
    await panel.locator(".t-title h1").click();
    await page.keyboard.press(key);
    await expect(inline.locator(".c-head")).toHaveText(new RegExp(`^${mode}`));
    await page.keyboard.press("Escape");
    await expect(inline).toHaveCount(0);
  }
  await page.keyboard.press("Escape");
  await expect(list).toBeVisible();
});

test("Thread: the AI's summary and suggested replies, and an agent's draft edited or discarded", async ({ page }) => {
  const { panel, instance } = await opened(page, { undo_seconds: 0 });
  // the app's agent sorts a thread (its tool, as the agent answers): a summary with Lighthouse's mark, replies to pick
  await tool(page, instance, "triage", { threads: [{ id: "t-coffee", split: "important", marks: ["needs_reply"],
    summary: "Sam is in town Tue-Thu and asks for coffee", replies: ["Tuesday at 9 works!", "Can we do Thursday?"] }] });
  const row = panel.locator("#list .row", { hasText: "Coffee next week?" });
  await expect(row.locator(".snip.ai")).toHaveText("Sam is in town Tue-Thu and asks for coffee");
  await expect(row.locator(".snip.ai img.gx")).toHaveAttribute("src", "lighthouse.svg");
  await expect(row.locator(".chip.mark")).toHaveText("Needs reply");
  await row.click();
  await expect(panel.locator(".summary")).toContainText("Sam is in town Tue-Thu and asks for coffee");
  await expect(panel.locator(".summary img.gx")).toBeVisible();
  await panel.locator(".reply-chip", { hasText: "Can we do Thursday?" }).click();
  await expect(panel.locator(".compose.inline .editor")).toHaveText("Can we do Thursday?");
  // the thread told of again while the reply is written (the AI sorting it once more): the reply stays, as written
  await expect(panel.locator(".compose.inline .editor")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(" Or Friday.");
  await tool(page, instance, "triage", { threads: [{ id: "t-coffee", summary: "Sam asks for coffee, Tue-Thu" }] });
  await expect(panel.locator(".summary")).toContainText("Sam asks for coffee, Tue-Thu");
  await expect(panel.locator(".compose.inline .editor")).toHaveText("Can we do Thursday? Or Friday.");
  await expect(panel.locator(".compose.inline .editor")).toBeFocused();
  await panel.locator(".compose.inline").getByRole("button", { name: "Discard draft" }).click();
  // an agent's draft in the thread: Edit opens it to change; Discard tells the agent
  await tool(page, instance, "draft", { thread: "t-coffee", text: "Tuesday at 9 works for me!" });
  const card = panel.locator(".agent-draft");
  await expect(card).toContainText("Tuesday at 9 works for me!");
  await expect(card.locator("img.gx")).toBeVisible();
  await card.getByRole("button", { name: "Edit" }).click();
  const inline = panel.locator(".compose.inline");
  await expect(inline.locator(".c-head")).toHaveText(/draft by an agent/);
  await expect(inline.locator(".editor")).toHaveText("Tuesday at 9 works for me!");
  await page.keyboard.press("Escape");
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Discard" }).click();
  await expect(panel.locator("#toasts")).toContainText("Draft discarded. The agent was told.");
  await expect(card).toHaveCount(0);
  expect((await appGet(panel, instance, "state")).drafts).toEqual([]);
  // an agent's draft made while its thread isn't open: said in a toast, whose Open opens it
  await panel.getByRole("button", { name: "Back to the list (Esc)" }).click();
  await tool(page, instance, "draft", { thread: "t-review", text: "I'll bring the numbers." });
  await panel.locator("#toasts").getByRole("button", { name: "Open" }).click();
  await expect(panel.locator(".t-title h1")).toHaveText("Design review: Thursday 2pm");
  await expect(panel.locator(".agent-draft")).toContainText("I'll bring the numbers.");
  // an agent's new message (no thread): in Drafts, opened by keyboard
  await tool(page, instance, "draft", { to: ["leo@lumen-studio.example"], subject: "Prints", text: "Are the prints ready?" });
  await panel.locator("#nav .nav-item", { hasText: /^Drafts/ }).click();
  const loose = panel.locator('#list .row[role=button]', { hasText: "Prints" });
  await loose.focus();
  await page.keyboard.press("Enter");
  await expect(panel.locator("#compose .editor")).toHaveText("Are the prints ready?");
  await expect(panel.locator("#compose .c-head")).toContainText("draft by an agent");
  await focusList(panel).catch(() => {});
});

test("Thread: Send to agent, its picker: the agent picked is sent the words, then the thread quoted, with its id", async ({
  page,
}) => {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mail-agent-")));
  const started = await page.request.post("/api/sessions", { data: { gatherer: GATHERER, cwd, harness: "claude" } });
  expect(started.ok(), await started.text()).toBe(true);
  const agent = String((await started.json()).session_id);
  // what the panel sends, held here and answered as the platform would: its words are this test's to read
  const calls = await holdCalls(page, {
    "agents.send": (args) => ({ channel: args.channel }),
    "agents.attach": () => new Refusal("refused", "no attach expected"),
  });
  const sends = () => calls.filter((c) => c.call === "agents.send");
  try {
    const { panel } = await opened(page);
    await panel.locator("#list .row", { hasText: "Q3 budget" }).click();
    const title = panel.locator(".t-title h1");
    await expect(title).toHaveText("Q3 budget: final numbers");
    const pop = panel.locator("#pop");
    const send = panel.locator(".t-actions").getByRole("button", { name: "Send to agent" });

    // opened, Mail's own agent first (the one the platform made with it), then put away by Esc: nothing sent
    await send.click();
    await expect(pop).toContainText("“Q3 budget: final numbers”");
    const option = pop.getByRole("option").filter({ hasText: agent.slice(0, 8) });
    await expect(option).toBeVisible();
    await expect(pop.getByRole("option").first()).toContainText("Mail's agent");
    await expect(pop.getByRole("option").first()).toHaveAttribute("aria-selected", "true");   // (Enter sends to it)
    await expect(pop.locator("textarea")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(pop).toBeHidden();
    await expect(title).toHaveText("Q3 budget: final numbers");

    // from the command palette; nothing said: not sent, the box asks for words
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type("Send to agent");
    await page.keyboard.press("Enter");
    await expect(pop.locator("textarea")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pop.locator("textarea")).toHaveClass(/bad/);
    expect(sends()).toEqual([]);

    // said, and the agent picked: the words, the thread (its messages' own words, oldest first) and its id
    await page.keyboard.type("Draft a reply: keep the $18k for the offsite.");
    await option.click();
    await expect(pop).toBeHidden();
    await expect(panel.locator("#toasts")).toContainText(`Sent to agent ${agent.slice(0, 8)}.`);
    expect(sends()).toHaveLength(1);
    expect(sends()[0].args.channel).toBe(agent);
    const text = String(sends()[0].args.text);
    expect(text).toMatch(/^Draft a reply: keep the \$18k for the offsite\.\n\nThis email thread, in my Mail: "Q3 budget: final numbers" \(3 messages\)\n/);
    expect(text).toContain("> Finance closed the Q3 numbers this morning.");
    expect(text).toMatch(/\[message [^\]]+\] From Maya [^\n]+ to [^\n]+, [^\n]+:\n> Hi Jordan,/);
    expect(text).toMatch(/>   Attachment: Q3-budget\.pdf \[attachment [^\]]+\]/);
    expect(text.indexOf("Finance closed the Q3")).toBeLessThan(text.lastIndexOf("[message "));   // (oldest first)
    expect(text).toMatch(/\n\n\[thread t-budget\]$/);
    expect(calls.filter((c) => c.call === "agents.attach")).toEqual([]);
  } finally {
    await page.request.post("/api/discard", { data: { session_id: agent } });
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

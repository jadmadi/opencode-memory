// Concurrent memory_append calls share one notes file. Every accepted append
// must survive.
import { mock } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assert, choice, host, test } from "@anomaly/tear/mbt";

mock.module("@opencode/plugin", () => ({
  Plugin: { define: <T>(value: T): T => value },
}));
const plugin = (await import("./memory.ts")).default;

type Act = { op: "append"; text: string } | { op: "read" };
type Reply = { ok: true; content: string } | { ok: false; error: string };
interface Snap { text: string }
interface State { appends: number }

const memoryHost = host<{ root: string; path: string; tools: any[] }, Act, Reply, Snap>({
  async open() {
    const root = mkdtempSync(join(tmpdir(), "tear-memory-"));
    process.env.MEMORY_ROOT = root;
    const tools: any[] = [];
    const ctx: any = {
      location: { directory: root, project: { id: "proj" } },
      storage: { get: async () => undefined, set: async () => {}, remove: async () => {} },
      session: {
        hook: async () => {},
        prompt: async () => {},
        context: async () => [],
        get: async () => ({ model: { providerID: "p", id: "m" } }),
      },
      command: { transform: (cb: any) => cb({ add: () => {} }) },
      tool: { transform: (cb: any) => cb({ add: (definition: any) => tools.push(definition) }) },
      experimental: { generate: { text: async () => ({ text: "" }) } },
    };
    await (plugin as any).setup(ctx);
    return { root, path: join(root, "proj", "notes.md"), tools };
  },
  async act(app, action) {
    const tool = app.tools.find((entry) => entry.name === "memory_append");
    if (action.op === "read") return { ok: true, content: "" };
    try {
      const result = await tool.execute({ file: "notes.md", text: action.text }, { sessionID: "ses_1" });
      return { ok: true, content: result.content };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  },
  observe(app) {
    try {
      return { text: readFileSync(app.path, "utf8") };
    } catch {
      return { text: "" };
    }
  },
  close(app) {
    rmSync(app.root, { recursive: true, force: true });
  },
});

export default test<Act, State, { memory: typeof memoryHost }>({
  id: "memory-append-race",
  description: "concurrent memory appends do not lose lines",
  maxSteps: 8,
  concurrency: 2,
  hosts: { memory: memoryHost },
  state: () => ({ appends: 0 }),
  choices() {
    return [
      choice<Act>({ op: "append", text: "alpha" }, 2),
      choice<Act>({ op: "append", text: "beta" }, 2),
      choice<Act>({ op: "append", text: "gamma" }, 2),
      choice<Act>({ op: "read" }),
    ];
  },
  act(w, a) {
    w.hosts.memory.send(a);
  },
  reply(w, sent, reply) {
    const r = reply as Reply;
    assert(r.ok, "append-ok", r.ok ? "" : r.error);
    if (sent.action.op === "append" && r.ok) w.state.appends += 1;
  },
  check(w) {
    const text = w.snapshots.memory.text;
    const lines = text ? text.split("\n").length : 0;
    assert(
      lines === w.state.appends,
      "appends-survive",
      `accepted ${w.state.appends} appends, file has ${lines} line(s): ${JSON.stringify(text)}`,
    );
  },
});

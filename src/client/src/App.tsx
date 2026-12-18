import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Topic = State["topics"][number];
type Status = Topic["status"];

const STATUS_LABEL: Record<Status, string> = { idea: "想法", todo: "待拍", shot: "已拍", published: "已发" };
const STATUS_ORDER: Status[] = ["idea", "todo", "shot", "published"];
const CHECK_PRESETS = ["三脚架/云台", "收音麦克风", "补光灯", "充电宝+线材", "口播稿/提词", "封面拍摄", "B-roll 素材", "备份存储卡"];

function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtNum(n: number | null) {
  if (n === null) return "—";
  if (Math.abs(n) >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`;
  return n.toLocaleString("zh-CN");
}
function delta(cur: number | null, prev: number | null | undefined) {
  if (cur === null || prev === null || prev === undefined) return null;
  const d = cur - prev;
  return d === 0 ? "±0" : d > 0 ? `+${fmtNum(d)}` : `-${fmtNum(-d)}`;
}

export function App() {
  const queryClient = useQueryClient();
  const today = todayStr();
  const state = useQuery({ queryKey: ["state", today], queryFn: () => api.getState({ today }) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const mut = <T,>(fn: (v: T) => Promise<unknown>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({ mutationFn: fn, onSettled: invalidate });

  const setFocus = mut((v: { slot: number; text: string; done: boolean }) => api.setFocus({ date: today, ...v }));
  const addTask = mut((v: { text: string; note: string }) => api.addTask(v));
  const updateTask = mut((v: State["tasks"][number]) => api.updateTask(v));
  const deleteTask = mut((id: number) => api.deleteTask({ id }));
  const addTopic = mut((v: { title: string; status: Status; note: string; plannedDate: string | null }) => api.addTopic(v));
  const updateTopic = mut((v: Topic) => api.updateTopic(v));
  const deleteTopic = mut((id: number) => api.deleteTopic({ id }));
  const addMetric = mut((v: { date: string; followers: number | null; plays: number | null; likes: number | null; note: string }) => api.addMetric(v));
  const deleteMetric = mut((id: number) => api.deleteMetric({ id }));
  const addLink = mut((v: { label: string; url: string; category: string }) => api.addLink(v));
  const deleteLink = mut((id: number) => api.deleteLink({ id }));
  const addReminder = mut((v: { text: string; date: string; time: string }) => api.addReminder(v));
  const updateReminder = mut((v: { id: number; done: boolean }) => api.updateReminder(v));
  const deleteReminder = mut((id: number) => api.deleteReminder({ id }));
  const addCheck = mut((text: string) => api.addCheck({ text }));
  const updateCheck = mut((v: { id: number; done: boolean }) => api.updateCheck(v));
  const deleteCheck = mut((id: number) => api.deleteCheck({ id }));
  const resetChecklist = useMutation({ mutationFn: () => api.resetChecklist({}), onSettled: invalidate });
  const refreshNews = useMutation({
    mutationFn: () => api.refreshNews({}),
    onError: () => {},
    onSettled: invalidate,
  });

  const data = state.data;
  const summary = useMemo(() => {
    if (!data) return null;
    const openTasks = data.tasks.filter((t) => !t.done).length;
    const todoTopics = data.topics.filter((t) => t.status === "todo").length;
    const dueReminders = data.reminders.filter((r) => !r.done && r.date <= today).length;
    const focusDone = data.focus.filter((f) => f.done && f.text).length;
    return { openTasks, todoTopics, dueReminders, focusDone };
  }, [data, today]);

  const now = new Date();
  const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][now.getDay()];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-6xl px-4 pb-16">
        {/* 状态条 */}
        <header className="flex flex-wrap items-end justify-between gap-3 pb-4 pt-5">
          <div>
            <p className="mono text-sm text-[var(--dim)]">
              {today} {weekday} · 以太Max 创作中控
            </p>
            <p className="mt-1 text-2xl font-bold leading-tight">
              {summary && summary.dueReminders > 0
                ? `有 ${summary.dueReminders} 条提醒到期，先处理掉`
                : summary && summary.todoTopics > 0
                  ? `选题池里 ${summary.todoTopics} 条待拍，今天拍一条`
                  : "今天先定下最重要的 3 件事"}
            </p>
          </div>
          {summary && (
            <div className="flex gap-2 text-center">
              {[
                ["今日完成", `${summary.focusDone}/3`],
                ["待办委托", String(summary.openTasks)],
                ["待拍选题", String(summary.todoTopics)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                  <div className="mono text-lg font-bold leading-none">{value}</div>
                  <div className="mt-1 text-xs text-[var(--dim)]">{label}</div>
                </div>
              ))}
            </div>
          )}
        </header>

        {state.isPending && <p className="py-16 text-center text-[var(--dim)]">正在打开中控台…</p>}
        {state.error && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p>数据没加载出来。</p>
            <button type="button" className="mt-2 rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)]" onClick={() => state.refetch()}>
              重新加载
            </button>
          </div>
        )}

        {data && (
          <div className="flex flex-col gap-4">
            <FocusSection data={data} onSave={(slot, text, done) => setFocus.mutate({ slot, text, done })} />
            <MetricsSection data={data} today={today} onAdd={(v) => addMetric.mutate(v)} onDelete={(id) => deleteMetric.mutate(id)} pending={addMetric.isPending} error={addMetric.error} />
            <div className="grid gap-4 lg:grid-cols-2">
              <TasksSection data={data} onAdd={(text, note) => addTask.mutate({ text, note })} onUpdate={(t) => updateTask.mutate(t)} onDelete={(id) => deleteTask.mutate(id)} />
              <TopicsSection data={data} today={today} onAdd={(v) => addTopic.mutate(v)} onUpdate={(t) => updateTopic.mutate(t)} onDelete={(id) => deleteTopic.mutate(id)} />
              <RemindersSection data={data} today={today} onAdd={(v) => addReminder.mutate(v)} onToggle={(id, done) => updateReminder.mutate({ id, done })} onDelete={(id) => deleteReminder.mutate(id)} />
              <ChecklistSection data={data} onAdd={(t) => addCheck.mutate(t)} onToggle={(id, done) => updateCheck.mutate({ id, done })} onDelete={(id) => deleteCheck.mutate(id)} onReset={() => resetChecklist.mutate()} />
            </div>
            <LinksSection data={data} onAdd={(v) => addLink.mutate(v)} onDelete={(id) => deleteLink.mutate(id)} />
            <NewsSection data={data} onRefresh={() => refreshNews.mutate()} refreshing={refreshNews.isPending} mutation={refreshNews} onPickTopic={(title) => addTopic.mutate({ title, status: "idea", note: "来自 AI 新闻简报", plannedDate: null })} />
          </div>
        )}
      </main>
    </div>
  );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 text-base font-bold">
          <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)] align-middle" aria-hidden />
          {title}
          {hint && <span className="ml-2 text-xs font-normal text-[var(--dim)]">{hint}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]";
const btnCls = "shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-40";
const ghostBtn = "shrink-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--dim)]";

function FocusSection({ data, onSave }: { data: State; onSave: (slot: number, text: string, done: boolean) => void }) {
  return (
    <section className="rounded-2xl bg-[var(--text)] p-4 text-[var(--bg)]">
      <h2 className="mb-3 text-base font-bold">
        <span className="mr-2 inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)] align-middle" aria-hidden />
        今日最重要的 3 件事
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        {data.focus.map((f) => (
          <FocusSlot key={`${f.slot}-${f.text}-${f.done}`} slot={f.slot} initial={f.text} done={f.done} onSave={onSave} />
        ))}
      </div>
    </section>
  );
}

function FocusSlot({ slot, initial, done, onSave }: { slot: number; initial: string; done: boolean; onSave: (slot: number, text: string, done: boolean) => void }) {
  const [text, setText] = useState(initial);
  const commit = () => { if (text !== initial) onSave(slot, text.trim(), done); };
  return (
    <div className="rounded-xl bg-[var(--surface2)] p-3 text-[var(--text)]">
      <div className="flex items-start gap-2">
        <span className="mono text-3xl font-black leading-none text-[var(--accent)]">{slot}</span>
        <textarea
          {...FIELDS.setFocus.text}
          aria-label={`今日第 ${slot} 件事`}
          className={`min-h-14 flex-1 resize-none bg-transparent text-base font-medium outline-none placeholder:text-[var(--dim)] ${done ? "line-through opacity-50" : ""}`}
          placeholder={slot === 1 ? "今天最重要的一件…" : "写下来，定住它"}
          value={text}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
        />
      </div>
      <button
        type="button"
        aria-label={done ? `取消完成第 ${slot} 件` : `完成第 ${slot} 件`}
        disabled={!text.trim()}
        className={`mt-2 w-full rounded-lg py-1.5 text-sm font-medium disabled:opacity-30 ${done ? "bg-[var(--teal)] text-white" : "border border-[var(--border)]"}`}
        onClick={() => onSave(slot, text.trim(), !done)}
      >
        {done ? "✓ 已完成" : "标记完成"}
      </button>
    </div>
  );
}

function MetricsSection({ data, today, onAdd, onDelete, pending, error }: {
  data: State; today: string;
  onAdd: (v: { date: string; followers: number | null; plays: number | null; likes: number | null; note: string }) => void;
  onDelete: (id: number) => void; pending: boolean; error: Error | null;
}) {
  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [form, setForm] = useState({ date: today, followers: "", plays: "", likes: "", note: "" });
  const [formError, setFormError] = useState("");
  const latest = data.metrics[0];
  const prev = data.metrics[1];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const num = (s: string) => (s.trim() === "" ? null : Number(s));
    const v = { date: form.date, followers: num(form.followers), plays: num(form.plays), likes: num(form.likes), note: form.note.trim() };
    if (v.followers === null && v.plays === null && v.likes === null) { setFormError("至少填一项：粉丝、播放或点赞"); return; }
    if ([v.followers, v.plays, v.likes].some((n) => n !== null && (!Number.isFinite(n) || n < 0))) { setFormError("数字要填 0 或正数"); return; }
    setFormError("");
    onAdd(v);
    setForm({ date: today, followers: "", plays: "", likes: "", note: "" });
  };

  const cards: [string, number | null, number | null | undefined][] = latest
    ? [["粉丝", latest.followers, prev?.followers], ["播放", latest.plays, prev?.plays], ["点赞", latest.likes, prev?.likes]]
    : [];

  return (
    <Section
      title="账号数据 · 以太Max"
      hint={latest ? `最近录入 ${latest.date}（手填）` : "手填录入，保存历史"}
      action={<button type="button" className={ghostBtn} onClick={() => setOpen(!open)}>{open ? "收起" : "＋ 录入数据"}</button>}
    >
      {latest ? (
        <div className="grid grid-cols-3 gap-3">
          {cards.map(([label, value, p]) => {
            const d = delta(value, p);
            return (
              <div key={label} className="rounded-xl bg-[var(--surface2)] px-3 py-3 text-center">
                <div className="mono text-2xl font-black leading-none sm:text-3xl">{fmtNum(value)}</div>
                <div className="mt-1.5 text-xs text-[var(--dim)]">
                  {label}
                  {d && <span className={`mono ml-1 font-bold ${d.startsWith("+") ? "text-[var(--teal)]" : d.startsWith("-") ? "text-[var(--accent)]" : ""}`}>{d}</span>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[var(--dim)]">还没有数据。打开抖音创作者中心看一眼，把粉丝/播放/点赞填进来，之后每次录入都会和上次对比涨跌。</p>
      )}

      {open && (
        <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <label className="text-xs text-[var(--dim)]">日期<input aria-label="数据日期" type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <label className="text-xs text-[var(--dim)]">粉丝<input {...FIELDS.addMetric.followers} aria-label="粉丝数" type="number" inputMode="numeric" className={inputCls} value={form.followers} onChange={(e) => setForm({ ...form, followers: e.target.value })} /></label>
          <label className="text-xs text-[var(--dim)]">播放<input {...FIELDS.addMetric.plays} aria-label="播放量" type="number" inputMode="numeric" className={inputCls} value={form.plays} onChange={(e) => setForm({ ...form, plays: e.target.value })} /></label>
          <label className="text-xs text-[var(--dim)]">点赞<input {...FIELDS.addMetric.likes} aria-label="点赞数" type="number" inputMode="numeric" className={inputCls} value={form.likes} onChange={(e) => setForm({ ...form, likes: e.target.value })} /></label>
          <label className="text-xs text-[var(--dim)]">备注<input {...FIELDS.addMetric.note} aria-label="数据备注" className={inputCls} placeholder="如：新视频发布日" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          <div className="col-span-2 flex items-center gap-3 sm:col-span-5">
            <button type="submit" className={btnCls} disabled={pending}>保存这条数据</button>
            {(formError || error) && <span role="alert" className="text-sm text-[var(--accent)]">{formError || error?.message}</span>}
          </div>
        </form>
      )}

      {data.metrics.length > 0 && (
        <>
          <button type="button" className="mt-3 text-xs text-[var(--dim)] underline" onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? "收起历史" : `历史记录（${data.metrics.length} 条）`}
          </button>
          {showHistory && (
            <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
              {data.metrics.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2">
                  <span className="mono text-xs text-[var(--dim)]">{m.date}</span>
                  <span className="mono flex-1">粉丝 {fmtNum(m.followers)} · 播放 {fmtNum(m.plays)} · 点赞 {fmtNum(m.likes)}{m.note ? <span className="ml-2 font-sans text-xs text-[var(--dim)]">{m.note}</span> : null}</span>
                  <button type="button" aria-label={`删除 ${m.date} 的数据`} className="text-xs text-[var(--dim)]" onClick={() => onDelete(m.id)}>删除</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Section>
  );
}

function TasksSection({ data, onAdd, onUpdate, onDelete }: {
  data: State;
  onAdd: (text: string, note: string) => void;
  onUpdate: (t: State["tasks"][number]) => void;
  onDelete: (id: number) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const doneCount = data.tasks.filter((t) => t.done).length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setError("先写下要委托的事"); return; }
    setError(""); onAdd(text.trim(), ""); setText("");
  };
  return (
    <Section title="任务委托便签" hint={data.tasks.length ? `${doneCount}/${data.tasks.length} 已完成` : "想到就记，交给 Muse 或自己"}>
      <form onSubmit={submit} className="flex gap-2">
        <input {...FIELDS.addTask.text} aria-label="新任务" className={inputCls} placeholder="如：让 Muse 把 Video 2 实测剪成口播稿" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className={btnCls}>委托</button>
      </form>
      {error && <p role="alert" className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {data.tasks.map((t) => (
          <li key={t.id} className="py-2">
            {editing === t.id ? (
              <TaskEditor task={t} onCancel={() => setEditing(null)} onSave={(v) => { onUpdate(v); setEditing(null); }} />
            ) : (
              <div className="flex items-start gap-2">
                <input type="checkbox" aria-label={`完成任务：${t.text}`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--teal)]" checked={t.done} onChange={() => onUpdate({ ...t, done: !t.done })} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${t.done ? "line-through opacity-50" : ""}`}>{t.text}</p>
                  {t.note && <p className="text-xs text-[var(--dim)]">{t.note}</p>}
                </div>
                <button type="button" aria-label={`编辑任务：${t.text}`} className="text-xs text-[var(--dim)]" onClick={() => setEditing(t.id)}>编辑</button>
                <button type="button" aria-label={`删除任务：${t.text}`} className="text-xs text-[var(--dim)]" onClick={() => onDelete(t.id)}>删除</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {data.tasks.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">暂无委托。把想让 Muse 做的事记在这里，不用记在脑子里。</p>}
    </Section>
  );
}

function TaskEditor({ task, onSave, onCancel }: { task: State["tasks"][number]; onSave: (t: State["tasks"][number]) => void; onCancel: () => void }) {
  const [text, setText] = useState(task.text);
  const [note, setNote] = useState(task.note);
  return (
    <div className="flex flex-col gap-2">
      <input {...FIELDS.updateTask.text} aria-label="任务内容" className={inputCls} value={text} onChange={(e) => setText(e.target.value)} />
      <input {...FIELDS.updateTask.note} aria-label="任务备注" className={inputCls} placeholder="备注（可选）" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className={btnCls} disabled={!text.trim()} onClick={() => onSave({ ...task, text: text.trim(), note: note.trim() })}>保存</button>
        <button type="button" className={ghostBtn} onClick={onCancel}>取消</button>
      </div>
    </div>
  );
}

function TopicsSection({ data, today, onAdd, onUpdate, onDelete }: {
  data: State; today: string;
  onAdd: (v: { title: string; status: Status; note: string; plannedDate: string | null }) => void;
  onUpdate: (t: Topic) => void; onDelete: (id: number) => void;
}) {
  const [title, setTitle] = useState("");
  const [plannedDate, setPlannedDate] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [error, setError] = useState("");
  const counts = STATUS_ORDER.map((s) => [s, data.topics.filter((t) => t.status === s).length] as const);
  const shown = data.topics.filter((t) => filter === "all" || t.status === filter);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("先写选题标题"); return; }
    setError("");
    onAdd({ title: title.trim(), status: plannedDate ? "todo" : "idea", note: "", plannedDate: plannedDate || null });
    setTitle(""); setPlannedDate("");
  };
  return (
    <Section title="本周拍摄计划 / 选题池" hint="想法 → 待拍 → 已拍 → 已发">
      <div className="mb-3 flex flex-wrap gap-1.5">
        <button type="button" className={`rounded-full px-3 py-1 text-xs ${filter === "all" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)]"}`} onClick={() => setFilter("all")}>
          全部 {data.topics.length}
        </button>
        {counts.map(([s, n]) => (
          <button key={s} type="button" className={`rounded-full px-3 py-1 text-xs ${filter === s ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)]"}`} onClick={() => setFilter(s)}>
            {STATUS_LABEL[s]} {n}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <input {...FIELDS.addTopic.title} aria-label="新选题标题" className={`${inputCls} min-w-40 flex-1`} placeholder="如：Muse Video 2 人物一致性实测" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input aria-label="计划拍摄日期" type="date" className="rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-2 text-sm" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} />
        <button type="submit" className={btnCls}>加入选题池</button>
      </form>
      {error && <p role="alert" className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {shown.map((t) => (
          <li key={t.id} className="flex items-start gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium ${t.status === "published" ? "opacity-50" : ""}`}>{t.title}</p>
              <p className="mono mt-0.5 text-xs text-[var(--dim)]">
                {t.plannedDate ? `计划 ${t.plannedDate}${t.plannedDate === today ? " · 就是今天" : t.plannedDate < today && t.status !== "published" ? " · 已过期" : ""}` : "未排期"}
                {t.note ? <span className="ml-2 font-sans">{t.note}</span> : null}
              </p>
            </div>
            <label className="sr-only" htmlFor={`topic-status-${t.id}`}>选题状态：{t.title}</label>
            <select
              id={`topic-status-${t.id}`}
              className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-1.5 text-xs"
              value={t.status}
              onChange={(e) => onUpdate({ ...t, status: e.target.value as Status })}
            >
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <button type="button" aria-label={`删除选题：${t.title}`} className="text-xs text-[var(--dim)]" onClick={() => onDelete(t.id)}>删除</button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">{data.topics.length ? "这个状态下还没有选题。" : "选题池是空的。把下一个想拍的 AI 工具教程写进来，排上日期。"}</p>}
    </Section>
  );
}

function RemindersSection({ data, today, onAdd, onToggle, onDelete }: {
  data: State; today: string;
  onAdd: (v: { text: string; date: string; time: string }) => void;
  onToggle: (id: number, done: boolean) => void; onDelete: (id: number) => void;
}) {
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setError("写下要提醒的事"); return; }
    if (!date) { setError("选个日期"); return; }
    setError(""); onAdd({ text: text.trim(), date, time }); setText(""); setTime("");
  };
  return (
    <Section title="日历提醒" hint="手动添加，到期会标红">
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <input {...FIELDS.addReminder.text} aria-label="提醒内容" className={`${inputCls} min-w-36 flex-1`} placeholder="如：发布 Video 2 实测" value={text} onChange={(e) => setText(e.target.value)} />
        <input aria-label="提醒日期" type="date" className="rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-2 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
        <input aria-label="提醒时间" type="time" className="rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-2 text-sm" value={time} onChange={(e) => setTime(e.target.value)} />
        <button type="submit" className={btnCls}>添加</button>
      </form>
      {error && <p role="alert" className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {data.reminders.map((r) => {
          const overdue = !r.done && r.date < today;
          const dueToday = !r.done && r.date === today;
          return (
            <li key={r.id} className="flex items-center gap-2 py-2">
              <input type="checkbox" aria-label={`完成提醒：${r.text}`} className="h-5 w-5 shrink-0 accent-[var(--teal)]" checked={r.done} onChange={() => onToggle(r.id, !r.done)} />
              <span className={`mono shrink-0 text-xs ${overdue || dueToday ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                {r.date.slice(5)}{r.time ? ` ${r.time}` : ""}{dueToday ? " 今天" : overdue ? " 已过期" : ""}
              </span>
              <span className={`min-w-0 flex-1 text-sm ${r.done ? "line-through opacity-50" : ""}`}>{r.text}</span>
              <button type="button" aria-label={`删除提醒：${r.text}`} className="text-xs text-[var(--dim)]" onClick={() => onDelete(r.id)}>删除</button>
            </li>
          );
        })}
      </ul>
      {data.reminders.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">暂无提醒。发布日、直播、交稿都可以记在这里。</p>}
    </Section>
  );
}

function ChecklistSection({ data, onAdd, onToggle, onDelete, onReset }: {
  data: State;
  onAdd: (text: string) => void; onToggle: (id: number, done: boolean) => void;
  onDelete: (id: number) => void; onReset: () => void;
}) {
  const [text, setText] = useState("");
  const done = data.checklist.filter((c) => c.done).length;
  const existing = new Set(data.checklist.map((c) => c.text));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim()); setText("");
  };
  return (
    <Section
      title="vlog 拍摄清单"
      hint={data.checklist.length ? `${done}/${data.checklist.length} 已备齐` : "开拍前逐项勾"}
      action={data.checklist.length > 0 ? <button type="button" className={ghostBtn} onClick={onReset}>全部重置</button> : undefined}
    >
      {data.checklist.length > 0 && (
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={done} aria-valuemax={data.checklist.length} aria-label="拍摄清单进度">
          <div className="h-full bg-[var(--teal)] transition-all" style={{ width: `${(done / data.checklist.length) * 100}%` }} />
        </div>
      )}
      <ul className="divide-y divide-[var(--border)]">
        {data.checklist.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2">
            <input type="checkbox" aria-label={`备齐：${c.text}`} className="h-5 w-5 shrink-0 accent-[var(--teal)]" checked={c.done} onChange={() => onToggle(c.id, !c.done)} />
            <span className={`flex-1 text-sm ${c.done ? "line-through opacity-50" : ""}`}>{c.text}</span>
            <button type="button" aria-label={`删除清单项：${c.text}`} className="text-xs text-[var(--dim)]" onClick={() => onDelete(c.id)}>删除</button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {CHECK_PRESETS.filter((p) => !existing.has(p)).map((p) => (
          <button key={p} type="button" aria-label={`添加清单项：${p}`} className="rounded-full border border-dashed border-[var(--border)] px-2.5 py-1 text-xs text-[var(--dim)]" onClick={() => onAdd(p)}>
            ＋ {p}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input {...FIELDS.addCheck.text} aria-label="自定义清单项" className={inputCls} placeholder="自定义一项…" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className={btnCls} disabled={!text.trim()}>添加</button>
      </form>
    </Section>
  );
}

function LinksSection({ data, onAdd, onDelete }: {
  data: State;
  onAdd: (v: { label: string; url: string; category: string }) => void;
  onDelete: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [form, setForm] = useState({ label: "", url: "", category: "常用" });
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.label.trim()) { setError("给入口起个名字"); return; }
    if (!form.url.trim()) { setError("填链接地址"); return; }
    setError(""); onAdd({ label: form.label.trim(), url: form.url.trim(), category: form.category.trim() || "常用" });
    setForm({ label: "", url: "", category: "常用" });
  };
  return (
    <Section
      title="常用入口"
      hint="SNS / 创作后台 / 歌单收藏 / 绘画辅助"
      action={
        <span className="flex gap-1.5">
          <button type="button" className={ghostBtn} onClick={() => setManaging(!managing)}>{managing ? "完成" : "管理"}</button>
          <button type="button" className={ghostBtn} onClick={() => setOpen(!open)}>{open ? "收起" : "＋ 添加入口"}</button>
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {data.links.map((l) => (
          <div key={l.id} className="relative">
            <a
              href={l.url} target="_blank" rel="noreferrer"
              className="block rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3 py-3 transition-colors hover:border-[var(--accent)]"
            >
              <span className="block truncate text-sm font-bold">{l.label}</span>
              <span className="mt-0.5 block truncate text-xs text-[var(--dim)]">{l.category} · {l.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
            </a>
            {managing && (
              <button type="button" aria-label={`删除入口：${l.label}`} className="absolute right-1.5 top-1.5 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs text-white" onClick={() => onDelete(l.id)}>
                删除
              </button>
            )}
          </div>
        ))}
      </div>
      {data.links.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">入口都删完了，点「添加入口」加回常用的。</p>}
      {open && (
        <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input {...FIELDS.addLink.label} aria-label="入口名称" className={inputCls} placeholder="名称，如：歌单收藏" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <input {...FIELDS.addLink.url} aria-label="入口链接" className={`${inputCls} col-span-2 sm:col-span-1`} placeholder="链接，如 music.163.com" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <input {...FIELDS.addLink.category} aria-label="入口分类" className={inputCls} placeholder="分类" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <button type="submit" className={btnCls}>保存入口</button>
          {error && <p role="alert" className="col-span-full text-sm text-[var(--accent)]">{error}</p>}
        </form>
      )}
    </Section>
  );
}

function NewsSection({ data, onRefresh, refreshing, mutation, onPickTopic }: {
  data: State; onRefresh: () => void; refreshing: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mutation: any;
  onPickTopic: (title: string) => void;
}) {
  return (
    <Section
      title="AI 新闻简报"
      hint="公开来源 · 每日自动刷新"
      action={<button type="button" className={ghostBtn} disabled={refreshing} onClick={onRefresh}>{refreshing ? "刷新中…" : "↻ 刷新新闻"}</button>}
    >
      <RefreshStatusLine
        status={data.newsStatus}
        mutation={mutation}
        className="mb-2 text-xs text-[var(--dim)]"
        locale="zh-CN"
        text={{ updated: "更新于 {time}", refreshing: "正在刷新…", failed: "刷新失败，显示上次内容", lastUpdated: "上次更新 {time}", slow: "刷新较慢，稍等" }}
      />
      {data.news.length === 0 ? (
        <p className="py-2 text-sm text-[var(--dim)]">暂无新闻。点右上角「刷新新闻」从公开来源拉取 AI 视频/工具动态。</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {data.news.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <a href={n.url} target="_blank" rel="noreferrer" className="text-sm font-medium leading-snug hover:text-[var(--accent)]">
                  {n.title}
                </a>
                <p className="mono mt-0.5 text-xs text-[var(--dim)]">{n.source}{n.dateLabel ? ` · ${n.dateLabel}` : ""}</p>
              </div>
              <button type="button" aria-label={`把新闻加入选题池：${n.title}`} className={`${ghostBtn} mt-0.5`} onClick={() => onPickTopic(n.title)}>
                ＋选题
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

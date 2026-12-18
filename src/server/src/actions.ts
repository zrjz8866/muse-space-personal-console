import {
defineAction, refreshData, refreshStatus, refreshStatusSchema, z,
type ActionsModule, type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq, and } from "drizzle-orm";
import * as schema from "./schema";

const NEWS_KEY = "ai-news";
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");
const ok = z.object({ ok: z.literal(true) });
type Ok = z.infer<typeof ok>;

const DEFAULT_LINKS = [
  { label: "抖音创作者中心", url: "https://creator.douyin.com/", category: "创作" },
  { label: "抖音", url: "https://www.douyin.com/", category: "SNS" },
  { label: "X / 推特", url: "https://x.com/", category: "SNS" },
  { label: "YouTube", url: "https://www.youtube.com/", category: "SNS" },
  { label: "微信公众号后台", url: "https://mp.weixin.qq.com/", category: "创作" },
  { label: "Bilibili", url: "https://www.bilibili.com/", category: "SNS" },
];

async function seedLinksOnce(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const seeded = await db.select().from(schema.meta).where(eq(schema.meta.key, "links_seeded"));
  if (seeded.length) return;
  await db.batch([
    db.insert(schema.links).values(DEFAULT_LINKS.map((l, i) => ({ ...l, sort: i }))),
    db.insert(schema.meta).values({ key: "links_seeded", value: "1" }),
  ]);
}

const stateResponse = z.object({
  focus: z.array(z.object({ slot: z.number(), text: z.string(), done: z.boolean() })),
  tasks: z.array(z.object({ id: z.number(), text: z.string(), note: z.string(), done: z.boolean() })),
  topics: z.array(z.object({
    id: z.number(), title: z.string(),
    status: z.enum(["idea", "todo", "shot", "published"]),
    note: z.string(), plannedDate: z.string().nullable(),
  })),
  metrics: z.array(z.object({
    id: z.number(), date: z.string(),
    followers: z.number().nullable(), plays: z.number().nullable(), likes: z.number().nullable(),
    note: z.string(),
  })),
  links: z.array(z.object({ id: z.number(), label: z.string(), url: z.string(), category: z.string() })),
  reminders: z.array(z.object({ id: z.number(), text: z.string(), date: z.string(), time: z.string(), done: z.boolean() })),
  checklist: z.array(z.object({ id: z.number(), text: z.string(), done: z.boolean() })),
  news: z.array(z.object({ id: z.number(), title: z.string(), url: z.string(), source: z.string(), dateLabel: z.string(), snippet: z.string() })),
  newsStatus: refreshStatusSchema,
});

export const Actions = {
  getState: defineAction({
    description: "读取中控台全部数据：今日三件事、任务、选题、账号数据、入口、提醒、拍摄清单与 AI 新闻。",
    request: z.object({ today: dateStr }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      await seedLinksOnce(ctx);
      const db = ctx.db<typeof schema>();
      const [focus, tasks, topics, metrics, links, reminders, checklist, news] = await Promise.all([
        db.select().from(schema.focusItems).where(eq(schema.focusItems.date, args.today)).orderBy(asc(schema.focusItems.slot)),
        db.select().from(schema.tasks).orderBy(asc(schema.tasks.done), desc(schema.tasks.id)),
        db.select().from(schema.topics).orderBy(desc(schema.topics.updatedAt)),
        db.select().from(schema.metrics).orderBy(desc(schema.metrics.date), desc(schema.metrics.id)).limit(60),
        db.select().from(schema.links).orderBy(asc(schema.links.sort), asc(schema.links.id)),
        db.select().from(schema.reminders).orderBy(asc(schema.reminders.done), asc(schema.reminders.date), asc(schema.reminders.time)),
        db.select().from(schema.checklist).orderBy(asc(schema.checklist.id)),
        db.select().from(schema.newsItems).orderBy(asc(schema.newsItems.id)),
      ]);
      return {
        focus: [1, 2, 3].map((slot) => {
          const row = focus.find((f) => f.slot === slot);
          return { slot, text: row?.text ?? "", done: row?.done === 1 };
        }),
        tasks: tasks.map((t) => ({ id: t.id, text: t.text, note: t.note, done: t.done === 1 })),
        topics: topics.map((t) => ({ id: t.id, title: t.title, status: t.status, note: t.note, plannedDate: t.plannedDate })),
        metrics: metrics.map((m) => ({ id: m.id, date: m.date, followers: m.followers, plays: m.plays, likes: m.likes, note: m.note })),
        links: links.map((l) => ({ id: l.id, label: l.label, url: l.url, category: l.category })),
        reminders: reminders.map((r) => ({ id: r.id, text: r.text, date: r.date, time: r.time, done: r.done === 1 })),
        checklist: checklist.map((c) => ({ id: c.id, text: c.text, done: c.done === 1 })),
        news: news.map((n) => ({ id: n.id, title: n.title, url: n.url, source: n.source, dateLabel: n.dateLabel, snippet: n.snippet })),
        newsStatus: await refreshStatus(ctx, NEWS_KEY),
      };
    },
  }),

  setFocus: defineAction({
    description: "设置今日最重要的某一件事（第 1-3 件）的文字与完成状态。",
    request: z.object({ date: dateStr, slot: z.number().int().min(1).max(3), text: z.string().max(200), done: z.boolean() }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.focusItems)
        .where(and(eq(schema.focusItems.date, args.date), eq(schema.focusItems.slot, args.slot)));
      if (existing.length) {
        await db.update(schema.focusItems).set({ text: args.text, done: args.done ? 1 : 0 })
          .where(eq(schema.focusItems.id, existing[0]!.id));
      } else {
        await db.insert(schema.focusItems).values({ date: args.date, slot: args.slot, text: args.text, done: args.done ? 1 : 0 });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addTask: defineAction({
    description: "新增一条任务委托便签。",
    request: z.object({ text: z.string().trim().min(1, "先写下要委托的事").max(300), note: z.string().max(500).default("") }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().insert(schema.tasks).values({ text: args.text, note: args.note });
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  updateTask: defineAction({
    description: "修改任务便签的文字、备注或完成状态。",
    request: z.object({ id: z.number().int(), text: z.string().trim().min(1).max(300), note: z.string().max(500), done: z.boolean() }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().update(schema.tasks)
        .set({ text: args.text, note: args.note, done: args.done ? 1 : 0 }).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteTask: defineAction({
    description: "删除一条任务便签。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addTopic: defineAction({
    description: "新增一个抖音选题，可带状态、备注和计划日期。",
    request: z.object({
      title: z.string().trim().min(1, "先写选题标题").max(200),
      status: z.enum(["idea", "todo", "shot", "published"]).default("idea"),
      note: z.string().max(500).default(""),
      plannedDate: dateStr.nullable().default(null),
    }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().insert(schema.topics).values(args);
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  updateTopic: defineAction({
    description: "修改选题标题、状态（想法/待拍/已拍/已发）、备注或计划日期。",
    request: z.object({
      id: z.number().int(), title: z.string().trim().min(1).max(200),
      status: z.enum(["idea", "todo", "shot", "published"]),
      note: z.string().max(500), plannedDate: dateStr.nullable(),
    }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      const { id, ...rest } = args;
      await ctx.db<typeof schema>().update(schema.topics)
        .set({ ...rest, updatedAt: new Date() }).where(eq(schema.topics.id, id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteTopic: defineAction({
    description: "删除一个选题。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.topics).where(eq(schema.topics.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addMetric: defineAction({
    description: "手动录入一条账号数据（粉丝/播放/点赞），保存为历史记录。",
    request: z.object({
      date: dateStr,
      followers: z.number().int().min(0).nullable().default(null),
      plays: z.number().int().min(0).nullable().default(null),
      likes: z.number().int().min(0).nullable().default(null),
      note: z.string().max(200).default(""),
    }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      if (args.followers === null && args.plays === null && args.likes === null) {
        throw new Error("至少填一项数据（粉丝、播放或点赞）");
      }
      await ctx.db<typeof schema>().insert(schema.metrics).values(args);
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteMetric: defineAction({
    description: "删除一条账号数据记录。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.metrics).where(eq(schema.metrics.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addLink: defineAction({
    description: "新增一个常用入口链接。",
    request: z.object({
      label: z.string().trim().min(1, "给入口起个名字").max(60),
      url: z.string().trim().min(1, "填链接地址").max(500),
      category: z.string().trim().max(30).default("常用"),
    }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      const url = /^https?:\/\//i.test(args.url) ? args.url : `https://${args.url}`;
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.links);
      await db.insert(schema.links).values({ label: args.label, url, category: args.category || "常用", sort: all.length });
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteLink: defineAction({
    description: "删除一个常用入口。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.links).where(eq(schema.links.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addReminder: defineAction({
    description: "新增一条日历提醒。",
    request: z.object({
      text: z.string().trim().min(1, "写下要提醒的事").max(200),
      date: dateStr, time: z.string().max(10).default(""),
    }),
    response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().insert(schema.reminders).values(args);
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  updateReminder: defineAction({
    description: "修改提醒的完成状态。",
    request: z.object({ id: z.number().int(), done: z.boolean() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().update(schema.reminders)
        .set({ done: args.done ? 1 : 0 }).where(eq(schema.reminders.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteReminder: defineAction({
    description: "删除一条提醒。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.reminders).where(eq(schema.reminders.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addCheck: defineAction({
    description: "往 vlog 拍摄清单里加一项。",
    request: z.object({ text: z.string().trim().min(1, "写下清单项").max(200) }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().insert(schema.checklist).values({ text: args.text });
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  updateCheck: defineAction({
    description: "勾选或取消拍摄清单的一项。",
    request: z.object({ id: z.number().int(), done: z.boolean() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().update(schema.checklist)
        .set({ done: args.done ? 1 : 0 }).where(eq(schema.checklist.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  deleteCheck: defineAction({
    description: "删除拍摄清单的一项。",
    request: z.object({ id: z.number().int() }), response: ok,
    async handler(ctx, args): Promise<Ok> {
      await ctx.db<typeof schema>().delete(schema.checklist).where(eq(schema.checklist.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),
  resetChecklist: defineAction({
    description: "把拍摄清单全部取消勾选，准备下一次拍摄。",
    request: z.object({}), response: ok,
    async handler(ctx): Promise<Ok> {
      await ctx.db<typeof schema>().update(schema.checklist).set({ done: 0 });
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  refreshNews: defineAction({
    description: "刷新 AI 新闻简报（公开来源）；只更新新闻，不动任何手填数据。",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const status = await refreshData(ctx, NEWS_KEY, {
        label: "AI 新闻",
        fetch: async (signal) => {
          signal.throwIfAborted();
          const queries = [
            "AI video generation news Muse Video",
            "AI工具 新功能 发布",
            "AI image generation character consistency news",
          ];
          const seen = new Set<string>();
          const items: { title: string; url: string; source: string; dateLabel: string; snippet: string }[] = [];
          for (const q of queries) {
            const res = await ctx.tool.web_search(q);
            for (const r of res.content.results) {
              if (!r.url || !r.title || seen.has(r.url)) continue;
              seen.add(r.url);
              items.push({
                title: r.title.slice(0, 200),
                url: r.url,
                source: r.source ?? "",
                dateLabel: r.published_at ?? r.last_updated_raw ?? "",
                snippet: (r.snippet ?? "").replace(/\s+/g, " ").slice(0, 160),
              });
              if (items.length >= 9) break;
            }
            if (items.length >= 9) break;
          }
          if (!items.length) throw new Error("这次没搜到新闻，稍后再试");
          return items;
        },
        save: async (items) => {
          await db.batch([
            db.delete(schema.newsItems),
            db.insert(schema.newsItems).values(items),
          ]);
        },
      }).catch(() => refreshStatus(ctx, NEWS_KEY));
      ctx.invalidateQueries();
      return { status };
    },
  }),
} satisfies ActionsModule;

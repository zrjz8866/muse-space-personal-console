import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const focusItems = sqliteTable("focus_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  slot: integer("slot").notNull(),
  text: text("text").notNull().default(""),
  done: integer("done").notNull().default(0),
});
export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  note: text("note").notNull().default(""),
  done: integer("done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
export const topics = sqliteTable("topics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  status: text("status", { enum: ["idea", "todo", "shot", "published"] }).notNull().default("idea"),
  note: text("note").notNull().default(""),
  plannedDate: text("planned_date"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
export const metrics = sqliteTable("metrics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  followers: integer("followers"),
  plays: integer("plays"),
  likes: integer("likes"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
export const links = sqliteTable("links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  label: text("label").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("常用"),
  sort: integer("sort").notNull().default(0),
});
export const reminders = sqliteTable("reminders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  date: text("date").notNull(),
  time: text("time").notNull().default(""),
  done: integer("done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
export const checklist = sqliteTable("checklist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  done: integer("done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
export const newsItems = sqliteTable("news_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  source: text("source").notNull().default(""),
  dateLabel: text("date_label").notNull().default(""),
  snippet: text("snippet").notNull().default(""),
});
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

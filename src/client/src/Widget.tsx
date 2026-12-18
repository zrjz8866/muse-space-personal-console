import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { List, WidgetFrame, useWidgetSize } from "./widget-kit";

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function WidgetInner() {
  const size = useWidgetSize();
  const today = todayStr();
  const state = useQuery({ queryKey: ["state", today], queryFn: () => api.getState({ today }) });
  const data = state.data;
  const focus = (data?.focus ?? []).filter((f) => f.text.trim());
  const openTasks = data?.tasks.filter((t) => !t.done).length ?? 0;
  const todoTopics = data?.topics.filter((t) => t.status === "todo").length ?? 0;
  const items = focus.map((f) => ({
    id: String(f.slot),
    title: `${f.slot}. ${f.text}`,
    detail: f.done ? "已完成" : undefined,
    done: f.done,
  }));
  return (
      <List
        title={size === "small" || size === "watch" || size === "watch_round" ? "今日" : "今日 3 件事"}
        tag={data && size !== "small" ? `待办 ${openTasks} · 待拍 ${todoTopics}` : undefined}
        items={items}
        empty={state.isPending ? "加载中…" : "还没定今日重点，点开中控台写下 3 件事"}
      />
  );
}

export function Widget() {
  return (
    <WidgetFrame>
      <WidgetInner />
    </WidgetFrame>
  );
}

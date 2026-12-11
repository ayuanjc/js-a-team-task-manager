# JS-A 团队任务管理功能模块 · 实现方案与验收报告

> 对应题目：澜骁科技 2026 年招新 · 二轮面试专业实操考核 · **技术与研发中心（技术组）试题一**
> 交付边界：浏览器端、无需后端、无需登录与权限、无需复杂可视化与部署；提交 = 完整源码 + README + 运行截图或 ≤2 分钟演示视频
> 交付形式：单个 `index.html`（原生 JS + CSS + localStorage，零依赖零构建）

---

## 0. 一页结论

这道题表面是 CRUD 五连，实际只考一件事：**能不能把「统计口径」和「视图筛选」当成两件事**，再加上「编号唯一性要跟已存在数据比」和「种子数据不能被刷新覆盖」。

三处最容易丢分的地方：

1. 统计跟着筛选一起变（错。题面第 3 条明确「统计不受列表筛选影响」）。
2. 编号唯一性只查本次输入框、或只查新增的，忘了初始 T001–T004。
3. 每次刷新都重新播种初始 4 条，用户新增被冲掉。

---

## 1. 题面 → 可验收标准

| # | 题面要求 | 可验收标准 | 怎么判 |
|---|---|---|---|
| 1 | 展示全部任务；支持填写编号、名称、负责人新增，初始状态待完成 | 首屏 4 条种子可见四个字段；提交后新行立刻出现且状态为「待完成」 | 点一下新增 |
| 2 | 支持待完成→已完成；支持筛选全部/待完成/已完成 | 待完成行有「标记完成」；三档筛选准确收敛；空档有提示 | 切三次筛选 |
| 3 | 实时展示总数/待完成数/已完成数，统计不受筛选影响 | 切到「已完成」时计数仍是 4 / 2 / 2 | 切筛选看计数 |
| 4 | 三字段不得为空，编号不得重复，错误需明确提示 | 三字段分别可报错；重复编号（含 T001）被拒；行内提示；一次提交可并列多条错误 | 连续 5 次错输入 |
| 5 | 刷新后保留新增任务与状态 | 新增 + 标记完成后 F5，数据与状态原样 | 刷新两次 |
| 提交 | 源码 + README（运行方式/环境/已完成/已知问题） | 四项齐全，运行方式一行 | 照 README 跑 |
| 提交 | 仓库或压缩包 + 截图或 ≤2 分钟视频 | 二选一给到，5 个动作全覆盖 | 播放核对 |
| 考核 | 如实说明 AI 使用环节 | 单独一节说明 | 看文档 |

---

## 2. 隐藏考点（题面字缝里的五个）

**考点 1｜统计与筛选解耦（最高权）**
题面第 3 条是唯一用「不受……影响」这种强否定的句子，说明出题人见过太多人做错。统计必须从全量 `tasks` 计算，绝不从 `filtered` 计算。

**考点 2｜编号唯一性的比较域**
「编号不得重复」的对象是**当前全部任务**（4 条种子 + 已新增）。编号需 `trim()` 后比较，并建议**大小写不敏感**——否则存了 `T005` 还能加 `t005`，视觉上就是两条一样的任务。口径写入 README。

**考点 3｜种子数据的播种时机**
用 `localStorage.getItem() === null` 判断首次，而不是 `tasks.length === 0`。后者在数据被清空或损坏时会复活塞回 4 条，属于「数据被系统偷偷改了」。

**考点 4｜状态流转单向**
题面只说「待完成→已完成」，未提回退。**只给单向按钮**，已完成行不渲染操作按钮。

**考点 5｜错误提示形态**
用行内红字 + 字段描边（`aria-invalid`），不用 `alert()`——alert 会吞掉二次输入、无法并列多个错误。

---

## 3. 边界条件清单

| 场景 | 期望行为 |
|---|---|
| 编号前后有空格 | trim 后入库，唯一性按 trim 后比较 |
| 编号 `t001` 与已有 `T001` | 判重复（大小写不敏感） |
| 三字段同时为空 | 三条错误一起显示 |
| 名称含 HTML 标签 | 原样显示为文本（textContent，不用 innerHTML） |
| 筛选「待完成」且已全部完成 | 显示「当前筛选下没有任务」，计数仍为全量 |
| 刷新后筛选档位 | 回到「全部」（不持久化筛选，README 注明为已知行为） |
| localStorage 被禁用/损坏 | 降级为内存态 + 顶部提示「本次更改不会被保存」 |

---

## 4. 架构与数据模型

~~~
index.html
  ├─ <header>           总览条：总数 / 待完成 / 已完成（全量口径）
  ├─ <form>             新增任务：编号 / 名称 / 负责人 + 行内错误位
  ├─ <div role=tablist> 筛选：全部 | 待完成 | 已完成
  ├─ <table>            任务列表（整行铺满，状态列带操作）
  └─ <script>           store / selectors / view / events 四层
README.md
screenshots/           首屏 / 新增后 / 筛选态 三张
demo.mp4               ≤2 分钟
~~~

~~~js
// 单条任务
{ id: 'T001', name: '项目需求整理', owner: '成员A', status: 'todo' | 'done' }
// 全局：tasks（唯一真源）、filter、draftErrors
~~~

**单一真源原则**：DOM 只是 `tasks` 的投影。任何操作先改 `tasks` → `save()` → `render()`，顺序不可颠倒。

---

## 5. 核心实现

### 5.1 存储与首次播种

~~~js
const KEY = 'lanziao.taskmgr.v1';

const SEED = [
  { id: 'T001', name: '项目需求整理',     owner: '成员A', status: 'todo' },
  { id: 'T002', name: '宣传文案撰写',     owner: '成员B', status: 'done' },
  { id: 'T003', name: '实验数据整理',     owner: '成员C', status: 'todo' },
  { id: 'T004', name: '项目汇报材料制作', owner: '成员D', status: 'done' },
];

let tasks = [];
let filter = 'all';

function load() {
  const raw = localStorage.getItem(KEY);       // 关键：null 才播种
  if (raw === null) { tasks = structuredClone(SEED); save(); return; }
  try {
    const parsed = JSON.parse(raw);
    tasks = Array.isArray(parsed) ? parsed.filter(isTask) : structuredClone(SEED);
  } catch {
    tasks = structuredClone(SEED);              // 损坏即重置，并在页头提示
  }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(tasks)); }
  catch { warnNoPersist(); }                    // 隐私模式/配额满 → 内存态降级
}

const isTask = t => t && typeof t.id === 'string' && typeof t.name === 'string'
  && typeof t.owner === 'string' && (t.status === 'todo' || t.status === 'done');
~~~

### 5.2 校验（多错误一次列全）

~~~js
function validate(draft) {
  const errs = {};
  const id = draft.id.trim(), name = draft.name.trim(), owner = draft.owner.trim();

  if (!id) errs.id = '编号不能为空';
  else if (tasks.some(t => t.id.trim().toLowerCase() === id.toLowerCase()))
    errs.id = '编号「' + id + '」已存在';        // 与历史数据 + 种子数据一起比
  if (!name)  errs.name  = '任务名称不能为空';
  if (!owner) errs.owner = '负责人不能为空';

  return errs;
}
~~~

### 5.3 统计与筛选解耦

~~~js
// 全量口径：只依赖 tasks，永不接收 filtered
const stats = () => ({
  total: tasks.length,
  todo:  tasks.filter(t => t.status === 'todo').length,
  done:  tasks.filter(t => t.status === 'done').length,
});

// 视图口径：只管列表显示
const visible = () => filter === 'all' ? tasks : tasks.filter(t => t.status === filter);
~~~

### 5.4 单向状态流转

~~~js
function completeTask(id) {
  const t = tasks.find(x => x.id === id);
  if (!t || t.status === 'done') return;   // 幂等 + 单向
  t.status = 'done';
  save(); render();
}
~~~

### 5.5 渲染与安全

~~~js
function renderList(rows) {
  tbody.replaceChildren();
  if (!rows.length) {
    tbody.append(rowWith(colspanCell(5,
      filter === 'all' ? '暂无任务' : '当前筛选下没有任务')));
    return;
  }
  for (const t of rows) {
    const tr = document.createElement('tr');
    [t.id, t.name, t.owner, statusText(t.status)].forEach(v => {
      const td = document.createElement('td');
      td.textContent = v;                 // 一律 textContent
      tr.append(td);
    });
    const act = document.createElement('td');
    act.append(t.status === 'todo' ? completeButton(t.id) : doneTag());
    tr.append(act);
    tbody.append(tr);
  }
}
~~~

---

## 6. 界面规范

| 项 | 规则 |
|---|---|
| 栅格 | 12 列，间距 16px；总览条 3 张卡各 4 列 |
| 总览条 | 三卡等宽，`align-items: stretch` + 卡内 `margin-top: auto` |
| 表单 | 桌面单行四栏（2 / 6 / 3 / 1）；≤1080px 堆叠单列 |
| 表格 | 整宽，行高 44px，状态列右对齐 |
| 状态色 | 待完成=中性灰蓝，已完成=低饱和绿 + 加粗；不用红（红=错误） |
| 错误态 | 1px 红描边 + 12px 红字 + `aria-invalid` |
| 计数 | `font-variant-numeric: tabular-nums`，防刷新跳动 |
| 空态 | 居中一行浅灰文案，不放假插画 |
| 宽度 | 375 / 768 / 1024 / 1440 四档无横向溢出 |

---

## 7. 测试用例（20 条）

| # | 用例 | 期望 |
|---|---|---|
| 1 | 首屏种子 | 4 行，T001/T003 待完成 |
| 2 | 初始统计 | 4 / 2 / 2 |
| 3 | 新增成功 | 5 行，新行待完成，统计 5 / 3 / 2 |
| 4 | 编号为空 | 行内报错，其余字段保留 |
| 5 | 名称为空 | 名称报错 |
| 6 | 负责人为空 | 负责人报错 |
| 7 | 三字段全空 | 三条错误同时显示 |
| 8 | 编号重复（种子 T001） | 提示已存在，不新增 |
| 9 | 编号重复（本批新增） | 第二次被拒 |
| 10 | 编号大小写 t001 | 判重复 |
| 11 | 编号带空格 | 入库为 T006 |
| 12 | 标记完成 | 变已完成，4 / 1 / 3 |
| 13 | 统计不受筛选影响 | 筛「已完成」列表 2 行，计数仍 4 / 1 / 3 |
| 14 | 单向性 | 已完成无操作按钮 |
| 15 | 空筛选 | 「当前筛选下没有任务」，4 / 0 / 4 |
| 16 | 刷新持久化 | 数据状态原样，筛选回「全部」 |
| 17 | 二次刷新 | 种子不重复插入 |
| 18 | XSS 文本 | 原样显示，无弹窗 |
| 19 | 隐私模式 | 可用 + 不保存提示 |
| 20 | 375px | 单列无横向滚动 |

---

## 8. README 必写六项

1. 运行方式（双击 `index.html`）
2. 开发环境
3. 已完成功能（题面 5 条逐条对应 + 20 条用例结果）
4. 已知问题与边界声明
5. 统计口径说明
6. AI 使用说明

---

## 9. 演示视频分镜（2 分钟）

| 时间 | 画面 | 口播 |
|---|---|---|
| 0:00–0:10 | 首屏 4 条 + 三计数 | 初始 4 条，待完成 2 条 |
| 0:10–0:30 | 新增 T005 | 初始状态自动为待完成 |
| 0:30–0:45 | 编号填 T001 提交 | 行内报错，不弹窗 |
| 0:45–0:55 | 三字段全空提交 | 三条错误并列 |
| 0:55–1:15 | 标记 T001 / T003 完成 | 5/3/2 → 5/1/4 |
| 1:15–1:35 | 依次切三个筛选 | 列表变、计数不变 |
| 1:35–1:50 | F5 刷新 | 数据保留，种子不重复 |
| 1:50–2:00 | 375px 窄屏 | 单列、无横向滚动 |

---

## 10. AI 使用说明

**AI 参与**
1. 需求复核：把题面 5 条交给 AI 反推可验收标准，用于自查漏项；
2. 边界用例生成：AI 列出边界清单（空值、重复、trim、大小写、空筛选、隐私模式），由本人筛掉与题面无关项；
3. 代码 review：初版完成后检查「统计是否误用 filtered」与「是否存在 innerHTML 注入」，按其提示修改；
4. README 措辞润色。

**人工完成**
1. 全部功能实现与四层分层；
2. 三个口径决策：统计与筛选解耦、编号唯一性大小写不敏感、种子仅首次播种；
3. 20 条测试用例执行与记录；
4. UI 布局与四档宽度验证；
5. 演示录像与最终校对。

题目案例与数据仅用于本次考核，未使用任何现成项目代码或他人作品。

---

## 11. 交前自检表

| 检查项 | 位置 | 状态 |
|---|---|---|
| 统计不随筛选变化 | `stats()` 只读 tasks | ☐ |
| 编号唯一性含种子与本批新增 | `validate()` | ☐ |
| 种子仅在 raw === null 播种 | `load()` | ☐ |
| 三字段错误可并列 | `validate()` | ☐ |
| 状态单向，已完成无按钮 | `renderList()` | ☐ |
| 名称用 textContent | 渲染层 | ☐ |
| F5 后数据状态保留 | 手工 | ☐ |
| README 六项齐全 | `README.md` | ☐ |
| AI 说明已填 | `README.md` | ☐ |
| 截图 6 张 + 视频 ≤2 分钟 | `screenshots/`、`demo.mp4` | ☑ |
| 四档宽度无横向溢出 | 手工 | ☐ |
| 打包 zip 或仓库 | 交付 | ☐ |

---

## 12. 已知问题与边界声明

- 无删除/编辑：题面仅要求展示、新增与状态更新；
- 筛选档位不持久化，刷新回「全部」；
- 编号唯一性口径为 trim 后大小写不敏感；
- 单机存储，无后端、无多用户、无并发控制；
- 未做国际化（深色模式已在交付阶段补充，跟随系统 `prefers-color-scheme`）。

> 注：第 7 节为方案阶段的 20 条计划用例，交付时扩充为 42 条自动化断言，结果见 README 第四节。

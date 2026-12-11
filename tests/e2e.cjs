// 可选的端到端验收脚本：不参与页面运行，仅供复核。
// 用法：npm i -D playwright-core（或全局 playwright）后
//   node tests/e2e.cjs index.html            # 默认用本机 Edge
//   BROWSER_CHANNEL=chrome node tests/e2e.cjs index.html
let chromium;
try { ({ chromium } = require('playwright-core')); } catch (e) { ({ chromium } = require('playwright')); }
const path = require('path');
const URL = 'file:///' + path.resolve(process.argv[2] || 'index.html').replace(/\\/g, '/');
const KEY = 'lanziao.taskmgr.v1';
const out = [];
const ok = (n, c, e) => out.push((c ? 'PASS ' : 'FAIL ') + n + (e === undefined ? '' : ' -> ' + e));

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(URL);
  await page.evaluate(k => localStorage.removeItem(k), KEY);
  await page.reload();

  const stats = () => page.evaluate(() => ['sTotal', 'sTodo', 'sDone'].map(i => document.getElementById(i).textContent).join('/'));
  const rows = () => page.$$eval('#listBody tr:not(.empty)', trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));
  const add = async (a, b, c) => { await page.fill('#fId', a); await page.fill('#fName', b); await page.fill('#fOwner', c); await page.click('#btnAdd'); };
  const err = id => page.textContent('#' + id);
  const tab = f => page.click(`.tab[data-filter="${f}"]`);

  let r = await rows();
  ok('初始 4 行', r.length === 4, r.length);
  ok('初始统计 4/2/2', (await stats()) === '4/2/2', await stats());
  ok('种子顺序与内容', r.map(x => x.slice(0, 4).join('|')).join(';') === 'T001|项目需求整理|成员A|待完成;T002|宣传文案撰写|成员B|已完成;T003|实验数据整理|成员C|待完成;T004|项目汇报材料制作|成员D|已完成');
  ok('编号建议 T005', (await page.getAttribute('#fId', 'placeholder')) === '如 T005', await page.getAttribute('#fId', 'placeholder'));

  await add('T005', '版本发布检查', '成员E');
  r = await rows();
  ok('新增后 5 行', r.length === 5, r.length);
  ok('新增状态待完成', r[4][3] === '待完成', r[4].join('|'));
  ok('统计 5/3/2', (await stats()) === '5/3/2', await stats());
  ok('提交后表单清空', (await page.inputValue('#fId')) === '' && (await page.inputValue('#fName')) === '');
  ok('编号建议更新为 T006', (await page.getAttribute('#fId', 'placeholder')) === '如 T006');

  await add('', '', '');
  ok('三字段空并列报错', !!((await err('eId')) && (await err('eName')) && (await err('eOwner'))), [await err('eId'), await err('eName'), await err('eOwner')].join(' | '));
  ok('空值不入库', (await rows()).length === 5);
  ok('aria-invalid 标记', (await page.getAttribute('#fId', 'aria-invalid')) === 'true');
  await page.fill('#fId', 'x');
  ok('输入后清除该字段错误', (await err('eId')) === '');

  await add('   ', 'x', '   ');
  ok('纯空白视为空', (await err('eId')).includes('不能为空') && (await err('eOwner')).includes('不能为空'));

  await add('T001', 'x', 'y');
  ok('撞种子 T001 被拒', (await err('eId')).includes('已存在') && (await rows()).length === 5, await err('eId'));
  await add('t001', 'x', 'y');
  ok('小写 t001 同样被拒', (await err('eId')).includes('已存在'), await err('eId'));
  await add('T005', 'x', 'y');
  ok('撞本批 T005 被拒', (await err('eId')).includes('已存在'));
  await add(' t005 ', 'x', 'y');
  ok('带空格小写 t005 被拒', (await err('eId')).includes('已存在'));

  await add('  T006  ', ' 带空格 ', ' 成员F ');
  r = await rows();
  ok('trim 入库', r[5][0] === 'T006' && r[5][1] === '带空格' && r[5][2] === '成员F', r[5].join('|'));

  await add('T007', '<img src=x onerror="window.__xss=1">', '成员G');
  ok('注入不执行', (await page.evaluate(() => !window.__xss && !document.querySelector('#listBody img'))));
  ok('注入原样显示', (await rows())[6][1].startsWith('<img'));

  // 统计 7/5/2
  await page.click('#listBody .do[data-id="T001"]');
  await page.click('#listBody .do[data-id="T003"]');
  ok('标记 T001/T003 完成后 7/3/4', (await stats()) === '7/3/4', await stats());

  await tab('done');
  r = await rows();
  ok('筛已完成 4 行且统计不变', r.length === 4 && (await stats()) === '7/3/4', r.length + ' | ' + await stats());
  ok('已完成行无按钮', (await page.$$('#listBody .do')).length === 0);
  await tab('todo');
  r = await rows();
  ok('筛待完成 3 行且统计不变', r.length === 3 && (await stats()) === '7/3/4');
  ok('待完成行都有按钮', (await page.$$('#listBody .do')).length === 3);

  // 在「已完成」档新增 → 自动回「全部」
  await tab('done');
  await add('T008', '回归测试', '成员H');
  ok('已完成档新增后回到全部', (await page.getAttribute('.tab[data-filter="all"]', 'aria-selected')) === 'true' && (await rows()).length === 8);

  // 全部完成后筛待完成 → 空态
  while (await page.$('#listBody .do')) await page.click('#listBody .do');
  ok('全部完成 8/0/8', (await stats()) === '8/0/8');
  await tab('todo');
  ok('空筛选提示', (await page.textContent('#listBody')).includes('当前筛选下没有任务'));

  // 持久化
  await page.reload();
  r = await rows();
  ok('刷新后 8 行', r.length === 8, r.length);
  ok('刷新后统计 8/0/8', (await stats()) === '8/0/8');
  ok('刷新后种子不重复', r.filter(x => x[0] === 'T001').length === 1);
  ok('刷新后筛选回全部', (await page.getAttribute('.tab[data-filter="all"]', 'aria-selected')) === 'true');
  await page.reload();
  ok('二次刷新仍 8 行', (await rows()).length === 8);

  // 清空数组不回填种子
  await page.evaluate(k => localStorage.setItem(k, '[]'), KEY);
  await page.reload();
  ok('存储为 [] 时不偷偷播种', (await rows()).length === 0 && (await stats()) === '0/0/0');
  // 损坏数据回退种子
  await page.evaluate(k => localStorage.setItem(k, '{bad json'), KEY);
  await page.reload();
  ok('损坏 JSON 回退种子', (await stats()) === '4/2/2');

  // 响应式
  for (const w of [375, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    const d = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(`${w}px 无横向溢出`, d <= 0, d);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  const hs = await page.$$eval('#listBody tr', trs => [...new Set(trs.map(t => Math.round(t.getBoundingClientRect().height)))]);
  ok('表格行高统一', hs.length === 1, hs.join(','));

  ok('控制台无报错', errors.length === 0, errors.join(' ; '));

  // 无存储降级：屏蔽 localStorage
  const ns = await browser.newContext();
  await ns.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
  });
  const np = await ns.newPage();
  const nerr = [];
  np.on('pageerror', e => nerr.push(e.message));
  await np.goto(URL);
  ok('存储被禁时显示提示且可用', (await np.isVisible('#persistWarn')) && (await np.$$('#listBody tr')).length === 4 && nerr.length === 0, nerr.join(';'));

  await browser.close();
  const pass = out.filter(s => s.startsWith('PASS')).length;
  const text = out.join('\n') + `\n通过 ${pass} / ${out.length}\n`;
  console.log(text);
  process.exit(pass === out.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });

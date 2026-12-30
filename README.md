# openui-live-editor

在渲染好的页面上直接编辑 [OpenUI Lang](https://www.openui.com) 报告。DSL 和 `$data` 是两个独立的输入，改完也分别导出。

```bash
npm install
npm run dev
```

## 编辑

- **标题、固定文案、表头**：点击修改，写回 DSL
- **数值、表格单元格、文案里的数据**：点击修改，写回 `$data`，引用它的图表和文案一起更新
- **表格行**：指向一行，右侧出现在下方加一行和删除这一行的按钮；手机上先点一下这一行
- **模块**：左侧拖动排序，眼睛图标隐藏或恢复
- **源码**：右上角打开，DSL 和 `$data` 各自可编辑、打开文件、下载

回车或移开焦点保存，Esc 取消，Ctrl/⌘+Z 撤销，Ctrl/⌘+Shift+Z 重做。

所有内容只留在当前页面，不上传，也不写入浏览器存储。刷新前请先下载。

## 接入自己的页面

```tsx
import { Canvas, Outline } from "./editor";

<Outline dsl={dsl} data={data} onDslChange={(dsl) => setDoc((doc) => ({ ...doc, dsl }))} />
<Canvas dsl={dsl} data={data} onChange={(change) => setDoc((doc) => ({ ...doc, ...change }))} />
```

`src/editor` 不依赖示例页面的其他代码。

## 工作方式

- 渲染器告诉每个组件它来自哪条语句，由此找到对应的表达式：字符串在 DSL 里，`$data.a[0].b` 和 `@Each($data.a, "row", […row.b…])` 在数据里。
- 改 DSL 时只替换那一小段文本，其余格式和注释不变。
- 增删行改的是 `$data` 里的整条记录，用到它的表格和图表都会变。DSL 里按位置取的行（`$data.a[2]`）会跟着调整，仍指向原来那条；正被这样引用的行不能删。
- 隐藏模块是把名字从 `root` 的列表里去掉，语句仍保留在 DSL 里，所以重新打开后还能恢复。用 `mergeStatements` 处理这份 DSL 会清掉隐藏的模块。

## 限制

- 计算结果只读，例如 `@Avg(…)`，以及先经过 `@Sort`、`@Filter` 的表格。
- 直接写在别的组件里、没有名字的组件只读，例如 `Card([Text("…")])`。
- 图表通过它引用的数据修改，不能直接拖动；改表头不会改图例。
- 数字按 JSON 保存，`7.0` 会变成 `7`。

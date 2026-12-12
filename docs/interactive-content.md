# 正文交互容器 · 协议 1

公开文章和课程笔记可以在段落之间使用 `::interactive-lab`。每个容器单独保存读者的操作。作者在一个地方定义变量的范围和初值，滑条、数字框、读数和曲线通过变量名相连。

## 在 Markdown 中编写

```md
::interactive-lab
---
title: 观察参数变化
spec:
  protocol: 1
  state:
    a: { initial: 1, min: -3, max: 3, step: 0.1 }
  derived:
    slope: 2*a
  layout:
    type: stack
    children:
      - type: grid
        children:
          - { type: slider, label: 横坐标, bind: a }
          - { type: number, label: 精确输入, bind: a }
      - { type: math, tex: 'f''(@{a}) = @{slope}' }
      - { type: value, label: 切线斜率, read: slope, precision: 1 }
      - { type: reset }
---
移动横坐标，观察抛物线 $y=x^2$ 的切线斜率。
::
```

多篇文章可以共用同一份配置。把上面 `spec` 内的对象保存为 `app/labs/tangent.json`，正文改用 `::interactive-lab{title="切线斜率" src="tangent"}`，下一行以 `::` 闭合。文件名使用小写英文字母、数字、短横线或下划线，以字母或数字开头。配置会进入公开的静态资源。单篇使用时直接写 YAML 即可。

## 参数和计算

- `state` 中每项都要写 `initial`、`min` 和 `max`。连续输入的 `step` 默认 1，初值和上限须落在从下限起算的刻度上。枚举输入再写 `options`，每项为 `{ label: 名称, value: 数字 }`，初值取其中一个值。
- `derived` 按依赖顺序计算，允许引用稍后声明的变量。变量名从英文字母开始，后面可用字母、数字或下划线，最长 40 字符。保留 x、t、pi、e 和一元函数名。变量和派生值合计最多 24 个。
- 表达式使用显式乘号，支持 `+ - * / ^`、圆括号、常量 pi 和 e、一元函数 sin、cos、tan、exp、log、sqrt、abs，以及二元 min 和 max。每式最多 256 字符。无穷或非数读数显示为「未定义」，曲线在无效采样点断开。
- 任意节点可附加 `when: { variable: 变量名, equals: 数值 }`，适合根据枚举切换公式、曲线或说明。相等比较采用精确数值。切走时该节点卸载，再次显示时局部答题与分步进度会重新开始。
- 文本与公式用 `@{变量名}` 插入当前数值，保留至多七位有效数字。需要固定位数时用 value。TeX 用 YAML 单引号包裹，直接写反斜杠，省去美元符号。

## 可组合节点

| type | 编写方式 |
| --- | --- |
| stack、grid | children 列出子节点，分别纵排或按可用宽度分栏。grid 的 columns 指定 1–4 列，默认 2，窄屏自动减少。每组 1–32 项，整棵树最多 8 层、96 项 |
| text、math | 分别填写 text 或 tex |
| slider、number | 填写 label 和 bind，可共用一个有步长的数值变量 |
| select、radio | 填写 label 和 bind，绑定带 options 的枚举变量。选项值互异，枚举省略 step |
| toggle | 填写 label 和 bind，绑定 0–1 整数，1 表示开启 |
| button | label 为按钮文字，target 为可写变量。action 取 set 时用 value 指定合法数值，increment 和 decrement 按变量步长增减，到边界后禁用 |
| progress | label、read 和正数 max，显示当前读数及相对进度 |
| value | label 和 read，precision 为 0–10 位小数，默认 3 |
| reset | 恢复初始参数及内置题目、步骤和图表的局部状态 |
| plot | label、xRange、yRange 和 y。范围为两个递增数字。普通函数以 x 为自变量。另写 x 表达式即切换为参数曲线，横纵表达式均以 t 为自变量，domain 默认从 0 到 2π。xLabel、yLabel 可写轴名和单位 |
| chart | label、columns 和 rows，mode 可选 line、scatter、bar。每行 2–5 列，首列是横坐标，其余可填数字、null 缺测值或 `{ read: 变量名 }`。最多 1000 行 |
| quiz | label 为题干，options 为互异的选项文字数组，answer 为正确选项全文，explanation 为解析。choice 可绑定 0 到选项数的整数变量，0 表示未选择，选项从 1 开始 |
| steps | label 为标题，steps 按顺序列出每步文字。position 可绑定 1 到步骤总数的整数变量，cumulative 为 true 时显示此前所有步骤 |

plot 可通过 formula 覆盖自动排版的公式，curves 可追加至多三条共用横坐标的曲线，每条填写 label 和 expression。容器共允许 16 条曲线、10000 个图表单元格。chart 可用 xLabel、yLabel 和 source 指明轴名、单位和来源。标签、坐标轴名称、曲线图例、步骤文字、测验解析及 formula 也支持 `@{变量名}`。数值计算使用浮点数，曲线在定义域上等距取 481 个点，对陡变段追加有上限的中点采样并裁剪到视窗。窄于采样间距的结构可能遗漏。

每个容器维护独立的参数值。修改一个输入后，容器按依赖顺序更新相关派生值。中间结果没变时，不再沿这条依赖继续计算。每条曲线与每个读数分别跟踪所用变量，单独更新图例文字不会重新采样。数字框只接受范围内的有效刻度，失焦或按回车、Esc 时恢复最近的有效值。

静态页面使用初始值。读者操作发生在当前容器，刷新恢复初始值。导出正文时保留当前参数、读数和图形，步骤与解析沿用正文组件的展开规则。

## 给作者和生成工具

以 [JSON Schema](../schemas/interactive-lab.schema.json) 为结构约束，生成 protocol、state、derived 和 layout。先明确单位、定义域、参数边界，再列出每个控件写入的变量与每项输出读取的变量。用已知点核对数学结果。配置中的普通字符串按文本呈现。

[协议定义](../app/utils/interactive-lab-schema.ts) 决定合法属性。[编译器](../app/utils/interactive-lab.ts) 检查表达式、依赖、范围与绑定。Nuxt Content 解析文章时调用同一编译器，并报告出错的容器。浏览器遇到错误时在容器内显示提示。

将 [组件目录](../registry/interactive-components.json) 和 Schema 一起提供给生成工具。可直接使用以下创作要求。

> 请按协议 1 输出一份可放入 spec 的 JSON 对象。先确定每个输入的取值范围和单位，再用派生表达式连接读数与图表。把正文解释写在容器的 Markdown 插槽里。附上两个能手算核对的参数点和一个边界情形。

修改协议后运行 `node --experimental-strip-types scripts/lab-schema.mjs --write` 同步两份机器可读文件。正文回归由 `scripts/check-technical-prose.mjs` 承担，源文件阶段检查配置和数学结果，构建产物阶段检查初始 HTML。

## 在正文试验页验收

四份配置都可从[试验页源码](../content/posts/component-gallery.md)进入。分别拖动两处名为 p 的参数，观察它们能否独立复位。在手机和桌面、深浅色模式下分别操作一次，再将改动后的结果导出为 PNG 或 PDF。

| 配置 | 观察点 |
| --- | --- |
| [圆](../app/labs/circle.json) | 在数字框输入 3，滑条同步，面积约 28.274，周长约 18.850。重置后两项均约 12.566 |
| [正弦波](../app/labs/sine.json) | 角频率为 2 时周期约 3.142，振幅为 0 时显示常函数说明 |
| [范数单位球](../app/labs/norm-ball.json) | 依次选择 1、2、4 和 ∞，检查公式、图形及说明同步。0 仅作为无穷范数的枚举编码 |
| [二项分布](../app/labs/binomial.json) | 拨到 0.5，四根柱子的高度依次为 0.125、0.375、0.375、0.125。第二步显示 0.875，选择第二项后出现复位概率按钮 |

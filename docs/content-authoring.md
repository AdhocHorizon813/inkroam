# 内容创作指南

## 在正文中插入组件

可直接查看[正文组件试验页](../content/posts/component-gallery.md)并复制其中的写法。

若多处读数、公式、图形需要共用一组参数，请使用 [交互容器与配置协议](interactive-content.md)。

### 通用页面嵌入接口

在正文任意位置使用 `::page-embed`。必填的 `src` 是目标地址，`title` 为窗口提供可访问名称，也用作独立打开时的链接文字。

```md
::page-embed{src="/about" title="关于纸上漫游" width="800" height="450"}
::
```

`width` 是最大展示宽度，`height` 是展示高度，单位均为 CSS 像素，默认 800 × 500。默认让子网页随窗口排版。若要锁定子网页的排版分辨率，同时填写 `viewport-width="1280" viewport-height="720"`，组件会等比缩放并居中。较窄的屏幕上，自适应视口通常更利于操作。

Vue 页面或组件可以直接导入同一个实现：

```vue
<script setup lang="ts">
import PageEmbed from '~/components/content/PageEmbed.vue'
</script>

<template>
  <PageEmbed src="/notes/functional-analysis/test-norm-and-distance" title="范数与距离" :height="480" />
</template>
```

`src` 支持站内路由、公开静态文件和 HTTPS 地址。以 `/` 开头的地址相对站点部署路径解析，查询参数和锚点一并传入。例如 `/embeds/water_cube.html?quality=0.8` 中的精度由水立方自己解释。其他页面可以定义自己的参数。浏览器会遵守第三方站点的嵌入策略，静态文件和外站在隔离沙箱中运行，依赖同源存储的页面可能需要单独打开。嵌套的站内页面保留链接以避免递归，导出正文时也会保留目标链接。

### 在归档里混放文章和笔记

归档首页的「按文件夹浏览」打开目录。文章与笔记可以放进同一文件夹，该文件夹也可以包含子文件夹。条目保留原来的正文地址。

例如，要把一篇文章和一篇笔记放进「数学 → 线性代数」，在两篇 Markdown 的 frontmatter 中都加一行：

```yaml
archiveFolder: math/linear-algebra
```

归档会根据路径自动建立各级目录。要指定中文名称，在 `app/data/archive-folders.json` 的现有对象中增加 `"math": "数学"` 和 `"math/linear-algebra": "线性代数"`。只填写名称也可以预建空目录。每段路径使用小写英文字母、数字或单连字符，层级之间用斜杠。更改中文名称后，原分享地址仍然有效，例如 `/archive?folder=math/linear-algebra`。

目录行显示整个子树的文章和笔记总数。打开目录可以看到直属子目录和直接归入此处的正文，正文按年份排列。未填写 `archiveFolder` 的条目显示在归档首页的时间线。

公开文章和普通课程笔记可以直接使用以下 MDC 块。组件名和结束符各占一行，正文沿用 Markdown，可以混排列表、公式、图片和代码。加密笔记在本机解锁后由独立的 Markdown 渲染器显示，目前不解析这些组件。

### 提示或定义

```md
::note-callout{title="定义 · 树的高度"}
本文约定根结点在第 1 层。树的高度等于最深结点所在的层数，因此只有根结点的树高为 **1**。
::
```

### 折叠推导或答案

用标题提出问题，读者可以先思考，再点击标题或用键盘展开。导出 PDF 和 PNG 时会自动展开答案。

```md
::note-reveal{title="为什么高度为 3 的二叉树最多有 7 个结点？"}
根占第 1 层。每个结点最多有两个孩子，所以第 2 层至多有 2 个结点，第 3 层至多有 4 个。

逐层相加得到 $1+2+4=7$。每一层都填满时取到这个上界。
::
```

### 并排对照

`#left` 和 `#right` 各自开始一栏，栏名写在组件首行。阅读栏较窄时，两栏按原顺序上下排列。

```md
::note-compare{left="按结点计高" right="按边计高"}
#left
从根到最深叶子的路径上有几个结点，树就有多高。单结点树高为 **1**。

#right
从根到最深叶子的路径上有几条边，树就有多高。单结点树高为 **0**。
::
```

### 扩展组件与数学绘图

以下接口供公开文章与课程笔记使用。完整、可复制的 MDC 源码见 [正文组件试验页](../content/posts/component-gallery.md)。组件内的段落、公式、图片继续使用原本的 Markdown 写法。

| 想表达的内容 | 作者接口 | 阅读与导出 |
| --- | --- | --- |
| 同一问题的几种讲法 | `::note-tabs{labels="直观,推导"}`，按顺序填写 `#tab-1`、`#tab-2`，每个标签对应一个插槽 | 方向键切换，Home / End 跳到两端。静态 HTML 和正文导出列出所有页签 |
| 定理、定义或反例 | `::note-theorem{kind="命题" number="1" title="距离缩放" id="affine-distance"}`，正文用 `#statement`，证明用可选的 `#proof` | 省略编号时按文内顺序分配，避开手写编号。`:theorem-ref{to="#affine-distance"}` 引用定理，悬停或聚焦可预览陈述 |
| 简短注释 | 正文中写 `[^distance]`，另起段写 `[^distance]: 注释内容` | 鼠标悬停、键盘聚焦或触屏轻点可预览注释。桌面点击直接跳转；触屏可再点编号或选「跳到原文」。文末回链返回引用处，两端均留出导航栏空间 |
| 推荐延伸阅读 | `::note-link-card{to="/posts/component-gallery"}`，默认插槽可以填写推荐理由 | 从公开内容集合读取标题、摘要和阅读时间。站外 HTTP(S) 链接由作者提供 `title` 和 `description` |
| 对比处理前后 | `::image-compare{before="原片" after="黑白" after-filter="grayscale"}`，在 `#before` 放原片即可。已有处理后的图片时可省略滤镜，在 `#after` 放同一原片、同一裁切的处理结果 | 拖动图下滑条或按方向键，图中分界线随之移动。静态 HTML 和导出依次呈现两个状态及说明 |
| 从公式生成曲线 | `::math-plot` 的 YAML 属性 `expression` 用于计算。可在 `#formula` 插槽用 `$...$` 写读者看到的数学式 | 初始曲线可静态呈现。导出采用读者当前参数、曲线及数值 |
| 从观测值画图 | `::data-chart` 配合 YAML 属性块 | 折线按输入顺序连接。空值断线，可展开原始表格，导出时表格展开 |
| 图片画廊 | `::note-gallery` 中每张 Markdown 图片独占一段 | 自动换列，图片沿用文章灯箱 |
| 图上标注 | `::note-hotspots` 的 `#image` 放一张图片，`points` 为含 `x, y, label` 的数组 | 坐标为从左上角算起的百分比。可用 `#point-1` 等插槽补充说明，静态正文和导出列出所有标注 |
| 时间线 | 在 `::note-timeline` 中写 Markdown 有序列表 | 按作者给出的顺序呈现，事件中可以使用公式、链接及图片 |
| 信息框 | `::note-infobox` 提供标题和 `fields` 数组，每项含 `label, value` | 适合模型假设、人物或作品资料。需要排版的公式放在默认插槽 |
| 逐步推演 | `::note-stepper{title="推导"}`，每步写在 `#step-1`、`#step-2` 等插槽 | 可前后翻步或直接选步。YAML 设置 `cumulative: true` 可保留前面各步；导出依次列出全部步骤 |
| 自测 | `::note-quiz` 配置 `title, options, answer`，解析放在 `#explanation` | 答案用选项原文；单个字符串为单选，字符串数组为多选。判断题给两个选项。简单填空省略选项，答案使用字符串，去除首尾空白后精确匹配。提交后显示解析。导出会保留当前勾选项或填空作答，并展开答案与解析 |
| 文件下载 | `::file-card{src="/pdfs/..." title="练习" type="PDF"}` | 文件放在 `public` 下，填写站内根路径，可在插槽写说明 |
| 文献条目 | `::note-citation{author="作者" year="2026" title="题名"}`，可选 `url` | 引用位置由作者决定，可结合正文脚注使用 |
| 编号公式 | 在 `::numbered-equation{id="eq-heat" number="2.7"}` 内使用普通的独立行 `$$` 数学块。ID 以英文字母开头，可用数字、下划线、短横线，在该文章内唯一 | 右侧编号是固定链接。作者指定编号，增删其他公式不会导致它变化 |
| 行内引用公式 | 写 `:equation-ref{to="#eq-heat"}`。同篇引用在构建时读取目标编号，允许先引用后定义。跨篇用文章或笔记的完整站内路径加锚点，并填写目标的 `number` | 点击沿用正文锚点滚动，导航栏下方显示目标公式 |
| 翻卡复习 | `::flashcards{title="复习"}`，每张卡成对填写 `#front-1` 和 `#back-1` 等插槽，支持 Markdown 公式及图片 | 按编号顺序复习。换卡从题面开始，静态正文与导出按顺序保留所有题面和答案 |
| 正文音频 | `::audio-player` 填写 `title` 和指向 public 音频文件的站内路径 `src`。文字转录放在默认插槽 | 点击播放后加载，可定位和调速。正文音频与全站音乐互斥播放，导出保留标题、原文件链接和转录 |
| 数值指标 | `::stat-card` 填写 `label, value`，可选 `unit, baseline, caption, source`。需要链接的出处可写在默认插槽 | 比较基准写明对象、数值和单位。多个指标可放进 `::stat-group`，内层卡片使用 MDC 的三级冒号，随阅读栏宽度自动换列 |
| 代码差异 | 使用语言为 `diff` 的 Markdown 围栏 | 每行以 `+`、`-` 或空格开头，复用代码块高亮与复制 |
| 对比两份代码 | 在 `::code-diff` 的 `#before` 和 `#after` 插槽中各放一个带语言的完整代码围栏 | 构建时自动计算统一差异。宽栏并排、窄栏优先显示差异；选择「完整版本」可单独复制修改后的代码。导出保留两份源码 |

**函数绘图。** 必填 `title` 和 `expression`。自变量是 `x`，参数通过 `parameters` 数组声明，每项含 `name, min, max, step, value`，可选中文 `label`。坐标范围由 `xMin, xMax, yMin, yMax` 给定。表达式支持数字、圆括号、显式乘除加减、幂 `^`、常数 `pi, e` 和单参数函数 `sin, cos, tan, exp, log, sqrt, abs`。例如 `exp(-a*x)*sin(x)` 可用于观察衰减振荡。参数在每个图中独立。组件先等距采样 481 点，在陡变处追加中点采样，再按坐标窗口裁剪线段。遇到非有限值或无法分辨的跳变时断线。尖峰和高频振荡仍可能漏采，不能据图判定连续性。

可选的 `metrics` 接受最多八个命名读数，每项含 `label` 和 `expression`。读数使用当前参数，不能引用横坐标 `x`。试验页的正弦波与热传导示例展示了同一组件如何驱动不同课程的曲线和读数。

要画圆周等参数曲线，用 `xExpression` 和 `expression` 分别描述横纵坐标。此时自变量是 `t`，取值范围由 `tMin`、`tMax` 指定，默认从 0 到 2π。参数曲线使用正方形画布，横纵坐标范围取相同跨度时等比例显示。试验页的圆周与范数单位球采用同一接口。

**多曲线绘图。** 主曲线仍写在 `expression`，用 `label` 命名。用 `curves` 数组再添加最多三项，每项含 `label, expression`，同图曲线共用参数和横坐标。设 `grid: true` 显示网格，`xLabel, yLabel` 标注坐标轴。图下可保存当前图的 SVG 或三倍尺寸 PNG。

**数据图表。** 折线、散点、分组柱状图分别使用 `mode: line | scatter | bar`。提供标题、`columns` 和 `rows`，首列是数值横坐标，后续一至四列为系列。缺测写 `null`，零值写 `0`。数值时间戳可设 `sortX: true` 按时间连线，原始表保留录入顺序。直方图使用 `mode: histogram` 和一维数值数组 `samples`，`bins` 指定等宽分箱数（1 至 100），显示频数，最大样本归最后一箱。可选 `source, xLabel, yLabel, xMin, xMax, yMin, yMax`。多系列图可点击图例切换显示，至少保留一组。横轴可围绕中心缩放。移动指针或触摸图面可读取当前系列的值，键盘聚焦图面后用方向键逐点查看，Home 和 End 跳到首尾，Esc 收起读数。保存 SVG 或 PNG 会保留当前视窗、可见系列和图例。

### 复习、引用与媒体

| 写作需求 | 正文接口 |
| --- | --- |
| 成组自测 | 在 `::quiz-group{title="章节自测"}` 中嵌套 `:::note-quiz`。整组统一提交，每题等权，未作答计零。独立题用 `feedback: instant` 开启即时反馈；`explanations` 按选项原文映射错因。填空的 `answer` 数组表示任一可接受答案，有选项时数组表示多选。 |
| 公式变换 | `::formula-steps{title="推导"}` 的 `#step-1` 写等式，`#reason-1` 写这一步依据，依次编号。读者可逐步高亮当前变换，所有步骤保留在正文中。 |
| 术语解释 | `:definition-tooltip[术语]{to="#definition-id"}` 从同文目标预览解释。跨文使用完整站内路径及锚点，填写 `description` 作为预览。 |
| 引用文献库 | 文件置于 `public` 下，用 `::note-bibliography{src="/references/library.bib"}` 指定文献表位置；也可使用 CSL JSON 对象或数组。正文写 `:cite-ref{target="文献键"}`，依首次出现顺序编号。没有行内引用时列出整库。手工 `note-citation` 填写 `id` 后也可引用；一篇只放一个文献表。 |
| 视频与字幕 | `::video-figure` 填写 `title, src`，可选 `poster, captions, lang`。字幕使用 WebVTT，默认插槽写说明或转录。媒体文件使用站内根路径。 |
| 地图 | `::map-figure` 填写 `title, src, alt`，使用本地静态底图。可选 `attribution` 和 `points`（每项含百分比 `x, y` 及 `label`）。各地点说明使用 `#point-1` 等插槽。 |
| 角色档案 | `::character-sheet` 填写 `name`，可选站内肖像 `portrait` 以及 `fields` 键值数组，正文放在默认插槽。 |

**媒体与排版选项。** `note-gallery` 可选 `layout: grid | carousel | focus`、`title` 和裁切比例 `ratio`。原有 Markdown 图片继续可用，也可提供 `images` 数组（每项含站内 `src, alt`，可选 `caption`）。图片对比用 `initial` 指定起始百分比，`direction: horizontal` 改为水平分界线，`ratio` 和 `align` 控制裁切及对齐。热点图支持上一处、下一处与完整地点列表。

`note-link-card` 支持 `layout: compact | summary` 及 `cover`。站内摘要卡可显示日期、课程和阅读时间。`note-timeline` 默认为纵向，可指定 `layout: horizontal` 并使用 `events` 数组（每项含 `title, date`，可选 `end, description`），`#event-1` 等插槽可放图文。`note-infobox` 可指定 `cover, coverAlt`，用 `float: true` 让宽屏文字绕排。

`audio-player` 可提供预先计算的归一化振幅数组 `peaks` 绘制静态波形。`file-card` 在构建时读取站内公开文件的实际字节数，无法找到文件时省略大小。正文音频和视频导出为原文件链接与文字说明。

## 数据结构讲义的实测输出与交互

每个裸`c`围栏需是含`int main(void)`的完整独立程序。短示例放在相应知识点旁，解释变量、输入约束和每步状态，不集中堆到文末。

审阅代码后执行`node scripts/check-study-code.mjs --write-outputs`：脚本逐段用GCC C17严格编译、执行断言，全部成功才更新代码后的study-run标记区，并保存tmp/study-code-*/execution-report.json（编译器版本、源码SHA256、stdout、stderr、退出状态）。默认不加参数只校验，输出或源码哈希不同会失败。Windows旧MinGW用__USE_MINGW_ANSI_STDIO启用标准格式化。生成区不要手工伪造；程序数量改变需同步脚本预期及教学文档。

这会在本机执行仓库C代码，不是安全沙箱；只运行经过审阅的可信示例，不用于读者提交的任意代码。网站展示静态实测结果，不提供在线C执行服务。样例测试通过不等于对所有输入的证明。

`--write-outputs`要求每个程序连续执行两次的stdout/stderr相同才允许整批写入，避免一次采集异常覆盖旧输出。本系列示例必须保持确定性，不把地址、当前时间或随机临时路径写入预期输出。第十四讲会创建并关闭临时文件做真实I/O测试，不触碰用户业务文件；这是可信代码检查，不是任意代码在线执行。

第二讲使用MDC组件`::tree-walk`（以单独一行`::`结束）。四种遍历采用固定教学树、手动逐步推进，没有额外依赖；正文保留最终序列作为无JS回退。逻辑测试为`node --experimental-strip-types scripts/check-technical-prose.mjs`，修改示例树时同步测试和正文。

## 新建一篇文章

1. 复制 `content/posts/_article-template.md`（带下划线前缀，不会被发布）；
2. 重命名为英文短横线文件名，例如 `my-new-article.md`——文件名会成为 URL 的 slug；
3. 填写 frontmatter，删掉模板里不需要的示例章节；
4. 确认 `draft: false` 后提交到 `main`，部署完成即上线。

模板里已经覆盖了标题、引用、列表、任务列表、代码块、表格、图片、分隔线等常用语法，可以直接当排版参考。

## 学习笔记

智能计算基础的 `nsga-ii.md` 使用 `::nsga-explorer{mode="dominance|sorting|crowding|selection"}`（每次选择一个 mode，以单独一行 `::` 结束）。四个模式分别演示占优关系、快速非劣排序、拥挤距离和环境选择；组件通过 `ArticleReader.vue` 显式注册，初始 SVG 与表格可无 JavaScript 阅读。纯计算位于 `app/utils/nsga-ii.ts`，例子限定无约束最小化，目标坐标不替代决策变量上的交叉、变异。专项验证运行 `node --experimental-strip-types scripts/check-nsga-ii.mjs`；以 `BASE_PATH=/inkroam/` 静态生成后加 `--built`，检查实际组件、公式和原图路径。该脚本独立运行，不改变现有统一检查的分组数量。

笔记正文下方会显示同课程的上一篇/下一篇。可选 frontmatter `order: 1` 指定学习顺序：有序号的笔记按序号升序，未填写的排在其后、按日期从早到晚，同日按路径稳定排序。建议一门课程统一填写序号；草稿不参与，只有一篇时只显示返回课程入口。课程归档仍保留按日期倒序，不改变此前的时间线。

话题目录筛选使用 `?q=名称`，话题详情类型筛选使用 `?type=posts` 或 `?type=notes`（默认全部）。刷新、复制网址和浏览器后退可恢复条件；从筛选目录进入话题后，“全部话题”返回链接保留名称条件。替换筛选不产生逐字的浏览历史，不触发页面切换动画；滚动恢复沿用 Nuxt 已有的 savedPosition 行为。

笔记与文章使用同一套 frontmatter、公式、目录和图片灯箱。复制 `content/notes/_note-template.md` 到对应课程目录，使用英文短横线文件名，完成后设置 `draft: false`；模板本身不进入内容集合。课程由所在目录确定，不需要另填课程字段，也不需要把课程名写成标签。

| 中文课程名 | 磁盘子目录 / 网页路径中的课程名 |
| --- | --- |
| C2 数学实验（MATLAB） | `c2-matlab` |
| 数据结构 | `data-structures` |
| 数学竞赛（数学专业类） | `mathematics-competition` |
| 数学物理方程 | `equations-of-mathematical-physics` |
| 泛函分析 | `functional-analysis` |
| 数理统计 | `mathematical-statistics` |
| 智能计算基础 | `fundamentals-of-intelligent-computing` |
| 随机过程 | `stochastic-processes` |
| 强化学习与科研入门 | `reinforcement-learning` |

例如 `content/notes/functional-analysis/normed-spaces.md` 发布到 `/notes/functional-analysis/normed-spaces`，课程主页为 `/notes/functional-analysis`，界面显示“泛函分析”。GitHub Pages 会自动加 `/inkroam/` 前缀，无须写进文件或链接。

`/notes` 显示课程入口与全部公开笔记的时间归档；课程页面只显示本课程笔记。全部归档包含文章与笔记，首页的最近文章和精选文章仍只包含文章，最近笔记单独按日期倒序展示，数量由外观面板的“最近笔记”独立控制。搜索与标签页包含两种内容。空课程也保留入口，草稿不进入公开列表。

新增课程时，在 `app/utils/courses.ts` 添加英文 slug 与中英文名称，再创建同名磁盘目录。当前支持 `课程/笔记.md` 两级结构，不支持课程下继续嵌套目录；避免在 frontmatter 手动覆盖 `path`。

数学竞赛（数学专业类）的高等代数目前按三章组织，一章一个 Markdown，`order` 为 1–3。目录为 `content/notes/mathematics-competition/`，章节依次为矩阵与行列式、线性空间与二次型、多项式。每章均含公式、推导、例题、自测解答与 `::algebra-explorer{mode="matrix|quadratic|polynomial"}` 交互图（实际使用时只填写其中一个 mode，以单独一行 `::` 结束）。图的初始 SVG 在静态生成时输出，不需要外部服务；数学计算在 `app/utils/algebra-explorer.ts`，组件在 `app/components/content/AlgebraExplorer.vue`。`node --experimental-strip-types scripts/check-competition-algebra.mjs` 检查三章元数据、公式语法与图形计算，加 `--built` 检查实际正文产物。新增内容仍须核验数学推导与真实浏览器排版，这些检查不代替人工审阅。

构建后运行 `node --experimental-strip-types scripts/check-notes.mjs` 检查首页模块顺序、导航顺序、五个课程静态页面及中文标题。首次实现已用临时公开/草稿笔记验证课程隔离、正文公式、搜索索引与草稿过滤，测试内容不保留在发布目录。

## Frontmatter 字段（文章与笔记共用）

定义在 `content.config.ts`，字段缺失时使用括号里的默认值：

| 字段 | 类型 | 默认 | 作用 |
| --- | --- | --- | --- |
| `title` | string | 必填 | 文章标题，也用于 `<title>` 与列表 |
| `description` | string | 必填 | 一句话摘要，出现在首页、归档与搜索 |
| `date` | string | 必填 | `YYYY-MM-DD`，归档分组与排序依据 |
| `tags` | string[] | `[]` | 第一个标签会显示在列表元信息里 |
| `readingTime` | string | `'5 分钟'` | 阅读时长文案 |
| `aiGenerated` | boolean | `false` | 显示「AI 生成」标识 |
| `aiAssisted` | boolean | `false` | 显示「AI 辅助」标识 |
| `pinned` | boolean | `false` | 置顶，排序优先级最高 |
| `featured` | boolean | `false` | 进入首页「精选文章」区块 |
| `draft` | boolean | `false` | 草稿，不进首页/归档/搜索/标签页 |

排序规则（`app/pages/index.vue`）：先按 `pinned DESC`，再按 `date DESC`。

四种标识的显示位置：

| 标识 | 首页列表 | 精选区块 | 归档 | 文章页 |
| --- | --- | --- | --- | --- |
| 置顶 | ✅ | — | — | ✅ |
| 精选 | ✅ | — | ✅ | ✅ |
| AI 生成 | ✅ | ✅ | ✅ | ✅ |
| AI 辅助 | ✅ | ✅ | ✅ | ✅ |

## 标签与 slug

`/tags` 是公开话题目录：从所有非草稿文章与笔记的完整标签数组统计，按篇数降序排列；重复标签和相同内容路径不重复计数，空白标签不展示。名称筛选不区分大小写，合并连续空格，不改变实际标签名及网址。归档“按话题浏览”、正文“浏览全部话题”均可进入目录。

单话题页 `/tags/<slug>` 保留原网址，使用 `TimelineArchive` 显示对应内容并提供返回目录入口；无内容时显示空状态。课程仍由笔记文件夹定义，不自动转换成标签。回归：`node --experimental-strip-types scripts/check-topics.mjs --built`（先运行子路径静态构建）。

标签通过 `app/utils/tags.ts` 做中文名 ↔ URL slug 的双向映射：

```ts
export const tagSlugMap: Record<string, string> = {
  '写作': 'writing',
  '图像生成': 'image-generation',
  // …
}
export const getTagSlug = (name: string) => tagSlugMap[name] || encodeURIComponent(name)
export const getTagName = (slug: string) => tagNameMap[slug] || decodeURIComponent(slug)
```

**新增中文标签时，请同时补一条 ASCII 映射。** 未映射的标签会走 `encodeURIComponent`，在 GitHub Pages 的 `BASE_PATH` 构建里可能触发 `/tags/...` 路由 prerender 500（`nitro.prerender.failOnError: true` 会让整个构建失败）。排查步骤见 [deployment-github-pages.md](deployment-github-pages.md#常见构建失败)。

## 内嵌 PDF

将文件放进 `public/pdfs/notes/<课程英文名>/<笔记标识>/`（文章用 `posts/<文章标识>/`，跨页共用素材可用 `shared/`）。子目录与图片一一对应，用来区分不同文章、不同页面，以及同一课程下的不同笔记。在笔记 Markdown 中使用：

```md
::pdf-viewer{src="/pdfs/notes/functional-analysis/normed-spaces/lecture-01.pdf" title="泛函分析 · 第一讲"}
::
```

**指令要独占一个段落**（前后各留一个空行），并用独立一行的 `::` 收尾。不要把它写进表格单元格、列表或引用块里：那样 MDC 只会当普通文字处理，页面上原样显示 `::pdf-viewer{…}`，组件完全不渲染。排查时先看生成 HTML 里有没有 `<section class="pdf-viewer">`，只有 `::pdf-viewer` 字面文字就说明指令被别的块级语法（表格最常见）吞掉了。

上述示例对应磁盘 `public/pdfs/notes/functional-analysis/normed-spaces/lecture-01.pdf`。组件会自动添加 GitHub Pages 的 `/inkroam/` 基础路径，不要手动写仓库前缀。只接受本地 PDF 路径，不接受外部网址、查询参数或父目录跳转。

目录调整（2026-09-27）：PDF 与图片一致，按用途从 `public/pdfs/` 一级目录迁入上述子目录，站内引用（Markdown、检查脚本、文档）已全部同步。**旧地址 `/pdfs/<文件名>.pdf` 不再有效，未保留兼容副本**；如果某个附件曾被站外引用，需要把引用更新到新路径。

`app/components/content/PdfViewer.vue` 按浏览器能力渲染三种形态：能内嵌的浏览器用原生 `<object type="application/pdf">`（翻页、缩放由浏览器提供）；`navigator.pdfViewerEnabled === false` 的浏览器（Chrome / Firefox for Android 等）显示卡片（文件名 + 一句说明 + 「在页面内阅读」/「打开原文件」）；点了「在页面内阅读」后加载 `app/components/PdfCanvasReader.vue`，用 PDF.js 把页面画到 canvas 上，支持翻页、缩放与横向滑动翻页。几个取舍：判据只看浏览器能力，不看设备类型或屏幕宽度——平板、手机横屏、iPad「请求桌面版网站」都走同一套逻辑，老浏览器没有该属性时只把 Android 当作不能内嵌；组件默认按卡片输出，挂载后确认能内嵌才替换成 `<object>`，这样手机不会白白下载整份附件，代价是能内嵌的设备首次渲染会看到卡片被阅读器替换；`pdfjs-dist` 只在点「在页面内阅读」时才下载（动态 `import()` + `defineAsyncComponent`），能内嵌的浏览器永远不请求它；画布没有文本层，PDF 里的文字不能选中、也不参与站内搜索；阅读器加载失败会退回卡片，附件入口始终可用。尚未做 PDF 全文索引（需要文本提取，扫描件还要 OCR）。

Markdown 入口照常进入课程、归档及搜索，但 PDF 内部文字不参与站内搜索；可将摘要和重要概念写在附件前面。PDF 全文索引需要额外文本提取，扫描件还需要 OCR。

## 图片用法

- 图片按用途放进 `public/images/backgrounds/`（全站背景）、`about/`（关于页）、`posts/<文章标识>/`（文章）、`notes/<课程英文名>/`（笔记）。笔记图片在课程目录下再按笔记标识分一级（如 `notes/fundamentals-of-intelligent-computing/genetic-algorithm-basics/`），与 PDF 的子目录约定一致，便于区分同一课程的不同笔记。没有素材的目录无需提前创建；跨页共享素材可用 `shared/`。
- 目录调整（2026-09-27）：图片从 `public/images/` 一级目录迁入上述子目录，站内引用（Vue、CSS、Markdown、模板、测试、文档）已全部同步。**旧地址 `public/images/<名字>.png` 不再有效，未保留兼容副本**；如果某张图曾被站外引用，需要把引用更新到新路径。
- Markdown 里用**以 `/images/` 开头的绝对路径**：

```md
![图片替代文字](/images/notes/functional-analysis/my-image.png)
```

构建时 Nuxt 会按 `BASE_PATH` 重写路径，线上实际输出为 `/inkroam/images/notes/functional-analysis/my-image.png`，无需手写仓库前缀。子目录名使用英文，与课程路径一致。

图片进入文章后会自动获得灯箱能力（点击放大、双击/滚轮缩放），并继承 `.article-content img` 的 `max-width: 100%; height: auto;`，不会变形。行为细节见 [article-image-lightbox.md](article-image-lightbox.md)。

图片下方的说明文字用普通段落书写即可；如果用 `<figure>` + `<figcaption>`，样式也已就绪。

## 表格、代码与 Mermaid

普通代码围栏请标注语言（如 `c`、`cpp`、`python`），构建时使用 Shiki 双主题高亮，无须客户端高亮引擎。工具栏显示语言、复制原文和当前块的太阳/月亮切换；默认跟随页面明暗，手动切换只影响当前块，不保存为全站偏好。复制成功以对号反馈，权限失败选中代码供手动复制。阅读外观中「代码材质」「代码模糊」独立控制所有普通代码块，遵循默认设置的管理与持久化规则，不影响 Mermaid 图。

文章/笔记统一使用 ArticleTable 的横向滚动容器和 ArticleCode 的多行代码容器；行内 code 的小背景不会应用到 pre 内。长行保留缩进并在自身滚动，不强制折行；表格保留原生 table 语义。样式位于 `app/assets/css/article-technical.css`，只影响正文技术内容，不改变页面背景、阅读设置与动画。

使用标准 `mermaid` 代码围栏编写流程图。Mermaid 11.17.2 只在图表接近视口时动态加载，普通代码不加载库；安全模式 strict、flowchart htmlLabels=false，不允许围栏里带初始化指令或 YAML 配置。每幅图建议写 accTitle/accDescr，图前后保留文字解释。无 JavaScript、加载失败或尚未接近可视区时保留源码；渲染后可展开源码。两种视觉和明暗通过已有变量/主题属性适配。图按 Mermaid 的原生尺寸绘制，**不自动等比缩小**（原生 1391px 的流程图压进窄栏只剩四成，字会被挤到看不清），装不下时在图表自己的容器里横向滚动，页面本身不横滚；显示比例由「阅读外观 → 图表尺寸」决定（0–100%，出厂 75%，属于「默认设置」的受管项，关掉开关才能自己调）。不要把 Mermaid 当作所有示意图的必要格式。

参考 [Mermaid 官方用法](https://mermaid.js.org/config/usage.html)。不使用 CDN、不上传笔记，不在构建端启动浏览器渲染图表。

## 数学公式

支持 LaTeX 公式，行内公式使用 `$...$`，独立公式使用单独成行的 `$$`：

```md
质能关系是 $E = mc^2$。

$$
\frac{1}{r^2} = \frac{8\pi G}{3c^2}\rho
$$
```

公式由 `remark-math` 和 `rehype-katex` 在构建时渲染，字体随站点打包。长公式在窄屏上可以横向滚动。展示公式源码时请使用行内代码或代码块；普通文本中的美元符号可以写成 `\$`。

## 搜索是如何工作的

搜索页用了两条数据源（`app/pages/search.vue`）：

1. `queryCollection('posts')`：拿全量文章，用于**标题匹配**；
2. `queryCollectionSearchSections('posts', { extraFields: ['description', 'date', 'tags', 'readingTime', 'draft'] })`：把正文按标题切成小节，用于**正文匹配**。

匹配逻辑是「空格分词 + 每词都必须命中」（AND），章节标题命中的每个词得 3 分。结果按文章路径归并，一篇文章只出现一次；文章标题匹配优先，其余按最佳章节分数、日期倒序排列。每篇默认展示前三处命中，其余可展开，章节链接直接定位到正文。关键词以文本节点高亮，不使用 HTML 注入。

这意味着：**小节标题写得好，搜索体验就好**。用 `##` / `###` 给内容分段，比写一大段长文更容易被搜到。

### 搜索中的公式

搜索匹配索引跳过 KaTeX 的 `math`（MathML）及 `annotation` / `annotation-xml` 节点，避免重复匹配。显示摘要则由 `app/utils/search-excerpt.ts` 从正文结构中单独提取：普通文字和完整公式分别保存，公式只取外层 KaTeX 中的一份 TeX 注解，绝不拼接多份渲染层。

`SearchExcerpt.vue` 将公式交给 KaTeX 排版，保留根号、分式、上下标；摘要截取不会截断公式，长公式可横向滚动。普通文字继续通过文本节点进行关键词高亮，公式使用 `trust: false` 禁止可信扩展，无法排版时显示“公式请见正文”。手写代码块中的公式源码仍作为普通内容保留。

回归验证：执行 `npm run generate` 后运行 `node --experimental-strip-types scripts/check-search-math.mjs`，使用实际黑洞文章检查索引去重、段落链接、摘要公式完整性及根号和分式排版。脚本使用当前固定版本 Content 的内部分节函数，升级该依赖时需同步检查。

结果元信息只显示首个标签，与首页分类规则一致，其余标签仍保留在文章中。“标题匹配”提示已移除，标题命中仍优先排序并保留关键词高亮。

## 文章目录

文章侧栏自动读取 Content 的 `body.toc.links`，显示二、三级标题，无需额外填写 frontmatter。电脑和手机都可展开、收起，桌面初始展开，手机初始折叠；随滚动标记当前章节。没有标题的文章不显示目录。实现位于 `app/components/ArticleToc.vue`，链接复用正文标题 ID 和现有锚点偏移，在页内平滑滚动，不触发页面入场动画。

## 发布前检查

- [ ] 文件放在 `content/posts/`，名字是英文短横线格式；
- [ ] `title` / `description` / `date` 已填写；
- [ ] 新用到的中文标签已在 `app/utils/tags.ts` 补上 ASCII slug；
- [ ] 需要置顶 / 精选 / AI 标识的字段已设置；
- [ ] `draft: false`；
- [ ] 本地 `npm run dev` 看过一遍排版（尤其是图片与代码块）；
- [ ] `npm run typecheck` 通过（新增内容通常不影响类型，但改 schema 会）。

## 常见问题

**文章不显示？**
先确认 `draft: false`，再确认文件名不是以下划线开头（下划线文件会被当作模板排除）。

**归档里年份不对？**
归档按 `date` 的前四位分组，日期格式必须是 `YYYY-MM-DD`。

**构建失败，报某个 `/tags/...` 路由 500？**
中文标签缺 slug 映射，按上文补 `tagSlugMap`。

**想给文章加封面图？**
目前 schema 没有 `cover` 字段。文章内的图片用 Markdown 写法即可；如果需要封面，需要先扩展 `content.config.ts` 的 schema 并在列表组件里消费该字段。

**改了 `content.config.ts` 的 schema 之后页面报错？**
Content 3 的索引需要重建，重启 `npm run dev` 或重新 `npm run generate`。

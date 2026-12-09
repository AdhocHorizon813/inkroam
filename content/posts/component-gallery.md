---
title: 正文组件试验页
description: 在同一页操作水立方、观察算法、展开推导，查看 Inkroam 正文组件的实际效果和写法。
date: 2026-12-06
tags: [可视化]
archiveFolder: component-gallery
readingTime: 7 分钟
aiGenerated: true
draft: false
---

## 把另一个页面放进正文

拖动水立方观察折射，点击水面激起涟漪。试着把面板上的渲染精度调低，比较水面边缘的清晰度。下方的链接可以单独打开作品。

::page-embed{src="/embeds/water_cube.html?quality=0.8" title="水立方 · 实时水光学" width="840" height="520"}
::

本例让水立方自行适应窗口。在正文任意位置粘贴以下两行，可以改为固定 1280 × 720 的内部视口，再等比放入 800 × 450 的展示窗口。

```md
::page-embed{src="/embeds/water_cube.html?quality=0.8" title="水立方" width="800" height="450" viewport-width="1280" viewport-height="720"}
::
```

同一个接口也能打开站内页面。下面是博客的关于页，窗口内可以独立滚动。

::page-embed{src="/about" title="关于纸上漫游" height="400"}
::

## 提示、对照与折叠

::note-callout{title="观察两种尺寸"}
窗口决定作品在文章里占多少空间。内部视口决定作品按多宽的页面排版。水立方另有渲染精度，可以单独调整 GPU 绘制的像素数。
::

::note-compare{left="自适应视口" right="固定视口"}
#left
窗口变窄时，作品也会重新排版。适合有手机布局的网页。

#right
先按指定尺寸排版，再等比缩放。适合需要保持坐标和布局的演示。
::

::note-reveal{title="把渲染精度从 100% 调到 80%，需要绘制多少像素？"}
保持窗口与设备像素比相同，宽和高各乘以 0.8。忽略取整，像素总数约为原来的 $0.8^2=64\%$。
::

## 可以逐步操作的演示

### 连续函数的两种读法

::note-tabs{labels="几何直观,代数推导"}
#tab-1
把直线的斜率加倍，同样的水平位移会产生两倍的竖直位移。

#tab-2
对于 $f(x)=ax+b$，两点间的函数值之差为 $a(x-y)$。取绝对值就得到下面的等式。
::

::note-theorem{kind="命题" title="仿射函数的距离缩放" id="affine-distance"}
#statement
设 $a,b,x,y$ 都是实数。若 $f(x)=ax+b$，则 $|f(x)-f(y)|=|a|\,|x-y|$。

#proof
展开差值得 $f(x)-f(y)=(ax+b)-(ay+b)=a(x-y)$。利用乘积的绝对值等于绝对值之积即得结论；当 $a=0$ 时两边均为零。
::

:theorem-ref{to="#affine-distance"} 说明，平移量 $b$ 不改变两点间的距离。[^distance]

[^distance]: 这里采用实数轴的通常距离 $d(x,y)=|x-y|$。同时平移两点，差值中的平移量相消，所以距离不变。

::note-link-card{to="/notes/functional-analysis/test-norm-and-distance"}
从实数轴转到向量空间，再看范数怎样决定距离。
::

### 振幅和角频率分别改变什么

::math-plot
---
title: 正弦函数的两个参数
expression: A*sin(w*x)
label: 可调波形
curves:
  - { label: 参考波形, expression: "sin(x)" }
grid: true
xLabel: x
yLabel: y
xMin: -6.28
xMax: 6.28
yMin: -2
yMax: 2
parameters:
  - { name: A, label: 振幅, min: 0, max: 2, step: 0.1, value: 1 }
  - { name: w, label: 角频率, min: 0.5, max: 4, step: 0.1, value: 1 }
metrics:
  - { label: 参数对应的周期, expression: "2*pi/w" }
---
先保持角频率为 1，把振幅调到 2，观察零点。再把角频率调到 2，观察相邻波峰的距离如何从 $2\pi$ 缩短到 $\pi$。

#formula
$y=A\sin(\omega x)$
::

### 热传导中哪种波形消失得快

考虑长度为 $\pi$、两端保持零温度的一根细杆。取热扩散系数为 1，初始温度为 $\sin(nx)$，则热方程 $u_t=u_{xx}$ 的解为 $u(x,t)=e^{-n^2t}\sin(nx)$。横轴是杆上的位置，可以固定时刻比较不同的初始波形。

::math-plot
---
title: 热方程单一模态的衰减
expression: exp(-n^2*t)*sin(n*x)
xMin: 0
xMax: 3.141592653589793
yMin: -1
yMax: 1
parameters:
  - { name: n, label: 模态序号, min: 1, max: 5, step: 1, value: 1 }
  - { name: t, label: 时间, min: 0, max: 1, step: 0.01, value: 0.2 }
metrics:
  - { label: 剩余振幅, expression: "exp(-n^2*t)" }
  - { label: 振幅减半所需时间, expression: "log(2)/n^2" }
---
把模态序号从 1 改成 2，保持时间不动。曲线多出一个内部零点，而振幅减半所需时间变为原来的四分之一。读数与曲线使用同一个 $n$。

#formula
$u(x,t)=e^{-n^2t}\sin(nx)$
::

### 从圆到范数单位球

**圆的面积与周长。** 把半径从 1 调到 2，再比较两项读数。周长加倍，面积增至四倍。两个读数和圆周上的每个采样点共用同一个半径。

::math-plot
---
title: 圆的半径
xExpression: r*cos(t)
expression: r*sin(t)
xMin: -3
xMax: 3
yMin: -3
yMax: 3
parameters:
  - { name: r, label: 半径, min: 0, max: 3, step: 0.1, value: 1 }
metrics:
  - { label: 面积, expression: "pi*r^2" }
  - { label: 周长, expression: "2*pi*r" }
---
#formula
$(x,y)=(r\cos t,r\sin t),\quad S=\pi r^2,\quad C=2\pi r$
::

**二维范数的单位球。** 图中画的是单位球的边界。把 $p$ 从 1 调到 2，菱形变为圆。继续增大 $p$，观察边界怎样趋近正方形。四个坐标轴截点始终在边界上。

::math-plot
---
title: 单位球的边界
xExpression: cos(t)/(abs(cos(t))^p+abs(sin(t))^p)^(1/p)
expression: sin(t)/(abs(cos(t))^p+abs(sin(t))^p)^(1/p)
xMin: -1.2
xMax: 1.2
yMin: -1.2
yMax: 1.2
parameters:
  - { name: p, label: 范数阶数, min: 1, max: 12, step: 1, value: 2 }
---
取方向向量 $v=(\cos t,\sin t)$，将它的两个坐标分别除以它的 $p$ 范数，得到该方向上唯一的边界点。在第一象限的对角线上，两个坐标都是 $2^{-1/p}$，可据此比较不同阶数。

#formula
$|x|^p+|y|^p=1,\qquad p\geq 1$
::


### 观测数据中的空缺

::data-chart
---
title: 两组温度观测（示例数据）
columns: [时间（小时）, 窗边（℃）, 室内（℃）]
sortX: true
rows:
  - [8, 17, 18]
  - [10, 20, 19]
  - [12, null, 20]
  - [14, 24, 21]
  - [16, 21, 20]
---
::

中午没有窗边读数，因此窗边曲线在这里断开。展开原始数据，可以查到同一时刻室内的温度。

### 同一扇窗，原片与黑白滤镜

拖动照片下方的滑条，让分界线扫过冬日的窗景。左侧保留原色，右侧应用黑白滤镜。留意窗框穿过分界线的位置，两侧的轮廓始终对齐。

::image-compare{before="原片" after="黑白滤镜" after-filter="grayscale" initial="35"}
#before
![冬日下午的教室窗外](/images/posts/xihan-parallel-universe/winter-window.jpg)
::

### 算法与矩阵

**二叉树遍历**。切换先序和层序，走两步，观察待处理结点分别放在栈和队列的哪一端。

::tree-walk
::

**线性代数**。在矩阵演示中观察行列式的变化。

::algebra-explorer{mode="matrix"}
::

**多目标优化**。比较两个候选解，观察支配关系。

::nsga-explorer{mode="dominance"}
::

## 让多个组件共用参数

::interactive-lab{title="半径如何改变面积与周长" src="circle"}
半径为 2 时，两项读数相同。把半径加倍，看看它们各自变成原来的几倍。
::

::interactive-lab{title="振幅和角频率分别改变什么" src="sine"}
先固定振幅，数一数横轴上相邻两个波峰之间的距离。再把振幅降到零。
::

::interactive-lab{title="不同范数下的二维单位球" src="norm-ball"}
切换范数，观察边界与坐标轴、对角线的交点。哪些点始终落在边界上？
::

::interactive-lab{title="至少成功一次的概率" src="binomial"}
每次试验的成功概率相同。试着从分布图中读出至少成功一次的概率，再翻到第二步对照。
::

## 图表、代码与表格

```mermaid
flowchart LR
  A[读取 Markdown] --> B[识别组件]
  B --> C[在正文展示]
```

```python
width, height = 800, 450
print(width * height)  # 360000
```

| 渲染比例 | 像素宽 × 高（设备像素比为 1） |
| --- | --- |
| 100% | 800 × 450 |
| 80% | 640 × 360 |

## 图片灯箱与 PDF

::note-gallery{layout="carousel" title="窗外与教室"}
![冬日下午的教室窗外](/images/posts/xihan-parallel-universe/winter-window.jpg)

![《汐寒》中的教室场景](/images/posts/xihan-parallel-universe/xihan-classroom.png)
::

点编号比较同一间屋子的三个时刻；点图中其他位置可打开灯箱。

::note-hotspots
---
title: 一扇窗的三个时刻
points:
  - { x: 17, y: 55, label: 上午的白光在桌面铺开。 }
  - { x: 50, y: 55, label: 午后能辨认出窗帘投下的阴影。 }
  - { x: 83, y: 55, label: 日落前只剩一道窄窄的金色。 }
---
#image
![窗边光照在三个时刻的变化](/images/posts/sunlight-curtains-and-interior-atmosphere/sunlight-one-room.svg)
::

::pdf-viewer{src="/pdfs/notes/functional-analysis/test-norm-and-distance/linear-functional-analysis-test.pdf" title="范数与距离 · PDF 示例"}
::

::file-card{src="/pdfs/notes/functional-analysis/test-norm-and-distance/linear-functional-analysis-test.pdf" title="下载《范数与距离》练习" type="PDF"}
::

## 一根细杆怎样冷却

::note-infobox
---
title: 一维热传导模型
fields:
  - { label: 空间区间, value: "[0, π]" }
  - { label: 两端温度, value: 0 }
  - { label: 热扩散系数, value: 1 }
---
::

::note-stepper{title="推导单个模态的半衰期"}
#step-1
取初始温度 $u(x,0)=\sin(nx)$，其中 $n$ 是正整数。因为 $\partial_{xx}\sin(nx)=-n^2\sin(nx)$，代入热方程后形状保持不变，只需追踪振幅。

#step-2
令 $u(x,t)=a(t)\sin(nx)$，比较系数得到 $a'(t)=-n^2a(t)$。初始振幅为 1，故 $a(t)=e^{-n^2t}$。

#step-3
令振幅等于 $1/2$，取自然对数，得 $t_{1/2}=\ln(2)/n^2$。
::

::note-timeline
1. **起始时刻**。各模态的振幅都是 1。
2. **经过一个二阶模态半衰期**。二阶模态的振幅为 $1/2$，一阶模态仍有 $2^{-1/4}$。
3. **经过一个一阶模态半衰期**。二阶模态已走过四个自己的半衰期，振幅只剩 $1/16$。
::

::note-quiz
---
title: 模态序号加倍，振幅的半衰期怎样变化？
feedback: instant
explanations:
  变为原来的一半: 衰减率取决于模态序号的平方，序号翻倍会让衰减率变成四倍。
  保持不变: 两种模态的初始振幅相同，衰减速度却不同。
options: [变为原来的一半, 变为原来的四分之一, 保持不变]
answer: 变为原来的四分之一
---
#explanation
衰减率与 $n^2$ 成正比。当 $n$ 加倍，衰减率变为四倍，到达相同振幅比例的时间就缩短至四分之一。
::

写程序时，时间指数中的平方很容易漏掉。下面的差异会影响二阶及以上的模态，一阶模态的结果恰好相同。

::code-diff
#before
```python
from math import exp
def amplitude(n, t):
    return exp(-n * t)
```

#after
```python
from math import exp
def amplitude(n, t):
    return exp(-(n ** 2) * t)
```
::

::note-citation{id="fourier1822" author="Joseph Fourier" year="1822" title="Théorie analytique de la chaleur"}
::

### 从波形读出半衰期

::numbered-equation{id="eq-half-life" number="1"}
$$
t_{1/2}=\frac{\ln 2}{n^2}.
$$
::

读 :equation-ref{to="#eq-half-life"} 时，注意 :definition-tooltip[半衰期]{to="#eq-half-life" description="振幅从当前值降到一半所需的时间。"} 随模态序号而变。下面两步给出公式的来源。

::formula-steps{title="从振幅到时间"}
#step-1
$e^{-n^2t}=1/2$

#reason-1
初始振幅为 1，半衰期对应剩余振幅为一半。

#step-2
$-n^2t=-\ln 2$

#reason-2
两侧取自然对数，再除以 $-n^2$ 即得式（1）。
::

::stat-group
:::stat-card{label="一阶半衰期" value="0.693" unit="时间单位" source="式（1），取三位小数"}
:::
:::stat-card{label="二阶半衰期" value="0.173" unit="时间单位" baseline="一阶半衰期的四分之一"}
:::
::

::video-figure{src="/media/component-gallery/cooling.webm" captions="/media/component-gallery/cooling.vtt" title="一阶模态的冷却过程"}
曲线两端始终贴着基线。留意最高点的位置和高度，只有高度随时间改变。
::

::flashcards{title="合上公式回忆"}
#front-1
模态序号翻倍后，衰减率变为多少倍？

#back-1
四倍，因为衰减率为 $n^2$。

#front-2
经历两个半衰期后，振幅还剩多少？

#back-2
初始振幅的 $1/4$。
::

::quiz-group{title="两题检验你的判断"}
:::note-quiz{title="哪一个模态先衰减到一半？" answer="二阶" :options='["一阶","二阶"]'}
:::
:::note-quiz{title="两个半衰期后还剩百分之几？只填数字。" answer="25"}
:::
::

### 从单次读数到分布

::data-chart
---
title: 同一时刻的室内与窗边温度（示意）
mode: scatter
columns: [室内温度（℃）, 窗边温度（℃）]
rows: [[18, 17], [19, 20], [20, 21], [21, 24]]
---
::

每个点是一对同时取得的读数。室内为 21 ℃ 的那次，窗边测得 24 ℃。

::data-chart
---
title: 两个位置的午后温度（示意）
mode: bar
columns: [时刻, 窗边, 室内]
yLabel: 温度（℃）
rows: [[14, 24, 21], [16, 21, 20]]
---
::

::data-chart
---
title: 八次温度读数如何分布
mode: histogram
xLabel: 温度（℃）
samples: [18, 19, 19, 20, 20, 20, 21, 22]
bins: 4
---
::

### 在阅览室里做一次记录

::map-figure
---
title: 从入口到窗边
src: /media/component-gallery/reading-room.svg
alt: 阅览室平面示意图，左侧是入口，右侧靠窗排列着书桌
points:
  - { x: 7, y: 68, label: 入口 }
  - { x: 79, y: 47, label: 窗边测点 }
---
#point-2
温度计放在桌面上。若阳光直射探头，读数可能偏高。
::

::character-sheet
---
name: 小岑
fields:
  - { label: 身份, value: 虚构的观测记录员 }
  - { label: 任务, value: 每隔两小时记录窗边和室内的温度 }
---
她把漏记的中午读数留空，因此折线图中出现了一处断点。
::

::audio-player{src="/audio/lofi-vol01/01_rain_on_the_margin.v2.mp3" title="雨窗演算"}
Inkroam 第一辑的器乐曲。可以拖动进度条，选一段反复听。
::

### 延伸阅读

傅里叶的原著 :cite-ref{target="fourier1822"} 与 Carslaw、Jaeger 的专著 :cite-ref{target="carslaw1959"} 都讨论了热传导。

::note-bibliography{src="/media/component-gallery/heat.bib"}
::

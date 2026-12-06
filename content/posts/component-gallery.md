---
title: 正文组件试验页
description: 在同一页操作水立方、观察算法、展开推导，查看 Inkroam 正文组件的实际效果和写法。
date: 2026-12-06
tags: [可视化]
archiveFolder: component-gallery
readingTime: 4 分钟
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

**二叉树遍历**。切换先序和层序，走两步，观察待处理结点分别放在栈和队列的哪一端。

::tree-walk
::

**线性代数**。在矩阵演示中观察行列式的变化。

::algebra-explorer{mode="matrix"}
::

**多目标优化**。比较两个候选解，观察支配关系。

::nsga-explorer{mode="dominance"}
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

点击下图打开灯箱，再双击局部放大。

![窗边光照在三个时刻的变化](/images/posts/sunlight-curtains-and-interior-atmosphere/sunlight-one-room.svg)

::pdf-viewer{src="/pdfs/notes/functional-analysis/test-norm-and-distance/linear-functional-analysis-test.pdf" title="范数与距离 · PDF 示例"}
::

# Inkroam 前端设计阅读笔记

2026-12-05。Samantha Russo 在一条西语帖子中列出十个 GitHub 项目，涵盖界面设计、动效、图解与演示。以下保留帖子顺序，方便从阅读笔记找到原项目。[原帖](https://x.com/sammyrusso03/status/2128872605180404081)

## 精读笔记：我会怎样做取舍

以下观察取自本项目以前的界面截图与当前样式源码。外部作者的规则用作参照，具体选择由我给出。

### 首页：大标题该在哪儿停一口气

首页那句“写下那些／不该被遗忘的想法。”值得保留。“那些”让第一行暂时悬着，第二行才说出值得写下的东西。左侧大字有重量，右侧简介较短、位置较低，读者读完主句，目光才有地方落下。假如把右栏也放大、上下居中，再给它加一圈明亮玻璃，两列便都像入口，主句的停顿就被打断。我会让左侧主句占据这块画面里最强的明暗对比，让右栏通过对齐和留白获得位置。

这也是我读 Hallmark 时与它保持距离的一点。它会留意“大标题里刚好有一个词用了强调色”这类常见生成习惯。Inkroam 的着色有理由留下：颜色落在整句的语义重心上。判断它是否多余，可以暂时把标题看成灰阶，读一遍；如果断行本身就成立，颜色只需再推一小步。反过来，窄屏若把“想法”挤成孤零零的末行，我会先调整标题可用宽度和字号。中文的行尾标点、汉字字面与夹排的英文都影响这一眼的重量，英文排版指南给出的行长和负字距不能直接移植。[Hallmark](https://github.com/Nutlope/hallmark) · [Jakub 的排版规则](https://github.com/jakubkrehel/skills/blob/HEAD/skills/better-typography/SKILL.md) · [W3C 中文排版需求](https://www.w3.org/TR/clreq/)

### 确认窗：留白会告诉人哪两句话属于一起

“启用默认设置？”下面有两种信息：按下去会改什么，以及以后能否手动改。现有样式让标题到首段留 12px，两段之间留 10px，文字结束到按钮留 24px。在此前的浅色截图里，眼睛可以连贯地读完两段，再停一下做决定。设想把三个间隔都改成 16px：版面会更整齐，两个动作却会像说明文字的下一行，阅读与决定之间的停顿也随之减弱。保留这段较大的空白，比额外画一根分隔线更适合这张小弹窗。

两枚按钮也说明了“均衡”的含义。“取消”只有两个字，“启用默认设置”有六个字；如果再把后者做得更宽、更亮，文字长度、面积和色彩会三次强调同一个选择。我会给它们相等的宽度，用一处色彩差异表达优先级。到了“导出未加密副本”的场景，视觉强调可以给取消，尺寸仍然熟悉。同一套构图因此既能表达不同后果，也让读者知道去哪里做决定。[Jakub 的分组与对齐](https://github.com/jakubkrehel/skills/blob/HEAD/skills/better-layout/SKILL.md) · [Inkroam 确认窗样式](../app/assets/css/confirm-dialog.css)

### 漫光玻璃：哪怕截图很漂亮，材料也可能不可信

以前你说边缘“跟塑料似的”。我当时容易把它理解成亮度太高，于是想到调低白色。现在我会先看**亮处和什么一起变化**。如果一片织物般柔软的暗色背景滑过去，左上角仍粘着同一块形状清楚的白斑，眼睛看到的就是一枚自带白漆的凸起按钮；把白斑调淡，还会保留这个暗示。Apple 的演示有一个值得观察的细节：文字从控件下方经过时，阴影会随之增强，帮助两个平面暂时分开。材质既透露后面的东西，也有能力在需要时遮住一点。[Apple《Meet Liquid Glass》](https://developer.apple.com/videos/play/wwdc2025/219/)

据此，我会分别为导航和正文选观感。导航面积小、字少，边缘短暂拾起壁纸颜色，能让读者感觉它悬在页面上。正文有几十行细字，如果每滚一行，字旁边都出现明暗起伏，读者就要反复重新辨认笔画。这里我更看重纸面内部明度稳定，让层次主要出现在边界。浅色模式看玻璃边缘能否从亮天空里分出来，深色模式看高光有没有抢过正文。所谓“通透度合适”，要在这两张不同底图上分别成立；只读一个透明度数值无法决定。[Jakub 的前景与实际背景配色](https://github.com/jakubkrehel/skills/blob/HEAD/skills/better-colors/SKILL.md)

### 播放键：外框居中以后，还要看里面那团墨

向右的实心三角形，面积重心在包围盒中心左侧。把它的 SVG 外框精确居中，播放图标仍可能显得偏左；换成左右对称的暂停双杠时，图形就像往右走了一小步。画线框三角时重量还会随描边、圆角改变，所以我会固定按钮外圆和图标盒，只校正三角形路径，然后把播放和暂停叠在同一个圆里看。两个图形切换时，如果目光仍停在原地，这个修正才算恰当。放大整个播放图标会顺带改变它和“上一首”“下一首”的主次，是另一项设计决定。[Jakub 的光学对齐规则](https://github.com/jakubkrehel/skills/blob/HEAD/skills/better-ui/SKILL.md)

### 我的取向

Inkroam 可以有鲜明的壁纸、有颜色的光，也可以让一篇文章的正文安静得像排印在纸上。我会把更强的表现力给**进入文章、作出选择、从一个状态走向另一个状态**的时刻。读者一旦开始读长文，连续几分钟都值得保持稳定。以后遇到“有点假”“有点挤”这样的反馈，我应该自己提出可分辨的原因，例如高光粘在屏幕上、两组文字之间缺一次停顿，再用同一内容比较两种处理。你描述看到的感觉，已经足够让我开始做设计判断。

## 阅读清单

1. [Nutlope/hallmark](https://github.com/Nutlope/hallmark)
2. [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)
3. [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)
4. [oso95/scroll-world](https://github.com/oso95/scroll-world)
5. [jakubkrehel/skills](https://github.com/jakubkrehel/skills)
6. [zarazhangrui/frontend-slides](https://github.com/zarazhangrui/frontend-slides)
7. [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)
8. [tt-a1i/archify](https://github.com/tt-a1i/archify)
9. [JCodesMore/ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template)
10. [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills)

## 第一轮阅读

下表依据各仓库 README。末节的两个 Inkroam 例子是读完规则后的应用设想。

| 项目 | 从原仓库读到的具体做法 |
| --- | --- |
| Hallmark | 先确定访客来这里要做什么，再挑视觉方向。它把对比度、键盘焦点、窄屏破版等问题与风格偏好分级处理。审查 Inkroam 时，这种区分可以避免把个人口味当成缺陷。 |
| UI/UX Pro Max | 除了配色和字体，还讨论长标签换行、放大后文字重排，以及快速操作中断动画后的焦点与最终状态。后一项尤其适合阅读设置的多级菜单。 |
| Taste Skill | 面向已有项目时，先观察页面与视觉参考，再作构图和风格判断。对于已经有纸媒与现代两套外观的博客，参考图应具体到正在修改的那一套。 |
| Scroll World | 滚动位置驱动镜头连续穿过多个场景。适合依赖空间顺序的专题，例如从建筑外部进入室内观察采光。普通长文仍需要读者自由定位段落。 |
| Jakub’s Skills | 总览审阅可以按影响排序，也可单读字体、布局或动效。动效篇把图标切换、拖拽、展开高度视为不同问题，各自有观察方法。 |
| Frontend Slides | 把同一内容做成可见的风格预览，供作者直接挑选，也支持把已有演示转为 HTML。课程讲义要转成课堂演示时，可以先拿最难讲的一页比较。 |
| Diagram Design | 用内嵌 SVG 的独立 HTML 承载图。先确定要说明的关系，再选树、流程或状态等图形，并匹配项目的字体与色彩。 |
| Archify | 把一个问题、计划或代码库组织成可探索的交互 HTML。适合回答具体维护问题，例如一次外观切换经过哪些状态和渲染模块。 |
| AI Website Cloner | 接收参考网址，目标产物是独立的 Next.js 应用。它更适合单独研究参考页面；Inkroam 的既有实现使用 Nuxt。 |
| Google Stitch Skills | 这些工作流与 Stitch MCP 服务配合，涉及连接和认证。若已有 Stitch 设计稿，可从设计稿转到实现；单读其公开文档即可了解这条链路。 |

## 两处值得细读的设计判断

### 面板高度应当测哪里

音乐面板从短曲名切到两行曲名时，外框正在过渡的高度和新内容真正需要的高度是两个不同的数。如果反复测量正在变化的外框，就可能拿到动画中途的位置。Jakub 的规则把这两项职责分给两层元素：内层内容给出自然高度，外层负责过渡。放回 Inkroam，观察点就是播放键与歌曲信息之间的空白：在缩回末帧与恢复正常布局的第一帧，它应当连续。这是以后遇到同类问题时的诊断方法。[better-motion 原文](https://github.com/jakubkrehel/skills/blob/HEAD/skills/better-motion/SKILL.md)

### 怎样画清楚二级指针

Diagram Design 将“关系表达什么”与“图形如何排列”分开处理。对二级指针讲义，可以让读者先回答一个问题：执行 `*link = victim->next` 时，究竟写进了哪个变量？[Diagram Design 原文](https://github.com/cathrynlavery/diagram-design/blob/HEAD/skills/diagram-design/SKILL.md)

我的画法是把删除前后并排。两幅图都固定 A、B、C 三个结点的位置。左图中 `link` 指向 A 的 `next` 字段，这个字段指向 B，B 的 `next` 指向 C。右图保持 `link` 的箭头原位，只把 A 的 `next` 改指 C。此时 B 已从链表摘下，仍由 `victim` 指向；释放内存是下一步。学生若能指出哪根箭头始终没动，就理解了“指向指针的指针”在这一行具体做了什么。

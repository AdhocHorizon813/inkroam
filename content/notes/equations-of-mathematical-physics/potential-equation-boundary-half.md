---
title: 位势方程：积分平均值与公式（2.7）的完整推导
description: 从缩小区间的积分平均值出发，推导挖孔边界的法向导数，说明 Green 表示在区域外、光滑边界和内部为何分别得到零、半个和一个函数值。
date: 2026-12-05
tags: [数学物理方程, 位势方程, 基本解, Green公式, 调和函数]
readingTime: 35 分钟
aiGenerated: false
aiAssisted: true
draft: false
readingLinks:
  - path: /notes/equations-of-mathematical-physics/laplace-fundamental-solution-and-mean-value
    kind: review
    reason: 复习基本解的归一化与内点 Green 表示，再比较本篇光滑边界上出现的半系数。
---

> 对应课本第107–109页，尤其是第109页公式（2.7）及其课后证明题；对应《数学物理方程-位势方程》讲义 §5.1 第19–26页（Theorem 3–4、Definition 5、Theorem 6 与第25页 Note）。本文采用讲义的归一化基本解和向量记号。积分平均值的讨论是后续证明所需的基础，不预先使用调和函数平均值定理。

当固定点从区域内部移到光滑边界上，公式（2.7）中的系数为什么从 $4\pi$ 变为 $2\pi$？先看挖孔后留下的那片小球面。贡献可以拆成两个因子：**球面上函数的平均高度**趋于 $u(x_0)$，**留下的球面面积占比**在内点等于 $1$，在光滑边界点趋于 $1/2$。第 1 节证明前一个极限，第 7 节证明后一个极限。

## 1. 一般函数的积分平均值

### 1.1 定义与几何意义

设 $f$ 在区间 $[a,b]$ 上可积，且 $a<b$。定义其积分平均值为

$$
\overline f_{[a,b]}=\frac{1}{b-a}\int_a^b f(x)\,dx.
$$

定积分表示曲线与坐标轴之间的有向面积；除以区间长度，得到与原积分有相同有向面积的矩形的高度。它是普通算术平均值的连续版本。

从 Riemann 和出发，将区间等分成 $N$ 份，每份长度为 $\Delta x=(b-a)/N$，取各小区间上的样本点 $\xi_i$，则

$$
\begin{aligned}
\frac{1}{b-a}\int_a^b f(x)\,dx
&=\frac{1}{b-a}\lim_{N\to\infty}\sum_{i=1}^N f(\xi_i)\Delta x\\
&=\lim_{N\to\infty}\frac{1}{N}\sum_{i=1}^N f(\xi_i).
\end{aligned}
$$

因此积分平均值，就是将区间中的函数值按长度加权平均。上述 Riemann 和解释适用于 Riemann 可积函数。

### 1.2 为什么缩小区间时，积分平均值趋于一个点的函数值？

设 $f$ 在 $a$ 处右连续，在 $a$ 的某个右邻域中可积。则

$$
\boxed{\lim_{h\to0^+}\frac1h\int_a^{a+h}f(x)\,dx=f(a).}
$$

直观上，当 $h$ 很小时，$[a,a+h]$ 上所有函数值都接近 $f(a)$，对它们取平均自然也接近 $f(a)$。类似地，若所有参与平均的数都与 $5$ 相差不到 $0.01$，它们的算术平均值也与 $5$ 相差不到 $0.01$。

**证明一：连续性与夹逼估计。**

因为

$$
f(a)=\frac1h\int_a^{a+h}f(a)\,dx,
$$

所以

$$
\begin{aligned}
\left|\frac1h\int_a^{a+h}f(x)\,dx-f(a)\right|
&=\left|\frac1h\int_a^{a+h}[f(x)-f(a)]\,dx\right|\\
&\leq\frac1h\int_a^{a+h}|f(x)-f(a)|\,dx\\
&\leq\frac1h\sup_{x\in[a,a+h]}|f(x)-f(a)|\int_a^{a+h}1\,dx\\
&=\sup_{x\in[a,a+h]}|f(x)-f(a)|.
\end{aligned}
$$

由 $f$ 在 $a$ 处右连续，对任意 $\eta>0$，存在 $\delta>0$，使得当 $0\leq x-a<\delta$ 时，

$$
|f(x)-f(a)|<\eta.
$$

因此当 $0<h<\delta$ 时，积分平均值与 $f(a)$ 的差的绝对值不超过 $\eta$。由极限定义可知结论成立。

![缩小区间内函数值的上下界及平均线](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/squeeze.svg)

*取 $f(x)=1+x+x^2/2$。在对称区间 $[-\varepsilon,\varepsilon]$ 上，橙色虚线的高度为 $1+\varepsilon^2/6$。缩短区间时，阴影带上下界都趋于黑点的高度，夹在其中的平均值也只能趋于 $1$。*

**证明二：积分中值定理。**

进一步假设 $f$ 在整个 $[a,a+h]$ 上连续，则存在 $\xi_h\in[a,a+h]$，使得

$$
\int_a^{a+h}f(x)\,dx=f(\xi_h)h.
$$

因此

$$
\frac1h\int_a^{a+h}f(x)\,dx=f(\xi_h).
$$

因为 $a\leq\xi_h\leq a+h$，当 $h\to0^+$ 时，$\xi_h\to a$。由连续性，$f(\xi_h)\to f(a)$。

**证明三：微积分基本定理。**

令

$$
F(x)=\int_a^x f(t)\,dt.
$$

由微积分基本定理及 $f$ 在 $a$ 处的右连续性，$F'_+(a)=f(a)$。于是

$$
\begin{aligned}
\lim_{h\to0^+}\frac1h\int_a^{a+h}f(x)\,dx
&=\lim_{h\to0^+}\frac{F(a+h)-F(a)}h\\
&=F'_+(a)\\
&=f(a).
\end{aligned}
$$

注意，积分本身与积分平均值不是同一个量：

$$
\int_a^{a+h}f(x)\,dx\longrightarrow0,
\qquad
\frac1h\int_a^{a+h}f(x)\,dx\longrightarrow f(a).
$$

积分趋于零是因为积分区域的长度趋于零；除以长度后，得到的是局部的平均函数值。

例如，取 $f(x)=x^2$，则

$$
\begin{aligned}
\frac1h\int_a^{a+h}x^2\,dx
&=\frac{(a+h)^3-a^3}{3h}\\
&=a^2+ah+\frac{h^2}{3}\\
&\longrightarrow a^2=f(a).
\end{aligned}
$$

![蓝色区域是平方函数曲线下的面积，虚线矩形与它等面积](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/mean.svg)

*取 $a=1$。区间长度从 $1$ 缩到 $0.4$，等面积矩形的高度从约 $2.33$ 降到约 $1.45$。继续缩短区间，高度趋于 $f(1)=1$。*

连续性是一个充分条件，不能对任意可积函数无条件断言每个点都成立。例如 $f(0)=1$、$f(x)=0$（$x\ne0$），则其在 $[0,h]$ 上的积分平均值恒为零，而 $f(0)=1$。

### 1.3 推广到一般积分区域

设 $u$ 在 $x_0$ 处连续，$E_\varepsilon$ 是一族可测区域（也可以是曲面），在相应的体积测度或曲面测度 $\mu$ 下满足

$$
0<\mu(E_\varepsilon)<\infty,
\qquad
\sup_{x\in E_\varepsilon}|x-x_0|\longrightarrow0.
$$

假设 $u$ 在每个 $E_\varepsilon$ 上可积。定义

$$
A_\varepsilon=\frac{1}{\mu(E_\varepsilon)}
\int_{E_\varepsilon}u(x)\,d\mu(x).
$$

则

$$
\begin{aligned}
|A_\varepsilon-u(x_0)|
&=\left|\frac{1}{\mu(E_\varepsilon)}
\int_{E_\varepsilon}[u(x)-u(x_0)]\,d\mu(x)\right|\\
&\leq\frac{1}{\mu(E_\varepsilon)}
\int_{E_\varepsilon}|u(x)-u(x_0)|\,d\mu(x)\\
&\leq\sup_{x\in E_\varepsilon}|u(x)-u(x_0)|\\
&\longrightarrow0.
\end{aligned}
$$

所以

$$
\boxed{A_\varepsilon\longrightarrow u(x_0).}
$$

这一推导不要求积分区域是球、完整球面或者具有固定的形状；只要求所有参与平均的点都趋近于 $x_0$，且平均值有定义。它也不需要 $u$ 是调和函数。

### 1.4 应用于讲义中的球面平均值

记 $S_\varepsilon$ 为小球面（或者位于原区域内部的那部分球面），$|S_\varepsilon|=\int_{S_\varepsilon}1\,dS$ 为其曲面面积。定义

$$
u_\varepsilon^*=\frac{1}{|S_\varepsilon|}\int_{S_\varepsilon}u(x)\,dS(x).
$$

因为 $|x-x_0|=\varepsilon$ 对每个 $x\in S_\varepsilon$ 都成立，由上一节的估计，

$$
\begin{aligned}
|u_\varepsilon^*-u(x_0)|
&\leq\sup_{x\in S_\varepsilon}|u(x)-u(x_0)|\\
&\longrightarrow0.
\end{aligned}
$$

因此

$$
\boxed{\lim_{\varepsilon\to0^+}u_\varepsilon^*=u(x_0).}
$$

应当与讲义 Theorem 11 区分：

- 连续函数：球面半径趋于零时，积分平均值趋于球心函数值。
- 调和函数：对于闭球完全包含于区域内的任意半径，完整球面上的平均值已经精确等于球心函数值。

公式（2.7）的推导仅使用第一条，不预先依赖待研究的调和函数平均值定理。

---

## 2. 课本与讲义的符号对应

| 课本记号 | 讲义记号 | 含义 |
| --- | --- | --- |
| $M$ | $x=(x_1,x_2,x_3)$ | 积分变量 |
| $M_0$ | $x_0=(x_{01},x_{02},x_{03})$ | 固定点 |
| $r_{M_0M}$ | $r=\lvert x-x_0\rvert$ | 两点距离 |
| $\Gamma$ | $\partial\Omega$ | 区域边界 |
| $K_\varepsilon$ | $B_{x_0}^{\varepsilon}$ | 以 $x_0$ 为球心的开球 |
| $\Gamma_\varepsilon$（完整小球面时） | $S_\varepsilon=\partial B_{x_0}^{\varepsilon}$ | 小球面 |
| $1/r$ | $4\pi\Gamma(x-x_0)$ | 课本未归一化的基本解 |
| $\partial/\partial n$ | $\partial/\partial\vec n$ | 单位外法向导数 |
| $d\Omega$ | $dx$ | 体积微元 |

课本中的 $\Gamma$ 是边界，讲义中的 $\Gamma(x-x_0)$ 则是基本解，两者不要混淆。

以下讨论三维情形。设 $\Omega\subset\mathbb R^3$ 为有界区域，边界光滑，且 $u\in C^2(\Omega)\cap C^1(\overline\Omega)$ 是调和函数，即

$$
\Delta u=0\quad\text{in }\Omega.
$$

按讲义 Definition 5，取归一化基本解

$$
\Gamma(x-x_0)=\frac{1}{4\pi|x-x_0|}=\frac1{4\pi r},
\qquad r=|x-x_0|.
$$

它满足

$$
\Delta\Gamma(x-x_0)=0\qquad(x\ne x_0).
$$

下面的 $\Gamma$ 均简写为 $\Gamma(x-x_0)$。需要证明的课本公式（2.7）翻译为讲义形式后是

$$
\boxed{
-\int_{\partial\Omega}\left(
 u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS=
\begin{cases}
0,&x_0\notin\overline\Omega,\\[4pt]
\dfrac12u(x_0),&x_0\in\partial\Omega,\\[4pt]
u(x_0),&x_0\in\Omega.
\end{cases}
}
$$

其中边界奇点处的积分理解为挖去小球后的反常积分。边界光滑性是边界情形系数为 $1/2$ 的重要条件。

![域外、边界和域内三种点位与小球截面](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/positions.svg)

*黑点是固定点，浅蓝色是原区域。橙色只标出参与积分的小球面在截面上的弧段。从左向右，面积占比在半径趋零时分别趋于 $0,1/2,1$。*

## 3. Green 第二公式

讲义第20页 Theorem 4 (iv)：

$$
\boxed{
\int_U(u\Delta v-v\Delta u)\,dx
=\int_{\partial U}
\left(u\frac{\partial v}{\partial\vec n}
-v\frac{\partial u}{\partial\vec n}\right)dS.
}
$$

其中 $\vec n$ 是**当前积分区域 $U$ 的单位外法向量**。

取 $v(x)=\Gamma(x-x_0)$。如果 $x_0$ 位于区域内或边界上，不能直接在原区域上使用公式，而应先挖去奇点邻域。

## 4. 预备推导：小球面上的法向导数

本节对应讲义第25页 Note。

### 4.1 从方向导数到链式法则

在 $x\ne x_0$ 处，基本解只依赖径向变量 $r$。记

$$
\Gamma_r=\frac{\partial\Gamma}{\partial r},
\qquad
r_{x_i}=\frac{\partial r}{\partial x_i}.
$$

这里 $D$ 表示对空间变量 $x$ 求梯度。由方向导数定义和链式法则，

$$
\begin{aligned}
\frac{\partial\Gamma}{\partial\vec n}
&=D\Gamma\cdot\vec n\\
&=(\Gamma_{x_1},\Gamma_{x_2},\Gamma_{x_3})\cdot\vec n\\
&=(\Gamma_r r_{x_1},\Gamma_r r_{x_2},\Gamma_r r_{x_3})\cdot\vec n\\
&=\Gamma_r(r_{x_1},r_{x_2},r_{x_3})\cdot\vec n.
\end{aligned}
$$

### 4.2 为什么 $(r_{x_1},r_{x_2},r_{x_3})=(x-x_0)/r$？

根据距离的定义，

$$
r=\sqrt{(x_1-x_{01})^2+(x_2-x_{02})^2+(x_3-x_{03})^2}.
$$

分别求偏导：

$$
\begin{aligned}
r_{x_1}
&=\frac{2(x_1-x_{01})}{2\sqrt{\sum_{i=1}^3(x_i-x_{0i})^2}}
=\frac{x_1-x_{01}}r,\\
r_{x_2}&=\frac{x_2-x_{02}}r,\\
r_{x_3}&=\frac{x_3-x_{03}}r.
\end{aligned}
$$

因此

$$
\begin{aligned}
(r_{x_1},r_{x_2},r_{x_3})
&=\left(\frac{x_1-x_{01}}r,\frac{x_2-x_{02}}r,\frac{x_3-x_{03}}r\right)\\
&=\frac{x-x_0}{r}.
\end{aligned}
$$

即

$$
Dr=\frac{x-x_0}{r}.
$$

代回：

$$
\frac{\partial\Gamma}{\partial\vec n}
=\Gamma_r\frac{x-x_0}{r}\cdot\vec n.
$$

### 4.3 为什么小球面上的点积等于 $-1$？

记 $\Omega_\varepsilon=\Omega\setminus\overline{B_{x_0}^{\varepsilon}}$。

在新增的小球面边界上，$(x-x_0)/r$ 是由球心指向球面的单位径向向量，也就是小球本身的外法向量。

然而 Green 公式所用的外法向量是 **$\Omega_\varepsilon$ 的外法向量**，在内边界上它指向被挖掉的小球内部，即指向球心。因此

$$
\vec n=-\frac{x-x_0}{r}.
$$

于是

$$
\begin{aligned}
\Gamma_r\frac{x-x_0}{r}\cdot\vec n
&=\Gamma_r\frac{x-x_0}{r}\cdot\left(-\frac{x-x_0}{r}\right)\\
&=-\Gamma_r\frac{(x-x_0)\cdot(x-x_0)}{r^2}\\
&=-\Gamma_r\frac{|x-x_0|^2}{r^2}\\
&=-\Gamma_r.
\end{aligned}
$$

所以在新增的小球面边界上，

$$
\boxed{\frac{\partial\Gamma}{\partial\vec n}=-\Gamma_r=-\frac{\partial\Gamma}{\partial r}.}
$$

注意这里的等式依赖于小球面上的法向方向；不是任意边界上的恒等式。

![挖孔区域截面中，内边界的外法向指向球心，与径向相反](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/normal.svg)

*浅蓝是保留的积分域，白圆是挖掉的孔。站在孔的右端，沿橙色箭头向左一步就出了积分域，因此此处外法向与蓝色径向单位向量的点积为 $-1$。*

![基本解与径向导数随半径变化](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/kernel.svg)

*沿半径增大的方向行走，蓝线下降，橙色径向导数为负。内边界的外法向朝半径减小的方向，因此沿它的导数为正。*

### 4.4 计算具体数值

因为

$$
\Gamma=\frac1{4\pi r},
\qquad
\Gamma_r=-\frac1{4\pi r^2},
$$

而小球面上 $r=\varepsilon$，所以

$$
\boxed{
\Gamma=\frac1{4\pi\varepsilon},
\qquad
\frac{\partial\Gamma}{\partial\vec n}
=\frac1{4\pi\varepsilon^2}.
}
$$

---

## 5. 公式（2.7）的证明：固定点在区域外部

设 $x_0\notin\overline\Omega$。

![域外点：小球与积分区域分离](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/domain-exterior.svg)

取 $0<\varepsilon<\operatorname{dist}(x_0,\overline\Omega)$。图中是过球心的平面截面。整个蓝色区域仍是 $\Omega_\varepsilon=\Omega$，虚线小球面没有落入域内的部分，因此 $S_\varepsilon=\varnothing$，Green 公式只有原边界积分。

因为基本解在整个闭区域上不存在奇点，且

$$
\Delta u=\Delta\Gamma=0\quad\text{in }\Omega,
$$

直接由 Green 第二公式，

$$
\begin{aligned}
\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS
&=\int_\Omega(u\Delta\Gamma-\Gamma\Delta u)\,dx\\
&=0.
\end{aligned}
$$

故

$$
\boxed{
-\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS=0.
}
$$

## 6. 公式（2.7）的证明：固定点在区域内部

### 6.1 挖去奇点

设 $x_0\in\Omega$，取充分小的 $\varepsilon>0$，使得 $\overline{B_{x_0}^{\varepsilon}}\subset\Omega$，记

$$
\Omega_\varepsilon=\Omega\setminus\overline{B_{x_0}^{\varepsilon}},
\qquad
S_\varepsilon=\partial B_{x_0}^{\varepsilon}.
$$

原区域边界未受影响，故

$$
\partial\Omega_\varepsilon=\partial\Omega\cup S_\varepsilon.
$$

![域内点：挖去整个小球](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/domain-interior.svg)

取 $0<\varepsilon<\operatorname{dist}(x_0,\partial\Omega)$。蓝色是挖孔后留下的积分区域，斜线是从 $\Omega$ 挖去的部分。截面中的橙色整圆对应三维中的完整小球面 $S_\varepsilon$。从蓝色区域跨过橙线就进入孔内，因此孔壁外法向指向 $x_0$。

在 $\Omega_\varepsilon$ 内，$\Delta u=\Delta\Gamma=0$。由 Green 第二公式，

$$
\begin{aligned}
0={}&\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS\\
&+\underbrace{\int_{S_\varepsilon}u\frac{\partial\Gamma}{\partial\vec n}\,dS}_{I_1(\varepsilon)}\\
&-\underbrace{\int_{S_\varepsilon}\Gamma\frac{\partial u}{\partial\vec n}\,dS}_{I_2(\varepsilon)}.
\end{aligned}
$$

### 6.2 计算 $I_1(\varepsilon)$

由第4节，

$$
I_1(\varepsilon)=\frac{1}{4\pi\varepsilon^2}\int_{S_\varepsilon}u\,dS.
$$

完整球面的面积为 $|S_\varepsilon|=4\pi\varepsilon^2$，故

$$
I_1(\varepsilon)=\frac1{|S_\varepsilon|}\int_{S_\varepsilon}u\,dS=u_\varepsilon^*.
$$

由第1节的连续函数积分平均值极限，

$$
\boxed{\lim_{\varepsilon\to0^+}I_1(\varepsilon)=u(x_0).}
$$

### 6.3 计算 $I_2(\varepsilon)$

记法向导数在球面上的平均值为

$$
\left(\frac{\partial u}{\partial\vec n}\right)^*_\varepsilon
=\frac1{|S_\varepsilon|}\int_{S_\varepsilon}\frac{\partial u}{\partial\vec n}\,dS.
$$

则

$$
\begin{aligned}
I_2(\varepsilon)
&=\frac1{4\pi\varepsilon}\int_{S_\varepsilon}\frac{\partial u}{\partial\vec n}\,dS\\
&=\frac{|S_\varepsilon|}{4\pi\varepsilon}
\left(\frac{\partial u}{\partial\vec n}\right)^*_\varepsilon\\
&=\varepsilon\left(\frac{\partial u}{\partial\vec n}\right)^*_\varepsilon.
\end{aligned}
$$

由于 $Du$ 在闭区域上连续，存在有限常数

$$
C=\sup_{\overline\Omega}|Du|.
$$

又因为 $|\vec n|=1$，由 Cauchy–Schwarz 不等式，

$$
\left|\frac{\partial u}{\partial\vec n}\right|
=|Du\cdot\vec n|\leq |Du|\leq C.
$$

所以

$$
\left|\left(\frac{\partial u}{\partial\vec n}\right)^*_\varepsilon\right|\leq C,
\qquad |I_2(\varepsilon)|\leq C\varepsilon\longrightarrow0.
$$

故

$$
\boxed{\lim_{\varepsilon\to0^+}I_2(\varepsilon)=0.}
$$

这里不需要假定法向导数本身在球心有一个确定的值，因为法向量会随球面上的点改变；有界性已经足够。

### 6.4 取极限

代回 Green 第二公式，令 $\varepsilon\to0^+$，

$$
0=\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS+u(x_0).
$$

因此

$$
\boxed{u(x_0)=-\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS.}
$$

这就是讲义 Corollary 8，也是课本公式（2.6）的归一化形式。

---

## 7. 公式（2.7）的证明：固定点在区域边界上

这是课本课后证明题的主要难点。

### 7.1 挖去奇点后，边界如何变化？

设 $x_0\in\partial\Omega$。仍然定义

$$
\Omega_\varepsilon=\Omega\setminus\overline{B_{x_0}^{\varepsilon}},
$$

但是现在

$$
S_\varepsilon=\partial B_{x_0}^{\varepsilon}\cap\Omega
$$

只代表位于原区域内部的小球面部分，而不是完整球面。

此时 $\partial\Omega_\varepsilon$ 由两部分构成：

1. 原区域边界中位于开小球外的部分：$\partial\Omega\setminus B_{x_0}^{\varepsilon}$；
2. 新增的球面边界：$S_\varepsilon$。

两部分的公共接缝在光滑情形下曲面面积为零，不影响积分。第一部分的外法向与原区域外法向一致；第二部分的外法向指向小球内部。

![边界点：小球只挖去域内的一块](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/domain-boundary.svg)

沿蓝色区域的边缘走一圈，会先沿保留的原边界，再沿橙弧绕过缺口。橙弧对应 $S_\varepsilon=\Omega\cap\partial B_{x_0}^{\varepsilon}$；黑色空心点是两块边界的接缝在截面中的位置。灰虚线补全小球面，蓝虚线补全原边界。对图中弯曲的边界，有限半径下的球面片尚未占满半球，面积占比在 $\varepsilon\to0$ 时才趋于 $1/2$。

对 $\Omega_\varepsilon$ 使用 Green 第二公式，得到

$$
\begin{aligned}
0={}&\int_{\partial\Omega\setminus B_{x_0}^{\varepsilon}}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS\\
&+\underbrace{\int_{S_\varepsilon}u\frac{\partial\Gamma}{\partial\vec n}\,dS}_{I_1(\varepsilon)}\\
&-\underbrace{\int_{S_\varepsilon}\Gamma\frac{\partial u}{\partial\vec n}\,dS}_{I_2(\varepsilon)}.
\end{aligned}
$$

与第6节的区别是第一项的积分区域缺少奇点邻域，且 $S_\varepsilon$ 不再是完整球面。

### 7.2 为什么球面面积比例趋于 $1/2$？

几何上，光滑边界在 $x_0$ 处存在切平面。将 $x_0$ 附近的区域放大，边界逐渐趋近于这个平面，区域趋近于平面一侧的半空间。

![缩放到单位球后三个半径下的边界截面，域内球面部分逐渐接近上半球](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/cap.svg)

*以光滑边界 $x_3=x_1^2+x_2^2$、区域在其上方为例。缩放后，橙色截线为 $y_3=\varepsilon y_1^2$（取 $y_2=0$），蓝弧标出球面落在域内的部分。图示是截面；下文积分计算的是三维球面面积。*

严格地说，将坐标平移、旋转，使 $x_0=0$，切平面为 $x_3=0$。在充分小的邻域内，可将边界写成

$$
x_3=\varphi(x_1,x_2),
\qquad \varphi(0)=0,
\qquad D\varphi(0)=0,
$$

不妨设区域位于 $x_3>\varphi(x_1,x_2)$ 的一侧。

将半径为 $\varepsilon$ 的球面参数化为

$$
x=\varepsilon y,\qquad |y|=1.
$$

曲面元按比例缩放：

$$
dS(x)=\varepsilon^2dS(y).
$$

![相同角度网格在不同半径球面上的面积缩放](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/surface-scale.svg)

*两个坐标盒的尺度相同。保持经纬角范围不变，半径减半，每条切向边长减半，每个小面片的面积变为四分之一。这就是换元时面积元带有平方因子的原因。*

点 $x$ 位于区域内部，当且仅当

$$
y_3>\frac{\varphi(\varepsilon y_1,\varepsilon y_2)}{\varepsilon}.
$$

由于 $\varphi$ 在原点可微，且 $D\varphi(0)=0$，

$$
\varphi(z)=o(|z|)\quad(z\to0).
$$

因此

$$
\frac{\varphi(\varepsilon y_1,\varepsilon y_2)}{\varepsilon}
\longrightarrow0
$$

在单位球面上的 $y$ 关于该表达式是一致的：对于任意 $\eta>0$，当 $\varepsilon$ 足够小时，有 $|\varphi(\varepsilon y_1,\varepsilon y_2)|\leq\eta\varepsilon$。

于是，对于每个 $y_3\ne0$ 的单位球面点，区域内部的判定在极限中变成 $y_3>0$。赤道 $y_3=0$ 的球面面积测度为零，利用有界收敛定理，

$$
\begin{aligned}
\lim_{\varepsilon\to0^+}\frac{|S_\varepsilon|}{\varepsilon^2}
&=\lim_{\varepsilon\to0^+}\int_{|y|=1}
\mathbf1_{\{\varepsilon y\in\Omega\}}\,dS(y)\\
&=\int_{|y|=1}\mathbf1_{\{y_3>0\}}\,dS(y)\\
&=2\pi.
\end{aligned}
$$

因为单位球面的面积为 $4\pi$，其上半球曲面的面积为 $2\pi$。因此

$$
\boxed{\lim_{\varepsilon\to0^+}\frac{|S_\varepsilon|}{4\pi\varepsilon^2}=\frac12.}
$$

注意：对于一般的光滑曲面，在有限的 $\varepsilon$ 下，$S_\varepsilon$ 不一定恰好是半球面；是当 $\varepsilon\to0^+$ 时，面积比例趋于 $1/2$。

![抛物面边界例中面积占比趋近二分之一](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/fraction.svg)

*沿用上图的抛物面。记单位球上的高度为 $z$，球冠下缘满足 $z=\varepsilon(1-z^2)$，故 $z=2\varepsilon/(1+\sqrt{1+4\varepsilon^2})$。单位球冠面积为 $2\pi(1-z)$，图中蓝线正是占比 $(1-z)/2$。从右向左读，它从下方趋向虚线 $1/2$。*

### 7.3 计算 $I_1(\varepsilon)$

在新增的球面边界上，第4节的法向导数推导仍然成立：

$$
\frac{\partial\Gamma}{\partial\vec n}
=D\Gamma\cdot\vec n
=\Gamma_r\frac{x-x_0}{r}\cdot\vec n
=-\Gamma_r
=\frac1{4\pi\varepsilon^2}.
$$

所以

$$
\begin{aligned}
I_1(\varepsilon)
&=\frac1{4\pi\varepsilon^2}\int_{S_\varepsilon}u(x)\,dS(x)\\
&=\frac{|S_\varepsilon|}{4\pi\varepsilon^2}
\underbrace{\frac1{|S_\varepsilon|}\int_{S_\varepsilon}u(x)\,dS(x)}_{u_\varepsilon^*}\\
&=\frac{|S_\varepsilon|}{4\pi\varepsilon^2}u_\varepsilon^*.
\end{aligned}
$$

其中第一因子由上一小节趋于 $1/2$，第二因子由第1节的连续性估计趋于 $u(x_0)$。

因此

$$
\boxed{\lim_{\varepsilon\to0^+}I_1(\varepsilon)=\frac12u(x_0).}
$$

这就是边界情形中系数 $1/2$ 的来源。

### 7.4 计算 $I_2(\varepsilon)$

在新增的小球面边界上，$\Gamma=1/(4\pi\varepsilon)$，因此

$$
\begin{aligned}
|I_2(\varepsilon)|
&=\left|\frac1{4\pi\varepsilon}\int_{S_\varepsilon}\frac{\partial u}{\partial\vec n}\,dS\right|\\
&\leq\frac1{4\pi\varepsilon}\int_{S_\varepsilon}
\left|\frac{\partial u}{\partial\vec n}\right|dS\\
&\leq\frac{|S_\varepsilon|}{4\pi\varepsilon}
\sup_{\overline\Omega}|Du|\\
&\leq\varepsilon\sup_{\overline\Omega}|Du|.
\end{aligned}
$$

最后一个不等式来自 $|S_\varepsilon|\leq4\pi\varepsilon^2$。由 $Du$ 的有界性，

$$
\boxed{\lim_{\varepsilon\to0^+}I_2(\varepsilon)=0.}
$$

![完整球面和平面边界的面积比例，以及随半径线性下降的余项上界](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/limits.svg)

*从右向左读。蓝线表示几何比例，平面边界恰占一半。橙线是取 $C=1$ 时 $|I_2|$ 的上界，而非积分实测值。曲面边界的蓝线只有在极限处才一定达到 $1/2$。*

### 7.5 取极限并得到边界积分公式

将刚才的两个极限代入第7.1节的等式：

$$
\begin{aligned}
\lim_{\varepsilon\to0^+}\int_{\partial\Omega\setminus B_{x_0}^{\varepsilon}}
\left(u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}\right)dS
&=\lim_{\varepsilon\to0^+}\left[I_2(\varepsilon)-I_1(\varepsilon)\right]\\
&=-\frac12u(x_0).
\end{aligned}
$$

这也证明了该截断边界积分的极限存在。定义边界奇点处的反常积分为上述极限，便得

$$
\boxed{
-\int_{\partial\Omega}\left(
u\frac{\partial\Gamma}{\partial\vec n}
-\Gamma\frac{\partial u}{\partial\vec n}
\right)dS=\frac12u(x_0).
}
$$

故边界情形成立。

---

## 8. 合并三种情形并恢复课本公式（2.7）

讲义记号下：

$$
\boxed{
-\int_{\partial\Omega}\left[
u(x)\frac{\partial\Gamma(x-x_0)}{\partial\vec n}
-\Gamma(x-x_0)\frac{\partial u(x)}{\partial\vec n}
\right]dS(x)
=\begin{cases}
0,&x_0\notin\overline\Omega,\\[4pt]
\dfrac12u(x_0),&x_0\in\partial\Omega,\\[4pt]
u(x_0),&x_0\in\Omega.
\end{cases}
}
$$

由于课本使用的是 $1/r$，而讲义使用 $\Gamma(x-x_0)=1/(4\pi r)$，所以

$$
\frac1r=4\pi\Gamma(x-x_0),
\qquad
\frac{\partial}{\partial\vec n}\left(\frac1r\right)
=4\pi\frac{\partial\Gamma}{\partial\vec n}.
$$

两边同乘 $4\pi$，并恢复课本中用 $\Gamma$ 表示边界、$M_0$ 表示固定点的记号，得到

$$
\boxed{
-\iint_\Gamma\left[
u\frac{\partial}{\partial n}\left(\frac1r\right)
-\frac1r\frac{\partial u}{\partial n}
\right]dS
=\begin{cases}
0,&M_0\text{ 在 }\Omega\text{ 外},\\[4pt]
2\pi u(M_0),&M_0\in\Gamma,\\[4pt]
4\pi u(M_0),&M_0\in\Omega.
\end{cases}
}
$$

此即课本公式（2.7）。证毕。

## 9. 核心关系总结

| 固定点的位置 | 小球面在原区域中的面积占比（极限） | 讲义归一化积分结果 | 课本积分结果 |
| --- | ---: | --- | --- |
| 区域外部 | $0$ | $0$ | $0$ |
| 光滑边界上 | $1/2$ | $u(x_0)/2$ | $2\pi u(M_0)$ |
| 区域内部 | $1$ | $u(x_0)$ | $4\pi u(M_0)$ |

整个证明最重要的四个环节：

1. 挖去奇点后，对剩余区域使用 Green 第二公式，并正确确定积分边界。
2. 按照讲义第25页，利用方向导数与链式法则证明 $\partial\Gamma/\partial\vec n=-\Gamma_r$，明确该式成立在小球面的新增边界上。
3. 利用函数连续性，将球面平均值的极限化为 $u(x_0)$；再由球面面积比例确定系数。
4. 利用 $Du$ 的有界性证明另一项积分趋于零。

其中光滑边界上的 $1/2$ 源于局部半空间几何，并非任意边界点都固定具有该系数。有棱角的区域在适当的几何条件下，相应系数由该点处区域所占的立体角与 $4\pi$ 的比值决定。

![不同半顶角的圆锥在顶点处占据的立体角比例](/images/notes/equations-of-mathematical-physics/potential-equation-boundary-half/cone-angle.svg)

*在圆锥顶点，域内球面所对的立体角为 $2\pi\int_0^\alpha\sin t\,dt=2\pi(1-\cos\alpha)$。除以 $4\pi$ 后，半顶角为 $60^\circ,90^\circ,120^\circ$ 时系数分别为 $1/4,1/2,3/4$。中间一点对应半空间。*

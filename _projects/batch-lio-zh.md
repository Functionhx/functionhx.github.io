---
layout: page
title: Batch-LIO
description: 把相邻激光点合并更新，减少激光雷达与惯性里程计的计算开销。
permalink: /projects/batch-lio/
lang: zh
translation_key: batch-lio
kind: project
importance: 1
category: work
img: assets/img/tools/batch-lio-timing.svg
github: https://github.com/Functionhx/Batch-LIO
---

Point-LIO 逐点更新机器人的位置和姿态。激光点越密集，系统重复搜索邻近点、拟合平面和更新状态的次数就越多。

Batch-LIO 把约 1 毫秒内采集的激光点合成一批，先补偿这段时间内机器人的运动，再统一更新状态。项目支持 ROS 1 Noetic 和 ROS 2 Humble，可以切换两种更新方式做对照实验。

## 一帧点云能省下多少时间？

在 x86 计算机上使用 Ubuntu 22.04 和 ROS 2 Humble，回放哨兵的两组 Livox 数据，得到以下每帧平均计算耗时。

| 数据包      | Point-LIO 式更新 | Batch-LIO |
| ----------- | ---------------: | --------: |
| quick-shack |         12.42 ms |   3.51 ms |
| outdoor_run |          2.56 ms |   0.54 ms |

两组测试的加速比分别为 3.5 倍和 4.7 倍。这个结果只反映上述数据和参数下的计算耗时。要判断定位效果，还需要比较两种方法输出的轨迹。

[阅读算法说明与测试记录](/blog/2026/batch-lio/) · [在 GitHub 查看源码](https://github.com/Functionhx/Batch-LIO)

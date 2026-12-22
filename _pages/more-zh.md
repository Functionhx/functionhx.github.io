---
layout: page
title: 更多
permalink: /more/
description: 论文阅读、随笔、实验记录与站点动态。
lang: zh
translation_key: more
nav: true
nav_order: 13
dropdown: true
children:
  - title: 论文札记
    permalink: /paper-notes/
  - title: 见山
    permalink: /notes/
  - title: Spark
    permalink: /spark/
  - title: 工作日志
    permalink: /logs/
  - title: 文档
    permalink: /documents/
  - title: 动态
    permalink: /news/
---

{% for entry in page.children %}
- [{{ entry.title }}]({{ entry.permalink | relative_url }})
{% endfor %}

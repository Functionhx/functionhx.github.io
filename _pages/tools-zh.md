---
layout: page
title: 工具
permalink: /tools/
description: 在线工具与为 macOS 打造的原生应用。
lang: zh
translation_key: tools
nav: false
nav_order: 10
---

{% assign localized_projects = site.projects | where: "lang", "zh" | where: "kind", "tool" | sort: "importance" %}
{% assign online_tools = localized_projects | where_exp: "project", "project.category != 'macapp'" %}
{% assign mac_apps = localized_projects | where: "category", "macapp" %}

<nav class="tool-family-nav" aria-label="工具分类">
  <a href="#online-tools">在线工具 <span>{{ online_tools | size }}</span></a>
  <a href="#macapp">macOS 应用 <span>{{ mac_apps | size }}</span></a>
</nav>

<section id="online-tools" class="tool-family" aria-labelledby="online-tools-title">
  <header class="tool-family__heading">
    <h2 id="online-tools-title">在线工具</h2>
    <p>打开浏览器即可使用的小产品与实验。</p>
  </header>
  <div class="online-tool-grid">
    {% for tool in online_tools %}
      {% assign tool_href = tool.redirect | default: tool.url | relative_url %}
      {% if tool.redirect contains '://' %}
        {% assign tool_href = tool.redirect %}
      {% endif %}
      <article class="online-tool-card">
        <a class="online-tool-card__main" href="{{ tool_href }}">
          {% if tool.img %}
            <div class="online-tool-card__cover">
              <img
                src="{{ tool.img | relative_url | bust_file_cache }}"
                alt="{{ tool.title | escape }}"
                loading="lazy"
                decoding="async"
              >
            </div>
          {% else %}
            <div class="online-tool-card__cover online-tool-card__cover--spec" aria-hidden="true">
              <div class="online-tool-card__spec">
                <span>Claude Code · Codex · OpenCode</span>
                <strong>Daily Token Telemetry</strong>
              </div>
            </div>
          {% endif %}
          <div class="online-tool-card__body">
            <div class="online-tool-card__head">
              <h3>{{ tool.title }}</h3>
              <span aria-hidden="true">↗</span>
            </div>
            <p>{{ tool.description }}</p>
          </div>
        </a>
        <footer class="online-tool-card__footer">
          <span>Web 工具</span>
          {% if tool.github %}
            <a href="{{ tool.github }}" aria-label="{{ tool.title | escape }} 的 GitHub 源码">GitHub ↗</a>
          {% else %}
            <a href="{{ tool_href }}">打开页面 →</a>
          {% endif %}
        </footer>
      </article>
    {% endfor %}
  </div>
</section>

<section id="macapp" class="tool-family tool-family--macapp" aria-labelledby="macapp-title">
  <header class="tool-family__heading">
    <h2 id="macapp-title">macOS 原生应用</h2>
    <p>为自己的真实工作流写下的原生 Mac 应用。</p>
  </header>
  <div class="macapp-grid">
    {% for project in mac_apps %}
      {% include macapp-card.liquid project=project %}
    {% endfor %}
  </div>
</section>

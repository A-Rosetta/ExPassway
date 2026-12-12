# 剑桥真题切换

生产切换默认在 **2027 年 2 月 28 日 12:00 新加坡时间**（`2027-02-28T04:00:00Z`）。书面许可有更早的期限时，以更早时间为准。Worker 依据请求时间自动关闭对外入口，无需依赖定时部署。原始数据和生产对象的留存按协议和保全要求处理。

## 发布配置

- 内部保留书面许可、资产清单和批准记录。逐项核对下载、评分细则、裁图、题目数据、在线练习和导出等既有渠道。默认只保留现有发布渠道，日常新增真题入口和 GitHub 导入工作流已停用。确认旧版本发起的 GitHub Actions 运行及独立部署脚本也已停止。生产 Worker 的 `CAMBRIDGE_LEGACY_IMPORTS_ENABLED` 保持未设置。
- 需要缩短窗口时，在 Worker 设置带时区的 `CAMBRIDGE_RETIREMENT_AT`。版本默认值封顶，线上配置无法向后延长。模拟到期只能部署到隔离预演环境。静态构建时可用同名环境变量排除已到期的裁图、题目数据和答案键。
- 提前停止向用户提供旧真题时，可在 Worker 设置 `CAMBRIDGE_PAPERS_HIDDEN=true`。这个开关适用于所有旧真题站内入口，与已发布的原创题库无关。保留现有 R2 对象、D1 记录和 Git 文件。到期日期本身仍限制后续访问。
- 需要进一步限定文件和用途时，把 `CAMBRIDGE_TRANSITION_ALLOWLIST` 作为 Worker secret 设置。每项值可取 `true`（使用全站截止时间）或带时区的时间戳。`papers` 的键是真题 slug，子键为 `qp`、`ms`、`questionImages`、`markSchemeImages`、`questionData`、`practice`、`export`。`static` 的键是现有同源静态绝对路径，`resources` 的键是旧资料 ID。使用清单时未列出的用途关闭，涉及多套原题的随机组卷、错题重练、批量导出和同类题搜索进入归档模式。下例仅演示格式，生产值取自书面许可。

```json
{
  "papers": { "0625_s23_qp_21": { "qp": true, "ms": "2027-02-20T04:00:00Z" } },
  "static": { "/assets/exam-question-images/example/q01.png": true },
  "resources": { "example-source-insert": true }
}
```

- `CAMBRIDGE_LEGACY_AI_APPROVED=true` 只在既有真题的第三方模型用途有独立批准时设置。否则仅提供既有可用提示和无需模型推理的评分逻辑。大纲、分数线、教材原文件及对外链接使用各自的资料授权配置。BYOD 按自己的审查和开关上线。

## 预演与切换

1. **过渡部署后复查源站和缓存。** 用无账号浏览器核对清单覆盖的代表样本。检查 Cache Rules、Worker Cache API、反向代理、镜像站和 `expassway-content` 的 R2 公开 `r2.dev`、自定义域名、其他对象交付入口。公开对象如能绕过 Worker，按许可在切换前迁至经 Worker 校验的入口或关闭直连。过渡部署后清除原来长期缓存的真题 URL 和查询参数变体，确保回源的已获准资源以 `private, no-store` 交付。
2. **最迟提前一周预演。** 默认切换时间对应 2027 年 2 月 21 日前完成预演。在隔离环境模拟到期。对整卷 QP/MS、带旧参数的直链、裁图、JSON、旧 `/alevel` 路径、旧练习和导出，用匿名与登录会话确认过期原题均无内容。带题目快照的历史会话只返回学习记录，打开已有成绩、错题笔记和课程统计验证。复查 `GET /api/meta/cambridge-transition`、两个学科的科目页与新入口。
3. **同时处理公开源代码。** 当前 GitHub 仓库独立于 Worker，已确认提交 SHA 的 Raw URL 能匿名返回题图。在截止时间前，由仓库所有者将含这些历史的源仓库切换为私有，复验旧分支、提交 SHA、Raw URL 和归档下载。如需继续公开代码，可在源仓库转私有后发布经审核的干净仓库。预演时确认转私有后的构建和部署权限。按当时的账户状态复查 Pages、fork、发行附件、镜像及制品，分别处理仍公开的副本。 [GitHub 仓库可见性](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
4. **到期执行。** 记录 `GET /api/meta/cambridge-transition` 中的关闭状态。清除 CDN 和上游代理缓存，从外部网络复验第 2 步的 URL。选用覆盖旧查询参数变体的清除方式，例如 Cloudflare 的前缀清除。浏览器先前存储的下载和缓存副本由持有人控制。截止后以排除旧静态目录的产物再次发布，回滚版本也须保留到期控制。 [Cloudflare 按前缀清除缓存](https://developers.cloudflare.com/cache/how-to/purge-cache/purge_by_prefix/)

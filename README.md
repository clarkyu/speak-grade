# SpeakGrade 口语作业

教师用 AI 生成口语作业并发布到班级；学生在 PWA 内录音作答（或上传音/视频文件）；AI 自动评阅（ASR 转写 + Claude 评分）；教师复核调分后发布成绩。

## 技术栈

- **Next.js 16**（App Router, Server Actions）+ TypeScript + Tailwind CSS 4
- **Auth.js v5**：邮箱密码登录，教师/学生双角色（JWT 携带 role）
- **Prisma 6 + PostgreSQL**：数据模型与 Submission 状态机
- **Cloudflare R2**（S3 兼容）：预签名 URL 浏览器直传音视频
- **Inngest**：异步评阅流水线（step 级重试、并发控制、失败钩子）
- **Deepgram**（REST，URL 摄取）：ASR 转写 + 词级时间戳；`MOCK_AI=1` 可全链路 mock
- **Claude（`claude-opus-4-8`）**：structured outputs 评分 + AI 出题
- **PWA**：manifest + 手写 service worker（离线 fallback，不缓存 API）

## 评阅流水线

```
学生提交 → SUBMITTED → [Inngest] 原子认领 → PROCESSING
  → Deepgram 转写（R2 预签名 URL 直接摄取，含视频容器）
  → Claude 按 rubric 评分（json_schema 约束 + zod 二次校验 + 分数 clamp）
  → AI_GRADED → 教师复核（倍速播放/词级跳转/调分）→ RELEASED → 学生可见
失败 → FAILED → 教师一键重试
```

AI 原始分（AiGrading）与教师调整分（TeacherReview）分表存储、互不覆盖——AI-教师分差是评分质量的核心监控指标。

## 本地开发

```bash
cp .env.example .env        # 填 AUTH_SECRET（npx auth secret 生成）
docker compose up -d postgres
npx prisma migrate dev && npx prisma db seed

# 终端 1：Next dev server
npm run dev
# 终端 2：Inngest dev server（本地评阅流水线）
npm run inngest:dev
```

无 API key 时设 `MOCK_AI="1"` + `INNGEST_DEV="1"`，ASR 与评分走 mock，可完整回归全链路。

种子账号（密码均为 `password123`）：

| 角色 | 邮箱 | 说明 |
|---|---|---|
| 教师 | teacher@example.com | 已建班级，邀请码 `DEMO2333` |
| 学生 | student1@example.com / student2@example.com | 已加入班级 |

**真机录音测试**：`getUserMedia` 要求 HTTPS，用 `cloudflared tunnel --url http://localhost:3000` 暴露后在 iPhone Safari 验证 `audio/mp4` 录音路径。

## 部署（Vercel）

1. Postgres 用 Neon（连接池 URL 填 `DATABASE_URL`）
2. R2 创建 bucket 并配置 CORS（允许应用域名 PUT/GET）
3. Inngest Cloud：注册 app 指向 `https://<domain>/api/inngest`，设置 `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY`
4. 环境变量见 `.env.example`（生产不要设 `MOCK_AI` / `INNGEST_DEV`）

## 实施状态与后续路线（Phase 2）

已完成 MVP：账号/班级/AI 出题（含单题重生成）/发布/录音与上传/异步评阅/教师复核（优先级排序、批量发布、未交名单）/学生成绩页/PWA。

Phase 2 规划：Azure Pronunciation Assessment 逐词发音打分（schema 已预留 `AiGrading.pronunciation`、`Question.referenceText`）、邮件/Push 通知、离线录音草稿（IndexedDB + Background Sync）、rubric 模板库、教师分析面板、AI-教师分差监控、i18n。

## 注意事项

- **Whisper 备选**：Deepgram 不可用时可在 `src/lib/ai/asr/` 下补充 Whisper provider（注意其 25MB 文件上限与需中转字节流）
- **mov 视频**：Deepgram 对 mp4/webm 摄取可靠；mov 上线前需实测，前端白名单已包含但建议提示用户优先 mp4
- **学生隐私**：录音仅本班教师可访问（资源归属在每个 action/route 校验）；隐私说明见 `/privacy`

# VibeClassroom · AI 游戏创作课堂

**[在线访问 AI 游戏创作课堂](https://www.vibeclassroom.asia)**　·　[访客体验](https://www.vibeclassroom.asia/login/guest)　·　[学生登录](https://www.vibeclassroom.asia/login/student)　·　[教师登录](https://www.vibeclassroom.asia/login/teacher)

VibeClassroom 是面向小学数字游戏设计活动的开源研究平台。学生先描述角色、目标和游戏规则，再与 AI 教师「小智老师」对话，把想法做成可试玩的 HTML5 游戏。教师可以按学生、课时和会话回看创作过程，比较一次修改前后的作品。

![访客工作区，左侧为围绕示例游戏的对话，右侧可直接试玩](docs/images/guest-workshop.png)

*界面图使用专门编写的演示对话与示例游戏。*

访客、学生和教师从首页分别进入。访客无需提供邮箱、手机号或真实姓名。访客 AI 每个账号每天最多请求 5 次，两次至少间隔 60 秒，全站访客每天最多 60 次。

## 从一个设计问题开始

比如，学生提出「我想做一个接星星的游戏」。在构思阶段，他可以先决定接到星星如何得分，再进入创作区试玩。如果角色移动得太慢，他还可以解释问题、要求修改并重新试玩。这是一个虚构的操作示例。对于研究者，值得回看的既有最终能运行的作品，也有学生在哪一轮提出了规则、何时开始试玩，以及此后改了什么。

| 工作区 | 主要操作 | 研究中可核对的记录 |
| --- | --- | --- |
| 学生课堂 | 构思、图画生成、对话、试玩、修订、同伴评价与反思 | 消息原文与时间戳、会话标识、任务记录、游戏代码和已保存的版本 |
| 教师后台 | 组织班级和分组、查看作品与对话、导出研究包 | 学生与组别、课时、日期、会话、阶段作品和最终作品之间可追溯的关联 |
| 访客体验 | 用自选账号和密码注册，构思、生成与修改游戏 | 草稿按账号保存在当前浏览器。生成时会将必要的提示与作品上下文发送至配置的 AI 服务 |

本版本公开软件、数据库结构和教学设计。真实学生的名单、发言、图画、游戏、反思与评分由研究者另行保管。历史记录缺失时，应按缺失处理；导出结果本身不能证明某一行为发生，也不能单独支持学习效果的因果推断。

## 在独立环境运行

需要 Node.js 22.18 或更新的兼容版本、npm，以及一个**全新、专用于本次部署的 Supabase 项目**。

1. 克隆仓库并安装锁定版本的依赖。

   ```bash
   git clone https://github.com/chan15397382589-del/VibeClassroom-Research.git
   cd VibeClassroom-Research
   npm ci
   ```

2. 在新项目的 Supabase SQL Editor 运行 [空库初始化脚本](supabase/migrations/001_classroom.sql)。它创建课堂数据表并启用行级安全策略，全部表初始为空。随后按[部署说明](docs/部署与隐私.md)建立本实例的首个管理员。
3. 将 `.env.local.example` 复制为 `.env.local`，填写自己项目的 Supabase 配置与所用 AI 服务密钥。运行 `node --env-file=.env.local scripts/setup-guest-storage.mjs` 建立访客专用的私有存储桶。
4. 运行 `npm run dev`，在浏览器打开 `http://localhost:3000`。自建 Vercel 实例、配置模型和验证安装的步骤见[部署与隐私说明](docs/部署与隐私.md)。

## 源码导航

| 入口 | 内容 |
| --- | --- |
| [学生课堂](src/app/student) · [创作组件](src/components) | 课堂导航、构思、对话、游戏预览与课堂任务 |
| [教师后台](src/app/admin) | 班级管理、课堂记录与研究导出 |
| [服务端接口](src/app/api) · [研究数据导出](src/lib/admin-export.ts) | 身份校验、AI 请求、记录保存和研究包整理 |
| [数据库](supabase/migrations) · [验证脚本](scripts) | 空库结构与使用模拟数据的测试 |
| [示例游戏](public/game-templates) · [课程设计](docs/course) | 用于教学设计的游戏模板和四课时示例教案 |

## 论文引用

本文使用的研究平台可表述为「本研究使用 VibeClassroom 组织学生与生成式人工智能协作的数字游戏设计活动。平台的开源实现及运行说明见项目仓库（v1.1.0）。」

> chan15397382589-del. (2026). *VibeClassroom：AI 游戏创作课堂* (Version 1.1.0) [计算机软件]. GitHub. https://github.com/chan15397382589-del/VibeClassroom-Research/releases/tag/v1.1.0

引用本次公开版本请使用[版本页](https://github.com/chan15397382589-del/VibeClassroom-Research/releases/tag/v1.1.0)或 GitHub 的 **Cite this repository**。版本号标识本次公开整理的软件快照；课堂历史上实际使用的功能应按授课日期和研究记录说明。

本项目的原创代码和文档采用 [MIT 许可证](LICENSE)。所使用的第三方依赖保留各自的许可条款。

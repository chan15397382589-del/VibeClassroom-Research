-- VibeClassroom · 仅在全新 Supabase 项目的 SQL Editor 中运行。

-- 不导入账号、消息或作品。已有同名表时整次事务会回滚。

BEGIN;

CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(100),
  student_id VARCHAR(50) UNIQUE,
  role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  gender VARCHAR(10),
  grade INT,
  class_num INT,
  srl_condition VARCHAR(20),
  class_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  title VARCHAR(200) NOT NULL DEFAULT '新对话',
  html_code TEXT,
  reflection TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.messages (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  session_id UUID,
  input_method VARCHAR(20),
  has_code BOOLEAN DEFAULT false,
  ai_suggestion_type VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.projects (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  game_title VARCHAR(200) NOT NULL,
  html_code TEXT NOT NULL,
  is_published BOOLEAN DEFAULT FALSE,
  reflection TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.game_snapshots (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE,
  html_code TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.student_tasks (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  task_id VARCHAR(10) NOT NULL, -- '1-1', '1-2', '2-1', '2-2', '3-1', '3-2'
  design_image TEXT, -- 设计图PNG（base64）
  game_rules JSONB DEFAULT '[]', -- 游戏规则数组
  game_name VARCHAR(200), -- 游戏名称
  design_reason TEXT, -- 设计理由
  discussion_notes TEXT, -- 讨论记录
  revision_notes JSONB DEFAULT '[]', -- 修改记录数组
  duration_seconds INT DEFAULT 0, -- 任务时长
  save_count INT DEFAULT 0, -- 保存次数
  undo_count INT DEFAULT 0, -- 撤销次数
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, task_id)
);

CREATE TABLE public.groups (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  grade INT,
  class_num INT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.group_members (
  group_id VARCHAR(50) REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE public.group_messages (
  id BIGSERIAL PRIMARY KEY,
  group_id VARCHAR(50) NOT NULL, -- 小组ID
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL, -- 消息内容
  message_type VARCHAR(20) DEFAULT 'text', -- 'text' 或 'voice'
  voice_url TEXT, -- 语音文件URL（如果是语音消息）
  voice_transcript TEXT, -- 语音转文字内容
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.shared_items (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
  game_title VARCHAR(200) NOT NULL,
  html_code TEXT NOT NULL,
  grade INT,
  class_num INT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.likes (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  shared_item_id BIGINT REFERENCES public.shared_items(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, shared_item_id)
);

CREATE TABLE public.comments (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  shared_item_id BIGINT REFERENCES public.shared_items(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.peer_reviews (
  id BIGSERIAL PRIMARY KEY,
  reviewer_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  reviewee_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  shared_item_id TEXT,
  q1_enjoy TEXT,
  q2_suggestion TEXT,
  q3_bug TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(reviewer_id, reviewee_id)
);

CREATE TABLE public.gallery_likes (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, conversation_id)
);

CREATE TABLE public.student_classifications (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
  q1_answers JSONB,
  q2_answer TEXT,
  q3_answer TEXT,
  q1_score INT DEFAULT 0,
  q2_score INT DEFAULT 0,
  q3_score INT DEFAULT 0,
  total_score INT DEFAULT 0,
  srl_group TEXT,
  total_time INT DEFAULT 0,
  test_type TEXT NOT NULL DEFAULT 'pre',
  UNIQUE (user_id, test_type),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.student_prior_knowledge (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  q1_gaming TEXT,
  q2_programming TEXT,
  q3_favorite TEXT,
  skipped BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.interaction_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  session_id UUID,
  event_type TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.game_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  session_id UUID,
  event_type TEXT NOT NULL,
  event_data JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE public.exam_questions (
  id BIGSERIAL PRIMARY KEY,
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_answer VARCHAR(1) NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D')),
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.exam_answers (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  question_id BIGINT REFERENCES public.exam_questions(id) ON DELETE CASCADE NOT NULL,
  selected_answer VARCHAR(1) NOT NULL CHECK (selected_answer IN ('A', 'B', 'C', 'D')),
  is_correct BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON public.conversations(user_id);

CREATE INDEX IF NOT EXISTS idx_messages_user_id ON public.messages(user_id);

CREATE INDEX IF NOT EXISTS idx_messages_session_id ON public.messages(session_id);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);

CREATE INDEX IF NOT EXISTS idx_projects_is_published ON public.projects(is_published);

CREATE INDEX IF NOT EXISTS idx_game_snapshots_user_id ON public.game_snapshots(user_id);

CREATE INDEX IF NOT EXISTS idx_game_snapshots_conv_id ON public.game_snapshots(conversation_id);

CREATE INDEX IF NOT EXISTS idx_game_snapshots_created_at ON public.game_snapshots(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_tasks_user_id ON public.student_tasks(user_id);

CREATE INDEX IF NOT EXISTS idx_student_tasks_task_id ON public.student_tasks(task_id);

CREATE INDEX IF NOT EXISTS idx_group_messages_group_id ON public.group_messages(group_id);

CREATE INDEX IF NOT EXISTS idx_group_messages_user_id ON public.group_messages(user_id);

CREATE INDEX IF NOT EXISTS idx_shared_items_grade_class ON public.shared_items(grade, class_num);

CREATE INDEX IF NOT EXISTS idx_shared_items_user_id ON public.shared_items(user_id);

CREATE INDEX IF NOT EXISTS idx_shared_items_created_at ON public.shared_items(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_likes_shared_item_id ON public.likes(shared_item_id);

CREATE INDEX IF NOT EXISTS idx_likes_user_id ON public.likes(user_id);

CREATE INDEX IF NOT EXISTS idx_comments_shared_item_id ON public.comments(shared_item_id);

CREATE INDEX IF NOT EXISTS idx_comments_created_at ON public.comments(created_at ASC);

CREATE INDEX IF NOT EXISTS idx_peer_reviews_reviewer ON public.peer_reviews(reviewer_id);

CREATE INDEX IF NOT EXISTS idx_peer_reviews_reviewee ON public.peer_reviews(reviewee_id);

CREATE INDEX IF NOT EXISTS idx_peer_reviews_item ON public.peer_reviews(shared_item_id);

CREATE INDEX IF NOT EXISTS idx_gallery_likes_conversation ON public.gallery_likes(conversation_id);

CREATE INDEX IF NOT EXISTS idx_gallery_likes_user ON public.gallery_likes(user_id);

CREATE INDEX IF NOT EXISTS idx_classifications_user_id ON public.student_classifications(user_id);

CREATE INDEX IF NOT EXISTS idx_classifications_srl_group ON public.student_classifications(srl_group);

CREATE INDEX IF NOT EXISTS idx_prior_knowledge_user ON public.student_prior_knowledge(user_id);

CREATE INDEX IF NOT EXISTS idx_interaction_events_user ON public.interaction_events(user_id);

CREATE INDEX IF NOT EXISTS idx_interaction_events_session ON public.interaction_events(session_id);

CREATE INDEX IF NOT EXISTS idx_interaction_events_type ON public.interaction_events(event_type);

CREATE INDEX IF NOT EXISTS idx_game_events_user ON public.game_events(user_id);

CREATE INDEX IF NOT EXISTS idx_game_events_session ON public.game_events(session_id);

CREATE INDEX IF NOT EXISTS idx_game_events_type ON public.game_events(event_type);

CREATE INDEX IF NOT EXISTS idx_exam_answers_user ON public.exam_answers(user_id);

CREATE INDEX IF NOT EXISTS idx_exam_answers_question ON public.exam_answers(question_id);

CREATE INDEX idx_users_grade_class ON public.users(grade, class_num);

CREATE INDEX idx_messages_session ON public.messages(user_id, session_id, created_at);

CREATE INDEX idx_members_user ON public.group_members(user_id);

-- CAT 作品创造力评价。仅创建新表，不修改历史学生作品或对话。
-- 在完成数据库备份后，由管理员手动执行；本文件不会自动作用于生产库。

CREATE TABLE IF NOT EXISTS public.cat_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 12),
  task_label TEXT NOT NULL CHECK (length(trim(task_label)) BETWEEN 2 AND 160),
  rubric_version TEXT NOT NULL DEFAULT 'CAT-1-5-v1' CHECK (rubric_version = 'CAT-1-5-v1'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  opened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.cat_reviewers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  expert_name TEXT CHECK (expert_name IS NULL OR length(trim(expert_name)) BETWEEN 2 AND 100),
  reviewer_code TEXT NOT NULL UNIQUE CHECK (length(trim(reviewer_code)) BETWEEN 2 AND 40),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 兼容先前已执行过 CAT 初稿迁移的数据库。旧账号实名未知，保持 NULL 等管理员核实补录，绝不凭编号虚构姓名。
ALTER TABLE public.cat_reviewers ADD COLUMN IF NOT EXISTS expert_name TEXT;
ALTER TABLE public.cat_reviewers ADD COLUMN IF NOT EXISTS created_by UUID;
ALTER TABLE public.cat_reviewers ALTER COLUMN expert_name DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.cat_batch_reviewers (
  batch_id UUID NOT NULL REFERENCES public.cat_batches(id) ON DELETE RESTRICT,
  reviewer_id UUID NOT NULL REFERENCES public.cat_reviewers(id) ON DELETE RESTRICT,
  PRIMARY KEY (batch_id, reviewer_id)
);

CREATE TABLE IF NOT EXISTS public.cat_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.cat_batches(id) ON DELETE RESTRICT,
  student_user_id UUID NOT NULL,
  student_code TEXT NOT NULL,
  anonymous_code TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'projects',
  source_project_id BIGINT,
  source_record_id TEXT,
  source_created_at TIMESTAMPTZ NOT NULL,
  source_content_at TIMESTAMPTZ,
  game_title TEXT NOT NULL,
  selection_note TEXT NOT NULL DEFAULT '',
  html_code TEXT NOT NULL CHECK (length(html_code) > 0),
  html_sha256 TEXT NOT NULL CHECK (html_sha256 ~ '^[0-9a-f]{64}$'),
  frozen_by UUID NOT NULL,
  frozen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, student_user_id),
  UNIQUE (batch_id, anonymous_code),
  UNIQUE (id, batch_id)
);

-- 兼容初稿只支持 projects 的表结构；旧冻结记录保留原样。
ALTER TABLE public.cat_artifacts ADD COLUMN IF NOT EXISTS source_record_id TEXT;
ALTER TABLE public.cat_artifacts ADD COLUMN IF NOT EXISTS source_content_at TIMESTAMPTZ;
ALTER TABLE public.cat_artifacts ALTER COLUMN source_project_id DROP NOT NULL;
ALTER TABLE public.cat_artifacts DROP CONSTRAINT IF EXISTS cat_artifacts_source_type_check;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.cat_artifacts'::regclass AND conname = 'cat_artifacts_source_link_check'
  ) THEN
    ALTER TABLE public.cat_artifacts ADD CONSTRAINT cat_artifacts_source_link_check CHECK (
      (source_type = 'projects' AND source_project_id IS NOT NULL) OR
      (source_type IN ('conversations', 'game_snapshots') AND source_project_id IS NULL AND source_record_id IS NOT NULL)
    );
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS cat_artifacts_batch_idx ON public.cat_artifacts(batch_id);

CREATE TABLE IF NOT EXISTS public.cat_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.cat_batches(id) ON DELETE RESTRICT,
  artifact_id UUID NOT NULL,
  reviewer_id UUID NOT NULL REFERENCES public.cat_reviewers(id) ON DELETE RESTRICT,
  display_order INTEGER NOT NULL CHECK (display_order > 0),
  overall_creativity SMALLINT CHECK (overall_creativity BETWEEN 1 AND 5),
  originality SMALLINT CHECK (originality BETWEEN 0 AND 3),
  design_appropriateness SMALLINT CHECK (design_appropriateness BETWEEN 0 AND 3),
  elaboration_coherence SMALLINT CHECK (elaboration_coherence BETWEEN 0 AND 3),
  playability TEXT CHECK (playability IN ('playable', 'partial', 'unplayable', 'unavailable')),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 3000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  UNIQUE (artifact_id, reviewer_id),
  UNIQUE (batch_id, reviewer_id, display_order),
  FOREIGN KEY (artifact_id, batch_id) REFERENCES public.cat_artifacts(id, batch_id) ON DELETE RESTRICT,
  FOREIGN KEY (batch_id, reviewer_id) REFERENCES public.cat_batch_reviewers(batch_id, reviewer_id) ON DELETE RESTRICT
);

-- 初稿要求三个辅助维度也必须给分；正式口径仅要求总体创造力 1–5 分。
-- 仅替换包含 submitted_at 与辅助维度的旧提交约束，不触及历史评分行。
DO $$
DECLARE old_check RECORD;
BEGIN
  FOR old_check IN
    SELECT conname, lower(pg_get_constraintdef(oid)) AS definition
    FROM pg_constraint
    WHERE conrelid = 'public.cat_scores'::regclass AND contype = 'c'
  LOOP
    IF old_check.definition LIKE '%submitted_at%'
       AND old_check.definition LIKE '%originality%'
       AND old_check.definition LIKE '%design_appropriateness%'
       AND old_check.definition LIKE '%elaboration_coherence%' THEN
      EXECUTE format('ALTER TABLE public.cat_scores DROP CONSTRAINT %I', old_check.conname);
    END IF;
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.cat_scores'::regclass AND conname = 'cat_scores_submission_check'
  ) THEN
    ALTER TABLE public.cat_scores ADD CONSTRAINT cat_scores_submission_check CHECK (
      submitted_at IS NULL OR
      (playability IS NOT NULL AND (
        (playability = 'unavailable' AND overall_creativity IS NULL AND originality IS NULL
          AND design_appropriateness IS NULL AND elaboration_coherence IS NULL AND length(trim(note)) > 0) OR
        (playability IN ('playable', 'partial', 'unplayable') AND overall_creativity IS NOT NULL)
      ))
    );
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS cat_scores_reviewer_idx ON public.cat_scores(reviewer_id, batch_id, display_order);

-- 评分和冻结作品只经由经过身份校验的服务端写入。前端匿名密钥无直接读写策略。
ALTER TABLE public.cat_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_batch_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_scores ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.cat_guard_frozen_artifact()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'CAT frozen artifacts are immutable';
END;
$$;

DROP TRIGGER IF EXISTS cat_artifact_immutable ON public.cat_artifacts;
CREATE TRIGGER cat_artifact_immutable
  BEFORE UPDATE OR DELETE ON public.cat_artifacts
  FOR EACH ROW EXECUTE FUNCTION public.cat_guard_frozen_artifact();

CREATE OR REPLACE FUNCTION public.cat_guard_score_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Submitted CAT scores cannot be changed';
  END IF;
  IF NEW.batch_id IS DISTINCT FROM OLD.batch_id
     OR NEW.artifact_id IS DISTINCT FROM OLD.artifact_id
     OR NEW.reviewer_id IS DISTINCT FROM OLD.reviewer_id
     OR NEW.display_order IS DISTINCT FROM OLD.display_order THEN
    RAISE EXCEPTION 'CAT assignment identity cannot be changed';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cat_score_guard ON public.cat_scores;
CREATE TRIGGER cat_score_guard
  BEFORE UPDATE ON public.cat_scores
  FOR EACH ROW EXECUTE FUNCTION public.cat_guard_score_update();

COMMENT ON TABLE public.cat_artifacts IS '每名学生每批一件冻结的最终作品；不随原始projects变化';
COMMENT ON TABLE public.cat_scores IS 'CAT专家独立评分：每件作品每位专家给出总体创造力1-5分；其他维度保留为可空的兼容字段，不参与正式评分';
COMMENT ON TABLE public.cat_reviewers IS '一个Supabase Auth账号对应一名专家；允许先建账号，正式分配评分前必须核实并登记实名；不与学生账号共用';


ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.game_snapshots ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.student_tasks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.shared_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.peer_reviews ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.gallery_likes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.student_classifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.student_prior_knowledge ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.interaction_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cat_batches ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cat_reviewers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cat_batch_reviewers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cat_artifacts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cat_scores ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.users,
  public.conversations,
  public.messages,
  public.projects,
  public.game_snapshots,
  public.student_tasks,
  public.groups,
  public.group_members,
  public.group_messages,
  public.shared_items,
  public.likes,
  public.comments,
  public.peer_reviews,
  public.gallery_likes,
  public.student_classifications,
  public.student_prior_knowledge,
  public.interaction_events,
  public.game_events,
  public.exam_questions,
  public.exam_answers,
  public.cat_batches,
  public.cat_reviewers,
  public.cat_batch_reviewers,
  public.cat_artifacts,
  public.cat_scores
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.conversations,
  public.messages,
  public.projects,
  public.game_snapshots,
  public.student_tasks,
  public.groups,
  public.group_members,
  public.group_messages,
  public.shared_items,
  public.likes,
  public.comments,
  public.peer_reviews,
  public.gallery_likes,
  public.student_classifications,
  public.student_prior_knowledge,
  public.interaction_events,
  public.game_events,
  public.exam_questions,
  public.exam_answers,
  public.cat_batches,
  public.cat_reviewers,
  public.cat_batch_reviewers,
  public.cat_artifacts,
  public.cat_scores
TO service_role;

REVOKE ALL PRIVILEGES ON SEQUENCE
  public.messages_id_seq,
  public.projects_id_seq,
  public.game_snapshots_id_seq,
  public.student_tasks_id_seq,
  public.group_messages_id_seq,
  public.shared_items_id_seq,
  public.likes_id_seq,
  public.comments_id_seq,
  public.peer_reviews_id_seq,
  public.gallery_likes_id_seq,
  public.student_classifications_id_seq,
  public.student_prior_knowledge_id_seq,
  public.interaction_events_id_seq,
  public.game_events_id_seq,
  public.exam_questions_id_seq,
  public.exam_answers_id_seq
FROM PUBLIC, anon, authenticated;

GRANT USAGE, SELECT ON SEQUENCE
  public.messages_id_seq,
  public.projects_id_seq,
  public.game_snapshots_id_seq,
  public.student_tasks_id_seq,
  public.group_messages_id_seq,
  public.shared_items_id_seq,
  public.likes_id_seq,
  public.comments_id_seq,
  public.peer_reviews_id_seq,
  public.gallery_likes_id_seq,
  public.student_classifications_id_seq,
  public.student_prior_knowledge_id_seq,
  public.interaction_events_id_seq,
  public.game_events_id_seq,
  public.exam_questions_id_seq,
  public.exam_answers_id_seq
TO service_role;

-- 管理页面直接读取当前登录者的角色，其余课堂查询经服务端授权。
GRANT SELECT (id, role) ON public.users TO authenticated;
CREATE POLICY read_own_role ON public.users FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

COMMIT;

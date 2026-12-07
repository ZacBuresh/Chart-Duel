-- Add daily categories (general, pop, rap, rock) so players can play 4 daily duels per day

ALTER TABLE public.daily_clashes
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general';

ALTER TABLE public.daily_clashes
  DROP CONSTRAINT IF EXISTS daily_clashes_category_check;

ALTER TABLE public.daily_clashes
  ADD CONSTRAINT daily_clashes_category_check
  CHECK (category IN ('general', 'pop', 'rap', 'rock'));

ALTER TABLE public.daily_clashes
  DROP CONSTRAINT IF EXISTS daily_clashes_play_date_key;

ALTER TABLE public.daily_clashes
  DROP CONSTRAINT IF EXISTS daily_clashes_play_date_category_key;

ALTER TABLE public.daily_clashes
  ADD CONSTRAINT daily_clashes_play_date_category_key
  UNIQUE (play_date, category);

-- Update existing General seed title for CURRENT_DATE
UPDATE public.daily_clashes
SET theme_title = 'General'
WHERE play_date = CURRENT_DATE AND category = 'general';

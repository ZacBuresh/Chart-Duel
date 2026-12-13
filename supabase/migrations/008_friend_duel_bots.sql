-- Add bot_difficulty column to public.friend_duel_players to support configurable AI bots in Friend Duel

ALTER TABLE public.friend_duel_players
  ADD COLUMN IF NOT EXISTS bot_difficulty text
  CHECK (bot_difficulty IS NULL OR bot_difficulty IN ('easy', 'medium', 'hard'));

-- Watchtower's Leaderboard: its Scores go in `scores` too, under game
-- 'watchtower', with what they're made of in two new columns. survived_ms is
-- the minutes on the watch at 6 real seconds each; sinks stays NULL. Cactus
-- Boats leaves these NULL. Safe while the old Worker is still live: it never
-- names them.
-- Waves cleared: the Wave the Play ended in, less one.
ALTER TABLE scores ADD COLUMN waves INTEGER;
-- Bugs squashed.
ALTER TABLE scores ADD COLUMN kills INTEGER;

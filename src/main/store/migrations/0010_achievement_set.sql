CREATE TABLE achievement_set (
  id               INTEGER PRIMARY KEY,
  platform_game_id INTEGER NOT NULL REFERENCES platform_game(id),
  external_id      TEXT NOT NULL,
  name             TEXT NOT NULL,
  dlc              INTEGER NOT NULL DEFAULT 0,
  position         INTEGER NOT NULL,
  UNIQUE (platform_game_id, external_id)
);
ALTER TABLE achievement ADD COLUMN set_id INTEGER REFERENCES achievement_set(id);
CREATE INDEX idx_achievement_set ON achievement(set_id);

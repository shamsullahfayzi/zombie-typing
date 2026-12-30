CREATE TABLE scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mode TEXT NOT NULL,
    result TEXT NOT NULL,
    difficulty INTEGER NOT NULL,
    kills INTEGER NOT NULL,
    wave INTEGER NOT NULL,
    wpm INTEGER NOT NULL,
    accuracy INTEGER NOT NULL,
    score INTEGER NOT NULL,
    date TEXT NOT NULL
);
CREATE INDEX scores_by_mode ON scores (mode, score DESC);

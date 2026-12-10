CREATE TABLE IF NOT EXISTS gemini_rate_limits (
  window_start INTEGER NOT NULL,
  client_key TEXT NOT NULL,
  requests INTEGER NOT NULL,
  PRIMARY KEY (window_start, client_key)
);

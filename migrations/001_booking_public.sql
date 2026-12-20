ALTER TABLE appointments
  ADD COLUMN source ENUM('panel','web') NOT NULL DEFAULT 'panel' AFTER status,
  ADD KEY idx_appointments_source (source);

INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
  ('closed_weekdays', ''),
  ('closed_dates', '');

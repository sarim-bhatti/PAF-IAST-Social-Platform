-- Step 6: library discussion rooms (capacity + sample rooms)
USE paf_iast_social;

-- Run this ALTER only once. A second run says "Duplicate column name", which is harmless.
ALTER TABLE facilities
  ADD COLUMN capacity SMALLINT UNSIGNED NULL AFTER description;

-- Sample rooms. Change names, floors, capacity and hours to the real library later.
INSERT IGNORE INTO facilities (type, name, location, description, capacity, open_hour, close_hour) VALUES
  ('library_room', 'Discussion Room 1', 'Library, ground floor', 'Group study room', 6, 9, 17),
  ('library_room', 'Discussion Room 2', 'Library, ground floor', 'Group study room', 6, 9, 17),
  ('library_room', 'Discussion Room 3', 'Library, first floor', 'Quiet room', 4, 9, 17);
-- Step 6: sample library discussion rooms (uses the existing facilities table)
USE paf_iast_social;

INSERT IGNORE INTO facilities (type, name, location, description, open_hour, close_hour) VALUES
  ('library_room', 'Discussion Room 1', 'Library, First Floor', 'Seats up to 6 students', 9, 20),
  ('library_room', 'Discussion Room 2', 'Library, First Floor', 'Seats up to 6 students', 9, 20),
  ('library_room', 'Discussion Room 3', 'Library, Second Floor', 'Seats up to 8 students', 9, 20);
-- Boards that give each group its own day: the 2026 dates of the groups that only had another group's.
-- BIEK gave Pre-Engineering its Part I result on 2 October and every other group on 26 October. Hyderabad gave Commerce
-- its Part II result a week after Pre-Medical. The region comes from the board's own rows, so an empty database gets nothing.
insert into public.board_result_history (board, region, exam, year, student_group, status, result_date, result_source_url, notes)
select v.board, b.region, v.exam, 2026, v.student_group, 'result_out', v.result_date::date, v.url, v.notes
from (values
  ('BIEK Karachi', 'hssc_part1', 'general_science', '2026-10-26', 'https://propakistani.pk/2026/10/26/karachi-board-class-11-science-general-result-2026-announced/', 'BIEK''s Science General (includes Computer Science). Gazette, no date printed: https://biek.edu.pk/Result-2026/Annual/PART-I/SG.pdf'),
  ('BIEK Karachi', 'hssc_part1', 'pre_medical', '2026-10-26', 'https://www.result.pk/educom/biek-inter-part-1-results-2026-released-online-63787.htm', 'All groups but Pre-Engineering together, also reported by https://tribune.com.pk/story/2637133/inter-part-i-results-out-as-karachi-board-rolls-out-new-grading-system on 27 October. Gazette, no date printed: https://biek.edu.pk/Result-2026/Annual/PART-I/SM.pdf'),
  ('BIEK Karachi', 'hssc_part1', 'commerce', '2026-10-26', 'https://www.result.pk/educom/biek-inter-part-1-results-2026-released-online-63787.htm', 'All groups but Pre-Engineering together, also reported by https://tribune.com.pk/story/2637133/inter-part-i-results-out-as-karachi-board-rolls-out-new-grading-system on 27 October. Gazette, no date printed: https://biek.edu.pk/Result-2026/Annual/PART-I/CMR.pdf'),
  ('BIEK Karachi', 'hssc_part1', 'humanities', '2026-10-26', 'https://www.result.pk/educom/biek-inter-part-1-results-2026-released-online-63787.htm', 'All groups but Pre-Engineering together, also reported by https://tribune.com.pk/story/2637133/inter-part-i-results-out-as-karachi-board-rolls-out-new-grading-system on 27 October. Gazette, no date printed: https://biek.edu.pk/Result-2026/Annual/PART-I/HTR.pdf'),
  ('BISE Hyderabad', 'hssc_part2', 'commerce', '2026-08-20', 'https://biseh.edu.pk/hsc26com.pdf', 'Date printed on the board''s official gazette.')
) as v (board, exam, student_group, result_date, url, notes)
join (select board, max(region) as region from public.board_result_history group by board) as b using (board);

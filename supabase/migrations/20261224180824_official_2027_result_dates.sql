-- The A Level boards have published their 2027 result dates. With a date and the status "date_announced" the
-- Result Clock shows the official date instead of an estimate (Cambridge's June results come two weeks earlier).
-- On a new, empty database these change nothing.

update public.board_result_history
set result_date = '2027-07-28',
    result_source_url = 'https://www.cambridgeinternational.org/news/news-details/view/as-a-level-june-results-released-earlier-from-2027-20261030/'
where board = 'CAIE (Cambridge)' and exam = 'al_may_june' and year = 2027 and student_group = 'all';

update public.board_result_history
set result_date = case exam when 'al_january' then date '2027-03-04' else date '2027-08-12' end,
    result_source_url = 'https://qualifications.pearson.com/en/support/support-topics/results-certification/key-dates-for-results.html'
where board = 'Pearson Edexcel' and exam in ('al_january', 'al_may_june') and year = 2027 and student_group = 'all';

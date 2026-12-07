-- Applied 2026-12-07.
-- 'abduction' was offered in the app but rejected by the database, and the
-- public report form offered abduction and enforced disappearance while
-- case_submissions rejected both. Allow every type the app uses.
alter table cases drop constraint cases_case_type_check;
alter table cases add constraint cases_case_type_check
  check (case_type in ('death','abduction','enforced_disappearance','assault','harassment','unlawful_arrest','other'));

alter table case_submissions drop constraint case_submissions_case_type_check;
alter table case_submissions add constraint case_submissions_case_type_check
  check (case_type in ('death','abduction','enforced_disappearance','assault','harassment','unlawful_arrest','other'));

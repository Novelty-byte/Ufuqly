"""Read the hand-collected spreadsheets and write the rows to seed as JSON.

Usage: python -I scripts/seed/export_sheets.py <folder with the .xlsx files> <out.json>

Only rows whose "Row done?" is "Yes" are exported. The spreadsheets compute that column with a
formula, and three of them have no saved results, so each formula is re-implemented here as written
in the sheet (row 2 of the "Row done?" column). Every row left out is listed under "skipped" with
the reason. The output holds the real data, so write it only to the gitignored
supabase/seed/private/ folder.
"""

import datetime as dt
import json
import re
import sys
from pathlib import Path

import openpyxl


def blank(v):
    return v is None or v == ""


def set_(v):
    return not blank(v)


def iso(v):
    """A date cell as YYYY-MM-DD, or None. Text that is not a date is returned unchanged for the caller to judge."""
    if isinstance(v, dt.datetime):
        return v.date().isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip()):
        return v.strip()
    return v


def rows(path, sheet):
    ws = openpyxl.load_workbook(path)[sheet]
    header = [c.value for c in ws[1]]
    for n, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if set_(r[0]):
            yield n, header, r


def text(v):
    return None if blank(v) else str(v).strip()


# ---------- Scholarships.xlsx ----------
LEVEL = {"Bachelor's": "bachelors", "Master's": "masters", "Both": "both"}
COVER = {"Yes": "yes", "Partly": "partly", "No": "no", "Not stated": "not_stated"}
FREE = {"Yes": True, "No": False, "Not stated": None}


def scholarships(folder, skipped, problems):
    out = []
    for n, _, r in rows(folder / "Scholarships.xlsx", "Scholarships"):
        A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z, AA, AB = r[:28]
        done = (
            all(set_(x) for x in (A, C, D, E, F, G))
            and (set_(L) or M == "Yes")
            and all(set_(x) for x in (N, O, V, Y, Z))
            and (O != "Final result needed by a date" or set_(P))
        )
        if not done:
            skipped.append({"sheet": "Scholarships", "row": n, "name": A, "reason": "Row done? is not Yes"})
            continue
        if O == "Not stated":
            skipped.append({"sheet": "Scholarships", "row": n, "name": A, "reason": 'result rule "Not stated": no lane yet (build notes)'})
            continue
        rule = {
            "Part I marks are enough": "part1_ok",
            "Provisional result accepted": "provisional_ok",
            "Final result needed to apply": "final_required",
        }.get(O)
        if O == "Final result needed by a date":
            rule = f"upload_by:{iso(P)}"
        if rule is None:
            problems.append(f"Scholarships row {n} ({A}): unknown result value {O!r}")
            continue
        varies = M == "Yes"
        deadline = iso(L)
        if varies and set_(L):
            problems.append(f"Scholarships row {n} ({A}): both a deadline and 'set by each university'; kept as 'set by each university'")
            deadline = None
        out.append({
            "row": n,
            "name": text(A), "provider": text(B), "country": text(C), "level": LEVEL[D],
            "open_to_pakistani": E,
            "coverage": {"tuition": COVER[F], "stipend": COVER[G], "housing": COVER[H], "flights": COVER[I], "insurance": COVER[J], "app_fee": COVER[K]},
            "deadline": deadline, "deadline_varies": varies, "deadline_source_url": text(N),
            "result_rule": rule,
            "min_pct": Q if isinstance(Q, (int, float)) else None, "age_max": R if isinstance(R, int) else None,
            "groups_allowed": text(S), "fields_of_study": text(T), "tests_needed": text(U),
            "official_url": text(V), "apply_url": text(W),
            "college_unitid": None if blank(X) else str(X).strip(),
            "free_to_apply": FREE[Y], "last_checked": iso(Z), "checked_by": text(AA), "notes": text(AB),
        })
    return out


# ---------- Competitions.xlsx ----------
MODE = {"Online": "online", "In person": "in_person", "Both": "both"}


def competitions(folder, skipped, problems):
    out = []
    for n, _, r in rows(folder / "Competitions.xlsx", "Competitions"):
        A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R = r[:18]
        if not all(set_(x) for x in (A, B, C, E, F, G, J, N, O, P)):
            skipped.append({"sheet": "Competitions", "row": n, "name": A, "reason": "Row done? is not Yes"})
            continue
        contest = iso(K)
        out.append({
            "row": n,
            "name": text(A), "tier": text(B), "subject": text(C), "run_by": text(D), "country": text(E), "mode": MODE[F],
            "eligibility": {"classes": text(G), "max_age": H if isinstance(H, int) else None},
            "open_date": iso(I) if set_(I) else None, "deadline": iso(J),
            "contest_dates": None if blank(contest) else str(contest),
            "entry_fee": text(L), "leads_to": text(M), "official_url": text(N), "date_source_url": text(O),
            "last_checked": iso(P), "checked_by": text(Q), "notes": text(R),
        })
    return out


# ---------- Result Dates.xlsx ----------
EXAM = {
    "HSSC Part I (Class 11)": "hssc_part1",
    "HSSC Part II (Class 12)": "hssc_part2",
    "AS & A Level, May/June series": "al_may_june",
    "AS & A Level, Oct/Nov series": "al_oct_nov",
    "International AS & A Level, January series": "al_january",
    "International AS & A Level, May/June series": "al_may_june",
    "International AS & A Level, Oct/Nov series": "al_oct_nov",
}
STATUS = {"Result out": "result_out", "Date announced (not out yet)": "date_announced", "Not announced yet": "not_announced", "Couldn't find": "couldnt_find"}
GROUPS = ["pre_medical", "pre_engineering", "ics", "commerce", "humanities", "general_science"]


def date_or_none(v, where, problems):
    v = iso(v)
    if blank(v) or (isinstance(v, str) and v.strip().lower() == "not needed"):
        return None
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
        return v
    problems.append(f"{where}: not a date: {v!r} (left empty)")
    return None


def url_or_none(v):
    v = text(v)
    return None if v is None or v.lower() == "not needed" else v


def result_dates(folder, skipped, problems):
    out = []
    for n, _, r in rows(folder / "Result Dates.xlsx", "Result Dates"):
        A, B, C, D, E, F, G, H, I = r[:9]
        groups = r[9:15]
        P, Q = r[15], r[16]
        group_count = sum(1 for g in groups if isinstance(g, (int, float, dt.date, dt.datetime)))
        done = I == "Couldn't find" or (
            (set_(E) and set_(F) and (D == "2027" or (set_(G) and set_(H))))
            and (group_count == 0 or (set_(P) and P != "not needed"))
        )
        if not done:
            skipped.append({"sheet": "Result Dates", "row": n, "name": f"{A} · {C} · {D}", "reason": "Row done? is not Yes"})
            continue
        where = f"Result Dates row {n} ({A} {C} {D})"
        main = {
            "row": n, "board": text(A), "region": text(B), "exam": EXAM[C], "year": int(str(D)),
            "student_group": "all", "status": STATUS[I],
            "exam_end": date_or_none(E, where, problems), "exam_end_source_url": url_or_none(F),
            "result_date": date_or_none(G, where, problems), "result_source_url": url_or_none(H),
            "notes": text(Q),
        }
        out.append(main)
        for name, g in zip(GROUPS, groups):
            gd = date_or_none(g, f"{where} {name}", problems)
            if gd is not None and gd != main["result_date"]:  # a blank group means the same date as the main one
                out.append({**main, "student_group": name, "result_date": gd, "result_source_url": url_or_none(P)})
    return out


# ---------- Sources.xlsx (counted only; sources.yml is built in phase 7) ----------
def sources(folder, skipped):
    wb = openpyxl.load_workbook(folder / "Sources.xlsx")
    ws = wb.worksheets[-1]
    done = 0
    for n, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if blank(r[0]):
            continue
        if all(set_(r[i]) for i in (0, 1, 3, 4, 5)):
            done += 1
        else:
            skipped.append({"sheet": "Sources", "row": n, "name": r[0], "reason": "Row done? is not Yes"})
    return done


def main():
    folder, out_path = Path(sys.argv[1]), Path(sys.argv[2])
    skipped, problems = [], []
    data = {
        "scholarships": scholarships(folder, skipped, problems),
        "competitions": competitions(folder, skipped, problems),
        "board_result_history": result_dates(folder, skipped, problems),
        "sources_done": sources(folder, skipped),
        "skipped": skipped,
        "problems": problems,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps({k: len(v) if isinstance(v, list) else v for k, v in data.items()}))


if __name__ == "__main__":
    main()

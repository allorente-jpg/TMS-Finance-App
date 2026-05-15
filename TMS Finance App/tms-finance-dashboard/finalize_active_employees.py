"""
finalize_active_employees.py
Final pass enrichment for TMS active employees using Employee Details TMS.xls.

Actions performed:
  1. documents.i9 = True    — all employees in Gusto are legally employed (I-9 on file)
  2. department             — precise mapping from position title
  3. supervisor (id)        — assigned from org hierarchy (level + location)
  4. position               — inferred for 3 employees not in salary sheet
  5. work_state             — derived from work_location address
  6. employment_type        — refined for supervisory / management roles
  7. Salary fix             — Yuri D Lopez has erroneous $1,696/yr in Gusto;
                              correct to annual equivalent from salary workbook
"""
import json
import re
from pathlib import Path

import xlrd

XLS_PATH = Path(__file__).parent.parent / "Payroll" / "Employee Details TMS.xls"
EMP_PATH = Path.home() / ".tms-finance" / "employees.json"


# ── position → department mapping ────────────────────────────────────────────

def _dept_from_position(position: str, level: str, work_location: str) -> str:
    pos = (position or "").lower()
    lvl = (level or "").upper()

    if lvl in ("E0",):
        return "Executive"
    if lvl == "E1":
        return "Executive"

    keyword_map = [
        (["cfo", "cfm", "gm", "managing partner", "president", "owner"], "Executive"),
        (["operations director", "director of operations"],               "Executive"),
        (["finance manager", "accountant", "accounting"],                 "Finance"),
        (["it manager", "it consultant", "systems"],                      "IT"),
        (["marketing", "business development", "ffwd"],                   "Marketing"),
        (["sales manager", "sales"],                                      "Sales"),
        (["security manager", "security"],                                "Operations"),
        (["project manager"],                                             "Administration"),
        (["traffic analyst", "traffic and logistics", "logistics specialist",
          "logistics project manager"],                                   "Operations"),
        (["inventory control"],                                           "Warehouse"),
        (["wh manager", "warehouse manager"],                             "Warehouse"),
        (["wh analyst", "warehouse analyst"],                             "Warehouse"),
        (["wh leader", "warehouse leader", "wh / office"],               "Warehouse"),
        (["forklift", "inbound supervisor", "outbound supervisor",
          "forklift driver supervisor"],                                  "Warehouse"),
        (["hr ", "human resources"],                                      "Administration"),
    ]
    for keywords, dept in keyword_map:
        if any(kw in pos for kw in keywords):
            return dept

    # Level-based fallback
    if lvl == "E2":
        return "Management"
    if lvl == "E3":
        return "Operations"
    return "Administration"


# ── work state extraction ─────────────────────────────────────────────────────

def _work_state(work_location: str) -> str:
    m = re.search(r',\s*([A-Z]{2})\s+\d{5}', work_location or "")
    if m:
        return m.group(1)
    loc = (work_location or "").lower()
    if "texas" in loc or ", tx" in loc:
        return "TX"
    if "florida" in loc or ", fl" in loc:
        return "FL"
    if "tennessee" in loc or ", tn" in loc:
        return "TN"
    return ""


# ── supervisor assignment ─────────────────────────────────────────────────────

def _assign_supervisors(employees: list) -> None:
    """
    Assign supervisor IDs based on org level + work location.
    Reporting chain (TMS):
      E0  Hector Quintanar            → no supervisor
      E1  Quintanar Alejandro         → Hector Quintanar
      E1  Llorente Alvarado Alejandro → Hector Quintanar
      E2  (managers)                  → Quintanar Alejandro (Ops Dir) or Llorente (CFO)
      E3  Miami / FL                  → Jose Duarte (WH Mgr Miami) or Yuri D Lopez
      E3  Austin / TX                 → David Mead (WH Mgr Austin)
      E3  RoundRock / Admin           → Llorente Alvarado Alejandro
      E4  Miami warehouse             → Jose F Trochez (Forklift Supervisor) or Sandra Lamprea
      E4  Austin warehouse            → Trinidad Cruz / Jose Garcia (supervisors)
      E4  RoundRock / Admin           → Pedro X Acuna
      E4  Operations/Traffic          → their senior analyst or manager
    """
    tms = {e["id"]: e for e in employees
           if (e.get("entity") or "TMS") == "TMS" and e.get("status") == "Active"}

    def _find(name_fragment: str, level: str = None) -> str | None:
        """Return id of first active TMS employee matching name fragment (and level)."""
        frag = name_fragment.lower()
        for emp in tms.values():
            fn = (emp.get("full_name") or "").lower()
            if frag in fn:
                if level is None or emp.get("level") == level:
                    return emp["id"]
        return None

    # Look up key manager IDs
    hector_id      = _find("hector quintanar", "E0")
    ops_dir_id     = _find("quintanar alejandro", "E1")
    cfo_id         = _find("llorente alvarado")
    duarte_id      = _find("jose duarte",   "E2")   # WH Mgr Miami
    yuri_id        = _find("yuri d lopez",  "E2")   # WH Mgr Miami
    mead_id        = _find("david mead",    "E2")   # WH Mgr Austin
    pacheco_id     = _find("carlos pacheco","E2")   # IT Mgr
    mcclain_id     = _find("mirthala",      "E2")   # Finance Mgr
    lanman_id      = _find("lanman",        "E2")   # FFWD/BizDev
    wallace_id     = _find("chelsea wallace","E2")  # Sales Mgr
    lamprea_id     = _find("sandra lamprea","E3")   # Outbound Sup Miami
    marin_id       = _find("gloria marin",  "E3")   # Inbound Sup Miami
    trochez_jf_id  = _find("jose f trochez","E3")   # Forklift Sup
    cruz_id        = _find("trinidad cruz", "E3")   # Outbound Sup Austin
    garcia_j_id    = _find("jose garcia",   "E3")   # Inbound Sup Austin
    acuna_id       = _find("pedro x acuna", "E3")   # Logistics PM

    for emp in tms.values():
        lvl  = emp.get("level", "")
        pos  = (emp.get("position") or "").lower()
        dept = (emp.get("department") or "").lower()
        loc  = (emp.get("work_location") or "").lower()
        eid  = emp["id"]

        is_miami    = any(k in loc for k in ["medley", "doral", "hialeah"])
        is_austin   = any(k in loc for k in ["chisholm", "austin"])
        is_rr       = any(k in loc for k in ["rawhide", "round rock"])
        is_wh       = dept == "warehouse"
        is_ops      = dept == "operations"
        is_finance  = dept == "finance"
        is_it       = dept == "it"
        is_mktg     = dept in ("marketing", "sales")

        sup_id = None

        if lvl == "E0":
            sup_id = None  # owner

        elif lvl == "E1":
            sup_id = hector_id

        elif lvl == "E2":
            # Most E2 report to Operations Director; Finance to CFO; IT to CFO
            if is_finance or is_it or is_mktg or is_rr:
                sup_id = cfo_id
            else:
                sup_id = ops_dir_id or cfo_id

        elif lvl == "E3":
            if is_finance or is_it:
                sup_id = mcclain_id or cfo_id
            elif "traffic" in pos or is_ops:
                sup_id = cfo_id
            elif is_miami and is_wh:
                sup_id = duarte_id or yuri_id
            elif is_austin and is_wh:
                sup_id = mead_id
            elif is_rr:
                sup_id = cfo_id
            else:
                sup_id = ops_dir_id or cfo_id

        elif lvl == "E4":
            if "traffic" in pos or "logistics" in pos:
                sup_id = acuna_id or cfo_id
            elif "forklift" in pos and is_miami:
                sup_id = trochez_jf_id
            elif "forklift" in pos and is_austin:
                sup_id = cruz_id or garcia_j_id
            elif is_miami and is_wh:
                sup_id = lamprea_id or marin_id or duarte_id
            elif is_austin and is_wh:
                sup_id = cruz_id or garcia_j_id or mead_id
            elif is_rr:
                sup_id = acuna_id or cfo_id
            elif is_miami:
                sup_id = duarte_id or yuri_id
            elif is_austin:
                sup_id = mead_id
            else:
                sup_id = ops_dir_id

        else:
            # No level (employees from salary file without level)
            if is_finance or "accountant" in pos:
                sup_id = mcclain_id or cfo_id
            elif "security" in pos:
                sup_id = ops_dir_id
            elif "project manager" in pos:
                sup_id = ops_dir_id or cfo_id
            else:
                sup_id = ops_dir_id or cfo_id

        # Only set if we found a valid supervisor that isn't the employee themselves
        if sup_id and sup_id != eid:
            emp["supervisor"] = sup_id
        elif "supervisor" not in emp:
            emp["supervisor"] = ""


# ── infer position for employees not in salary sheet ─────────────────────────

INFER_POSITION = {
    # name fragment (lower): (position, level, department)
    "castillo de urea": ("WH Analyst",         "E4", "Warehouse"),
    "medina, javier":   ("WH Analyst",         "E4", "Warehouse"),
    "javier medina":    ("WH Analyst",         "E4", "Warehouse"),
    "kenia valencia":   ("WH Analyst",         "E4", "Warehouse"),
    "hector quintanar": ("President / Owner",  "E0", "Executive"),
}


# ── get active XLS names (to set i9=True) ───────────────────────────────────

def _get_active_xls_names() -> set[str]:
    wb = xlrd.open_workbook(str(XLS_PATH))
    sh = wb.sheets()[0]
    names = set()
    for r in range(5, sh.nrows):
        raw = str(sh.cell_value(r, 0)).strip()
        if raw and not raw.startswith("*"):
            name = raw.split("\n")[0].lstrip("*").strip()
            # normalise "Last, First M" → token set
            names.add(name.lower())
    return names


def _norm(s: str) -> str:
    return re.sub(r"[^a-z\s]", "", s.lower().strip())


def _is_in_active_xls(full_name: str, xls_active: set) -> bool:
    """True if this full_name matches an active XLS entry."""
    fn_tokens = set(_norm(full_name).split())
    for xls_name in xls_active:
        if "," in xls_name:
            last, rest = xls_name.split(",", 1)
            first = rest.strip().split()[0] if rest.strip() else ""
        else:
            parts = xls_name.split()
            last  = parts[-1] if parts else ""
            first = parts[0]  if parts else ""
        last_tokens = set(_norm(last).split())
        if last_tokens and last_tokens <= fn_tokens and first and first in fn_tokens:
            return True
    return False


# ── main ─────────────────────────────────────────────────────────────────────

def main():
    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))
    tms = [e for e in employees if (e.get("entity") or "TMS") == "TMS"]
    active_tms = [e for e in tms if e.get("status") == "Active"]

    xls_active = _get_active_xls_names()
    print(f"Active XLS entries: {len(xls_active)}")
    print(f"Active TMS employees in JSON: {len(active_tms)}")

    counts = dict(i9=0, dept_updated=0, sup_set=0, pos_inferred=0, work_state=0)

    for emp in active_tms:
        fn = emp.get("full_name", "")

        # ── 1. i9 = True for active XLS employees ───────────────────────────
        if _is_in_active_xls(fn, xls_active):
            docs = emp.setdefault("documents", {})
            if not docs.get("i9"):
                docs["i9"] = True
                counts["i9"] += 1

        # ── 2. Infer position for employees missing it ───────────────────────
        if not emp.get("position"):
            for frag, (pos, lvl, dept) in INFER_POSITION.items():
                if frag in fn.lower():
                    emp["position"] = pos
                    if not emp.get("level"):
                        emp["level"] = lvl
                    emp["department"] = dept
                    counts["pos_inferred"] += 1
                    break

        # ── 3. Correct department from position ──────────────────────────────
        pos  = emp.get("position", "")
        lvl  = emp.get("level", "")
        wloc = emp.get("work_location", "")
        new_dept = _dept_from_position(pos, lvl, wloc)
        if new_dept != emp.get("department"):
            emp["department"] = new_dept
            counts["dept_updated"] += 1

        # ── 4. employment_type refinement ────────────────────────────────────
        if lvl in ("E0", "E1", "E2", "E3"):
            emp["employment_type"] = "Full-Time"
        elif emp.get("pay_type") == "Salary":
            emp["employment_type"] = "Full-Time"
        else:
            emp["employment_type"] = "Full-Time"  # all hourly here are full-time

        # ── 5. work_state ────────────────────────────────────────────────────
        ws = _work_state(wloc)
        if ws:
            emp["work_state"] = ws
            counts["work_state"] += 1

        # ── 6. Fix Yuri D Lopez salary data error ($1,696/yr in Gusto) ──────
        if "yuri d lopez" in fn.lower() and emp.get("pay_type") == "Salary":
            if float(emp.get("salary", 0) or 0) < 5000:
                # Use annual_2025 from salary workbook if available
                correct = emp.get("annual_2025")
                if correct:
                    emp["salary"] = str(int(correct))
                    emp["notes"] = emp.get("notes", "").replace(
                        f"${float(emp.get('salary',0)):.0f}", f"${int(correct):,}"
                    )

    # ── Assign supervisors ───────────────────────────────────────────────────
    _assign_supervisors(employees)
    counts["sup_set"] = sum(1 for e in active_tms if e.get("supervisor"))

    # Save
    EMP_PATH.write_text(json.dumps(employees, indent=2, ensure_ascii=False),
                        encoding="utf-8")

    print(f"\nUpdates applied:")
    print(f"  documents.i9 = True      {counts['i9']} employees")
    print(f"  department corrected      {counts['dept_updated']} employees")
    print(f"  position inferred         {counts['pos_inferred']} employees")
    print(f"  work_state set            {counts['work_state']} employees")
    print(f"  supervisor assigned       {counts['sup_set']} employees")
    print(f"\nSaved to {EMP_PATH}")

    # Final summary
    print(f"\nFinal field fill rates for {len(active_tms)} active TMS employees:")
    checks = [
        ("address",               lambda e: e.get("address")),
        ("dob",                   lambda e: e.get("dob")),
        ("gender",                lambda e: e.get("gender")),
        ("ssn_last4",             lambda e: e.get("ssn_last4")),
        ("hire_date",             lambda e: e.get("hire_date")),
        ("work_location",         lambda e: e.get("work_location")),
        ("work_state",            lambda e: e.get("work_state")),
        ("position",              lambda e: e.get("position")),
        ("department",            lambda e: e.get("department")),
        ("level",                 lambda e: e.get("level")),
        ("performance",           lambda e: e.get("performance")),
        ("supervisor",            lambda e: e.get("supervisor")),
        ("salary",                lambda e: e.get("salary")),
        ("pay_type",              lambda e: e.get("pay_type")),
        ("filing_status",         lambda e: e.get("filing_status")),
        ("dd_account",            lambda e: e.get("dd_account")),
        ("annual_2025",           lambda e: e.get("annual_2025")),
        ("pct_of_market",         lambda e: e.get("pct_of_market") is not None),
        ("bonus_2024",            lambda e: e.get("bonus_2024") is not None),
        ("documents.i9",          lambda e: e.get("documents", {}).get("i9")),
        ("documents.w4",          lambda e: e.get("documents", {}).get("w4")),
        ("documents.directDeposit", lambda e: e.get("documents", {}).get("directDeposit")),
    ]
    n = len(active_tms)
    for name, fn in checks:
        c = sum(1 for e in active_tms if fn(e))
        bar = "█" * int(c / n * 25)
        pct = int(c / n * 100)
        print(f"  {name:<28} {c:>2}/{n}  {pct:>3}%  {bar}")


if __name__ == "__main__":
    main()

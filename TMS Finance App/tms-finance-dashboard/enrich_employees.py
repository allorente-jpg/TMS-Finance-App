"""
Enrich employees.json with compensation data from salaries.json.
Matches by name (salary format: "Last, First" vs employee format: "First Last").
Adds: level, performance, salary history, market salary, bonuses, tenure, entity.
"""
import json
from pathlib import Path
import re

DATA_DIR = Path.home() / ".tms-finance"
EMP_PATH = DATA_DIR / "employees.json"
SAL_PATH = DATA_DIR / "salaries.json"


def normalize(name):
    """Lowercase, strip whitespace/punctuation, collapse spaces."""
    n = name.lower().strip()
    n = re.sub(r'[.,]', '', n)
    n = re.sub(r'\s+', ' ', n)
    return n


def name_tokens(name):
    """Return set of name tokens for fuzzy matching."""
    return set(normalize(name).split())


def salary_to_first_last(sal_name):
    """Convert 'Last, First M' → 'First M Last' for display."""
    if ',' in sal_name:
        parts = sal_name.split(',', 1)
        return f"{parts[1].strip()} {parts[0].strip()}"
    return sal_name


def match_salary(emp_name, sal_employees):
    """Find best salary match for an employee name."""
    emp_norm = normalize(emp_name)
    emp_tokens = name_tokens(emp_name)

    # Pass 1: exact normalized match
    for s in sal_employees:
        sal_first_last = salary_to_first_last(s['name'])
        if normalize(sal_first_last) == emp_norm:
            return s

    # Pass 2: token overlap (at least last name + first name match)
    best = None
    best_score = 0
    for s in sal_employees:
        sal_first_last = salary_to_first_last(s['name'])
        sal_tokens = name_tokens(sal_first_last)
        overlap = emp_tokens & sal_tokens
        # Need at least 2 tokens matching (first + last)
        if len(overlap) >= 2 and len(overlap) > best_score:
            best_score = len(overlap)
            best = s

    return best


def main():
    employees = json.load(open(EMP_PATH, encoding='utf-8'))
    salaries = json.load(open(SAL_PATH, encoding='utf-8'))
    all_sal = salaries.get('tms_employees', []) + salaries.get('qhe_employees', [])

    matched = 0
    unmatched_sal = set(s['name'] for s in all_sal)

    for emp in employees:
        sal = match_salary(emp.get('full_name', ''), all_sal)
        if not sal:
            continue

        matched += 1
        unmatched_sal.discard(sal['name'])

        # Enrich with compensation data
        emp['entity'] = sal.get('entity', '')
        emp['level'] = sal.get('level', '')
        emp['performance'] = sal.get('performance', '')
        emp['tenure_years'] = sal.get('tenure_years')
        emp['annual_2023'] = sal.get('annual_2023')
        emp['annual_2024'] = sal.get('annual_2024')
        emp['annual_2025'] = sal.get('annual_2025')
        emp['annual_pct_change_2024'] = sal.get('annual_pct_change_2024')
        emp['annual_pct_change_2025'] = sal.get('annual_pct_change_2025')
        emp['market_salary'] = sal.get('market_salary')
        emp['pct_of_market'] = sal.get('pct_of_market')
        emp['bonus_2022'] = sal.get('bonus_2022')
        emp['bonus_2023'] = sal.get('bonus_2023')
        emp['bonus_2024'] = sal.get('bonus_2024')
        emp['bonus_months_target'] = sal.get('bonus_months_target')
        emp['increase_2025_pct'] = sal.get('increase_2025_pct')
        emp['new_salary_2025'] = sal.get('new_salary_2025')

        # Update position from salary data if employee has none
        if not emp.get('position') and sal.get('position'):
            emp['position'] = sal['position']

    # Save
    with open(EMP_PATH, 'w', encoding='utf-8') as f:
        json.dump(employees, f, indent=2, ensure_ascii=False)

    print(f"Matched: {matched} / {len(employees)} employees")
    print(f"Unmatched salary entries: {len(unmatched_sal)}")
    for name in sorted(unmatched_sal):
        print(f"  - {name}")


if __name__ == '__main__':
    main()

export const INTERVIEW_PYTHON_HARNESSES: Record<string, string> = {
  'rev-22': `def check(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, got {actual!r}")

def test_1(api):
    pages = {None: {"items": [1], "next_cursor": "b"}, "b": {"items": [2], "next_cursor": None}}
    check(api.export_rows(pages.__getitem__), [1, 2])

def test_2(api):
    pages = {None: {"items": [], "next_cursor": "b"}, "b": {"items": [3, 4], "next_cursor": None}}
    check(api.export_rows(pages.__getitem__), [3, 4])

def test_3(api):
    check(api.export_rows(lambda cursor: {"items": [], "next_cursor": None}), [])

results = []
for index, test in enumerate([test_1, test_2, test_3], 1):
    test_id = f"t{index}"
    try:
        _load_user_module("rows", "rows.py")
        api = _load_user_module("exporter", "exporter.py")
        test(api)
        results.append({"testId": test_id, "passed": True})
    except Exception as error:
        results.append({"testId": test_id, "passed": False, "error": str(error)[:1000]})
print(__SENTINEL__ + json.dumps(results))
`,

  'rev-26': `def check(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, got {actual!r}")

def test_1(api):
    from datetime import datetime
    check(api.due_today(datetime.fromisoformat("2025-01-01T01:00:00+00:00"), "America/New_York", "2024-12-31"), True)

def test_2(api):
    from datetime import datetime
    instant = datetime.fromisoformat("2025-03-10T04:30:00+00:00")
    check(api.due_today(instant, "America/New_York", "2025-03-10"), True)
    check(api.due_today(instant, "America/New_York", "2025-03-09"), False)

def test_3(api):
    from datetime import datetime
    check(api.due_today(datetime.fromisoformat("2025-01-01T01:00:00+00:00"), "UTC", "2025-01-01"), True)

results = []
for index, test in enumerate([test_1, test_2, test_3], 1):
    test_id = f"t{index}"
    try:
        _load_user_module("clock", "clock.py")
        api = _load_user_module("schedule", "schedule.py")
        test(api)
        results.append({"testId": test_id, "passed": True})
    except Exception as error:
        results.append({"testId": test_id, "passed": False, "error": str(error)[:1000]})
print(__SENTINEL__ + json.dumps(results))
`,

  'rev-28': `def check(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, got {actual!r}")

def test_1(api):
    class Customer(dict):
        reads = 0
        def __getitem__(self, key):
            if key == "id":
                Customer.reads += 1
            return super().__getitem__(key)
    customers = [Customer(id=i, name=str(i)) for i in range(100)]
    orders = [{"id": i, "customer_id": i} for i in reversed(range(100))]
    check(api.build_report(iter(customers), orders), [(i, str(i)) for i in reversed(range(100))])
    check(Customer.reads <= 200, True)

def test_2(api):
    check(api.build_report([{"id": 1, "name": "A"}], [{"id": 3, "customer_id": 2}, {"id": 2, "customer_id": 1}]), [(3, "Unknown"), (2, "A")])

def test_3(api):
    check(api.build_report([{"id": 1, "name": "A"}, {"id": 1, "name": "B"}], [{"id": 2, "customer_id": 1}]), [(2, "A")])

results = []
for index, test in enumerate([test_1, test_2, test_3], 1):
    test_id = f"t{index}"
    try:
        _load_user_module("row", "row.py")
        api = _load_user_module("report", "report.py")
        test(api)
        results.append({"testId": test_id, "passed": True})
    except Exception as error:
        results.append({"testId": test_id, "passed": False, "error": str(error)[:1000]})
print(__SENTINEL__ + json.dumps(results))
`,
};
